import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { db } from "./db";
import { and, eq, ne, lte, gte, desc, sql as dsql } from "drizzle-orm";
import { insertMaintenanceLogSchema, insertRecurringMaintenanceSchema, insertCabinSchema, insertValidationItemSchema, insertRecurringTaskSchema, insertEmailNotificationRuleSchema, bookings, cabinInfo, cabins, maintenancePhotos, policySections, deepCleans, completedCleans, commTemplates } from "@shared/schema";
import { processEmailTrigger, logDataFromMaintenanceLogWithPhotos } from "./email-notifications";
import { testEmailConnection } from "./email";
import multer from "multer";
import * as XLSX from "xlsx";
import bcrypt from "bcryptjs";
import type { InsertBooking } from "@shared/schema";
import { parseRecurrencePattern, getNextFutureDueDate } from "@shared/recurrence";
import "express-session";
import fs from "fs";
import path from "path";
import OpenAI from "openai";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

function nowET(): string {
  return new Date().toLocaleString("sv-SE", { timeZone: "America/New_York" }).replace(" ", "T");
}

function withTime(dateStr: string | undefined | null): string {
  if (!dateStr) return nowET();
  if (dateStr.includes("T") || dateStr.includes(" ")) return dateStr;
  const timePart = nowET().split("T")[1];
  return `${dateStr}T${timePart}`;
}

export interface RecurringTaskResult {
  totalActive: number;
  createdCount: number;
  skippedAlreadyOpenCount: number;
  skippedNotDueCount: number;
  created: { cabinId: string; cabinName: string; task: string }[];
}

export async function runRecurringTaskCreation(): Promise<RecurringTaskResult> {
  const recurringItems = await storage.getRecurringMaintenance();
  const activeItems = recurringItems.filter((ri) => ri.status === "Active");
  const allLogs = await storage.getMaintenanceLogs();
  const openLogs = allLogs.filter((l) => l.status !== "Complete");
  const allCabins = await storage.getCabins();
  const cabinLookup: Record<string, string> = {};
  for (const c of allCabins) cabinLookup[c.unitId] = c.name;

  const today = new Date();
  const created: { cabinId: string; cabinName: string; task: string }[] = [];
  const skippedAlreadyOpen: string[] = [];
  const skippedNotDue: string[] = [];
  const createdKeys = new Set<string>();

  for (const ri of activeItems) {
    let isDue = false;
    const anchor = ri.startDate;
    if (!anchor) {
      skippedNotDue.push(`${ri.cabinId}: ${ri.description} (no starting date)`);
      continue;
    } else {
      const anchorDate = new Date(anchor);
      const pattern = parseRecurrencePattern(ri.recurrencePattern, ri.recurrDays);
      const nextDue = pattern ? getNextFutureDueDate(pattern, anchorDate) : new Date(anchorDate.getTime() + (ri.recurrDays || 365) * 86400000);
      const daysUntilDue = Math.ceil((nextDue.getTime() - today.getTime()) / 86400000);
      isDue = daysUntilDue <= 7;
    }

    if (!isDue) {
      skippedNotDue.push(`${ri.cabinId}: ${ri.description}`);
      continue;
    }

    const dedupKey = `${ri.cabinId}::${ri.description.trim().toLowerCase()}`;
    const hasOpenLog = createdKeys.has(dedupKey) || openLogs.some(
      (log) =>
        log.cabinId === ri.cabinId &&
        log.description.trim().toLowerCase() === ri.description.trim().toLowerCase()
    );

    if (hasOpenLog) {
      skippedAlreadyOpen.push(`${ri.cabinId}: ${ri.description}`);
      continue;
    }

    const cabinName = cabinLookup[ri.cabinId] || ri.cabinId;
    await storage.createMaintenanceLog({
      cabinId: ri.cabinId,
      cabinName,
      description: ri.description,
      assignedTo: ri.assignedTo || null,
      priority: ri.priority || "High",
      status: "New",
      type: "Recurring",
      logDate: nowET(),
    });

    createdKeys.add(dedupKey);
    created.push({ cabinId: ri.cabinId, cabinName, task: ri.description });
  }

  return {
    totalActive: activeItems.length,
    createdCount: created.length,
    skippedAlreadyOpenCount: skippedAlreadyOpen.length,
    skippedNotDueCount: skippedNotDue.length,
    created,
  };
}

async function syncRecurringLastDone(cabinId: string, description: string, completedDate: string) {
  try {
    const recurringItems = await storage.getRecurringMaintenance();
    const descNorm = description.trim().toLowerCase();
    const matches = recurringItems.filter(
      (ri) => ri.cabinId === cabinId && ri.description.trim().toLowerCase() === descNorm
    );
    for (const ri of matches) {
      if (!ri.lastDone || completedDate > ri.lastDone) {
        await storage.updateRecurringMaintenance(ri.id, { lastDone: completedDate });
      }
    }
  } catch (err) {
    console.error("Failed to sync recurring lastDone:", err);
  }
}

function audit(userEmail: string, action: string) {
  storage.createAuditLog({ userEmail, action }).catch(() => {});
}

declare module "express-session" {
  interface SessionData {
    authenticated?: boolean;
    userEmail?: string;
    userRole?: string;
  }
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (req.session?.authenticated) {
    return next();
  }
  res.status(401).json({ message: "Unauthorized" });
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.session?.authenticated && req.session?.userRole === "Administrator") {
    return next();
  }
  res.status(403).json({ message: "Forbidden: Administrator access required" });
}

function requireDeleteAccess(req: Request, res: Response, next: NextFunction) {
  if (req.session?.authenticated && req.session?.userRole !== "User") {
    return next();
  }
  res.status(403).json({ message: "Forbidden: Users cannot delete items" });
}

function requireAdminOrSuperUser(req: Request, res: Response, next: NextFunction) {
  if (req.session?.authenticated && (req.session?.userRole === "Administrator" || req.session?.userRole === "Super User")) {
    return next();
  }
  res.status(403).json({ message: "Forbidden: Administrator or Super User access required" });
}

function excelDateToString(val: any): string | null {
  if (val == null || val === "") return null;
  if (typeof val === "number") {
    const date = new Date((val - 25569) * 86400 * 1000);
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, "0");
    const d = String(date.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const slashMatch = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (slashMatch) {
    const mm = String(parseInt(slashMatch[1])).padStart(2, "0");
    const dd = String(parseInt(slashMatch[2])).padStart(2, "0");
    return `${slashMatch[3]}-${mm}-${dd}`;
  }
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const d = String(parsed.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return null;
}

const EXPECTED_TEMPLATE_COLUMNS = [
  "Reservation_Number", "Booking_Number", "Creation_Date", "First_Name", "Last_Name",
  "Phone_1", "Email", "BookingTypeDescription", "Adults", "Children",
  "First_Night", "Last_Night", "Nights", "Name", "Unit_Code",
  "SubCategoryOrChannel", "BookingChargeTotal", "BookingTaxTotal", "BookingTotal",
  "BookingRentTotal", "BookingPaymentTotal", "BookingBalance",
];

function validateTemplateHeaders(headers: string[]): boolean {
  const headerSet = new Set(headers.map(h => h?.trim()));
  return EXPECTED_TEMPLATE_COLUMNS.every(col => headerSet.has(col));
}

function parseBookingRows(rows: any[]): InsertBooking[] {
  return rows.map((r: any) => {
    const adults = r["Adults"] != null ? Number(r["Adults"]) || 0 : 0;
    const children = r["Children"] != null ? Number(r["Children"]) || 0 : 0;
    return {
      resId: r["Reservation_Number"] != null ? String(r["Reservation_Number"]) : null,
      bookingId: r["Booking_Number"] != null ? String(r["Booking_Number"]) : null,
      creationDate: excelDateToString(r["Creation_Date"]),
      firstName: r["First_Name"] ? String(r["First_Name"]) : null,
      lastName: r["Last_Name"] ? String(r["Last_Name"]) : null,
      phone: r["Phone_1"] ? String(r["Phone_1"]) : null,
      email: r["Email"] ? String(r["Email"]) : null,
      type: r["BookingTypeDescription"] ? String(r["BookingTypeDescription"]) : null,
      adults,
      children,
      people: adults + children,
      firstNight: excelDateToString(r["First_Night"]),
      lastNight: excelDateToString(r["Last_Night"]),
      nights: r["Nights"] != null ? Number(r["Nights"]) || 0 : null,
      cabinName: r["Name"] ? String(r["Name"]) : null,
      unitId: r["Unit_Code"] ? String(r["Unit_Code"]) : null,
      fees: r["BookingChargeTotal"] != null ? String(r["BookingChargeTotal"]) : null,
      tax: r["BookingTaxTotal"] != null ? String(r["BookingTaxTotal"]) : null,
      total: r["BookingTotal"] != null ? String(r["BookingTotal"]) : null,
      rent: r["BookingRentTotal"] != null ? String(r["BookingRentTotal"]) : null,
      payments: r["BookingPaymentTotal"] != null ? String(r["BookingPaymentTotal"]) : null,
      balDue: r["BookingBalance"] != null ? String(r["BookingBalance"]) : null,
      source: r["SubCategoryOrChannel"] ? String(r["SubCategoryOrChannel"]) : null,
    };
  });
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // === AUTH ===
  app.post("/api/auth/login", async (req, res) => {
    const { email, password } = req.body;
    const user = await storage.getAppUserByEmail(email);
    if (user && await bcrypt.compare(password, user.password)) {
      req.session.authenticated = true;
      req.session.userEmail = user.email;
      req.session.userRole = user.role;
      audit(user.email, `Logged in`);
      return res.json({ ok: true });
    }
    res.status(401).json({ message: "Invalid email or password" });
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy(() => {
      res.json({ ok: true });
    });
  });

  app.get("/api/auth/me", (req, res) => {
    if (req.session?.authenticated) {
      return res.json({ authenticated: true, email: req.session.userEmail, role: req.session.userRole });
    }
    res.status(401).json({ message: "Not authenticated" });
  });

  // === PUBLIC ROUTES (no auth required) ===
  app.get("/api/public/cabins/:slug", async (req, res) => {
    try {
      const slug = req.params.slug.toLowerCase();
      const allCabins = await storage.getCabins();
      const cabin = allCabins.find((c) => c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") === slug);
      if (!cabin) return res.status(404).json({ message: "Cabin not found" });
      res.json({ unitId: cabin.unitId, name: cabin.name });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/public/feedback", async (req, res) => {
    try {
      const { cabinId, cleanliness, suppliesQuality, physicalCondition, furnishingsCondition, comments } = req.body;
      if (!cabinId) return res.status(400).json({ message: "Cabin ID is required" });
      const cabin = await storage.getCabinByUnitId(cabinId);
      if (!cabin) return res.status(404).json({ message: "Cabin not found" });
      const ratings = [cleanliness, suppliesQuality, physicalCondition, furnishingsCondition];
      for (const r of ratings) {
        if (typeof r !== "number" || r < 0 || r > 5 || !Number.isInteger(r)) {
          return res.status(400).json({ message: "All ratings must be integers between 0 and 5" });
        }
      }
      const feedback = await storage.createGuestFeedback({
        cabinId: cabin.unitId,
        cabinName: cabin.name,
        cleanliness,
        suppliesQuality,
        physicalCondition,
        furnishingsCondition,
        comments: typeof comments === "string" ? comments.trim() || null : null,
        submittedAt: nowET(),
      });
      res.json(feedback);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  // All routes below require authentication
  app.use("/api", (req, res, next) => {
    if (req.path.startsWith("/auth/") || req.path.startsWith("/public/")) return next();
    requireAuth(req, res, next);
  });

  // === USER SELF-SERVICE ===
  app.get("/api/user/me", async (req, res) => {
    const email = req.session?.userEmail;
    if (!email) return res.status(401).json({ message: "Not authenticated" });
    const user = await storage.getAppUserByEmail(email);
    if (!user) return res.status(404).json({ message: "User not found" });
    const { password: _, ...safeUser } = user;
    res.json(safeUser);
  });

  app.patch("/api/user/me/password", async (req, res) => {
    const email = req.session?.userEmail;
    if (!email) return res.status(401).json({ message: "Not authenticated" });
    const user = await storage.getAppUserByEmail(email);
    if (!user) return res.status(404).json({ message: "User not found" });
    const { password } = req.body;
    if (!password || password.length < 1) {
      return res.status(400).json({ message: "Password is required" });
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    await storage.updateAppUser(user.id, { password: hashedPassword });
    audit(email, `Changed own password`);
    res.json({ ok: true });
  });

  // === USER ADMINISTRATION (admin only) ===
  app.get("/api/admin/users", requireAdmin, async (_req, res) => {
    const users = await storage.getAppUsers();
    const safeUsers = users.map(({ password, ...rest }) => rest);
    res.json(safeUsers);
  });

  app.post("/api/admin/users", requireAdmin, async (req, res) => {
    const { email, password, role } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }
    const existing = await storage.getAppUserByEmail(email);
    if (existing) {
      return res.status(409).json({ message: "A user with this email already exists" });
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await storage.createAppUser({ email, password: hashedPassword, role: role || "User" });
    const { password: _, ...safeUser } = user;
    audit(req.session?.userEmail || "unknown", `Created user: ${email} (${role || "User"})`);
    res.status(201).json(safeUser);
  });

  app.patch("/api/admin/users/:id", requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const { email, password, role } = req.body;
    const updates: any = {};
    if (email) updates.email = email;
    if (role) updates.role = role;
    if (password) updates.password = await bcrypt.hash(password, 10);
    const user = await storage.updateAppUser(id, updates);
    if (!user) return res.status(404).json({ message: "User not found" });
    const { password: _, ...safeUser } = user;
    const changes = [];
    if (email) changes.push(`email=${email}`);
    if (role) changes.push(`role=${role}`);
    if (password) changes.push("password changed");
    audit(req.session?.userEmail || "unknown", `Updated user: ${user.email} (${changes.join(", ")})`);
    res.json(safeUser);
  });

  app.delete("/api/admin/users/:id", requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const users = await storage.getAppUsers();
    const admins = users.filter(u => u.role === "Administrator");
    const target = users.find(u => u.id === id);
    if (target?.role === "Administrator" && admins.length <= 1) {
      return res.status(400).json({ message: "Cannot delete the last administrator" });
    }
    await storage.deleteAppUser(id);
    audit(req.session?.userEmail || "unknown", `Deleted user: ${target?.email || `#${id}`}`);
    res.json({ ok: true });
  });

  // === CABINS ===
  app.get("/api/cabins", async (_req, res) => {
    const cabins = await storage.getCabins();
    res.json(cabins);
  });

  app.post("/api/cabins", async (req, res) => {
    const parsed = insertCabinSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.message });
    }
    const cabin = await storage.createCabin(parsed.data);
    audit(req.session?.userEmail || "unknown", `Added cabin: ${parsed.data.unitId} - ${parsed.data.name}`);
    res.status(201).json(cabin);
  });

  app.patch("/api/cabins/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const updated = await storage.updateCabin(id, req.body);
    if (!updated) return res.status(404).json({ message: "Not found" });
    const fields = Object.keys(req.body).join(", ");
    audit(req.session?.userEmail || "unknown", `Edited cabin: ${updated.unitId} - ${updated.name} (${fields})`);
    res.json(updated);
  });

  app.delete("/api/cabins/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const cabin = await storage.getCabin(id);
    await storage.deleteCabin(id);
    audit(req.session?.userEmail || "unknown", `Deleted cabin: ${cabin?.unitId || `#${id}`} - ${cabin?.name || "unknown"}`);
    res.status(204).send();
  });

  // === MAINTENANCE LOGS ===
  app.get("/api/maintenance-logs", async (_req, res) => {
    const logs = await storage.getMaintenanceLogs();
    res.json(logs);
  });

  app.get("/api/maintenance-photos/counts", async (_req, res) => {
    const rows = await db.select({
      maintenanceLogId: maintenancePhotos.maintenanceLogId,
      count: dsql<number>`count(*)::int`,
    }).from(maintenancePhotos).groupBy(maintenancePhotos.maintenanceLogId);
    const counts: Record<number, number> = {};
    for (const r of rows) counts[r.maintenanceLogId] = r.count;
    res.json(counts);
  });

  app.get("/api/maintenance-logs/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const log = await storage.getMaintenanceLog(id);
    if (!log) return res.status(404).json({ message: "Not found" });
    res.json(log);
  });

  app.post("/api/maintenance-logs", async (req, res) => {
    const parsed = insertMaintenanceLogSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.message });
    }
    const log = await storage.createMaintenanceLog(parsed.data);
    audit(req.session?.userEmail || "unknown", `Added maintenance log: ${parsed.data.cabinName} - ${parsed.data.description}`);
    const creatorEmail = req.session?.userEmail || "unknown";
    setTimeout(() => {
      logDataFromMaintenanceLogWithPhotos(log).then(data => processEmailTrigger("task_created", data, creatorEmail));
    }, 3000);
    res.status(201).json(log);
  });

  app.patch("/api/maintenance-logs/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const existing = await storage.getMaintenanceLog(id);
    const updated = await storage.updateMaintenanceLog(id, req.body);
    if (!updated) return res.status(404).json({ message: "Not found" });
    const fields = Object.keys(req.body).join(", ");
    audit(req.session?.userEmail || "unknown", `Edited maintenance log: ${updated.cabinName} - ${updated.description} (${fields})`);
    const triggerEmail = req.session?.userEmail || "unknown";
    const delayThenTrigger = (trigger: string) => {
      setTimeout(() => {
        logDataFromMaintenanceLogWithPhotos(updated).then(data => processEmailTrigger(trigger as any, data, triggerEmail));
      }, 3000);
    };
    if (req.body.status === "Escalated" && existing?.status !== "Escalated") {
      delayThenTrigger("task_escalated");
    }
    if (req.body.assignedTo && req.body.assignedTo !== existing?.assignedTo) {
      delayThenTrigger("task_assigned");
    }
    res.json(updated);
  });

  app.post("/api/maintenance-logs/:id/complete", async (req, res) => {
    const id = parseInt(req.params.id);
    const log = await storage.getMaintenanceLog(id);
    if (!log) return res.status(404).json({ message: "Not found" });
    if ((log.status === "Need to Order" || log.status === "Ordered") && Array.isArray(log.orderItems) && log.orderItems.length > 0) {
      const allDone = (log.orderItems as any[]).every((item: any) => item.completed);
      if (!allDone) return res.status(400).json({ message: "All order items must be completed before marking this task complete" });
    }
    const { completedDate, completedBy, ...otherUpdates } = req.body;
    const updated = await storage.updateMaintenanceLog(id, {
      ...otherUpdates,
      status: "Complete",
      completedDate: withTime(completedDate),
      completedBy: completedBy || req.session?.userEmail || null,
    });
    if (!updated) return res.status(404).json({ message: "Not found" });
    audit(req.session?.userEmail || "unknown", `Marked maintenance log complete: ${updated.cabinName} - ${updated.description}, completedBy: ${updated.completedBy}, completedDate: ${updated.completedDate}`);
    logDataFromMaintenanceLogWithPhotos(updated).then(data => processEmailTrigger("task_completed", data, req.session?.userEmail || "unknown"));
    if (updated.type === "Recurring" && updated.completedDate) {
      await syncRecurringLastDone(updated.cabinId, updated.description, updated.completedDate);
    }
    res.json(updated);
  });

  app.delete("/api/maintenance-logs/:id", requireDeleteAccess, async (req, res) => {
    const id = parseInt(req.params.id);
    const log = await storage.getMaintenanceLog(id);
    await storage.deleteMaintenanceLog(id);
    audit(req.session?.userEmail || "unknown", `Deleted maintenance log: ${log?.cabinName || "unknown"} - ${log?.description || "unknown"}`);
    res.status(204).send();
  });

  // === BULK MAINTENANCE OPERATIONS ===
  app.post("/api/maintenance-logs/bulk-edit", async (req, res) => {
    const { ids, updates } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ message: "No IDs provided" });
    if (!updates || typeof updates !== "object" || Object.keys(updates).length === 0) return res.status(400).json({ message: "No updates provided" });
    if (updates.assigned !== undefined) {
      updates.assigned = updates.assigned === "true" || updates.assigned === true;
    }
    const results = [];
    for (const id of ids) {
      const updated = await storage.updateMaintenanceLog(id, updates);
      if (updated) results.push(updated);
    }
    audit(req.session?.userEmail || "unknown", `Bulk edited ${results.length} maintenance log(s): fields ${Object.keys(updates).join(", ")}`);
    res.json({ updated: results.length, results });
  });

  app.post("/api/maintenance-logs/bulk-complete", async (req, res) => {
    const { ids, completedDate, completedBy } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ message: "No IDs provided" });
    const skipped: number[] = [];
    const results = [];
    for (const id of ids) {
      const log = await storage.getMaintenanceLog(id);
      if (log && (log.status === "Need to Order" || log.status === "Ordered") && Array.isArray(log.orderItems) && log.orderItems.length > 0) {
        const allDone = (log.orderItems as any[]).every((item: any) => item.completed);
        if (!allDone) { skipped.push(id); continue; }
      }
      const updated = await storage.updateMaintenanceLog(id, {
        status: "Complete",
        completedDate: withTime(completedDate),
        completedBy: completedBy || req.session?.userEmail || null,
      });
      if (updated) results.push(updated);
    }
    for (const updated of results) {
      if (updated.type === "Recurring" && updated.completedDate) {
        await syncRecurringLastDone(updated.cabinId, updated.description, updated.completedDate);
      }
    }
    audit(req.session?.userEmail || "unknown", `Bulk marked ${results.length} maintenance log(s) complete, completedBy: ${completedBy || req.session?.userEmail}`);
    res.json({ completed: results.length, skipped: skipped.length, results });
  });

  app.post("/api/maintenance-logs/bulk-delete", requireDeleteAccess, async (req, res) => {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ message: "No IDs provided" });
    let deleted = 0;
    for (const id of ids) {
      await storage.deleteMaintenanceLog(id);
      deleted++;
    }
    audit(req.session?.userEmail || "unknown", `Bulk deleted ${deleted} maintenance log(s)`);
    res.json({ deleted });
  });

  // === MAINTENANCE PHOTOS ===
  app.get("/api/maintenance-logs/:id/photos", async (req, res) => {
    const id = parseInt(req.params.id);
    const photos = await storage.getPhotosForLog(id);
    res.json(photos);
  });

  app.post("/api/maintenance-logs/:id/photos", upload.array("photos", 10), async (req, res) => {
    const id = parseInt(req.params.id);
    const files = req.files as Express.Multer.File[];
    if (!files || files.length === 0) {
      return res.status(400).json({ message: "No files uploaded" });
    }
    const photos = [];
    for (const file of files) {
      const base64 = `data:${file.mimetype};base64,${file.buffer.toString("base64")}`;
      const photo = await storage.addPhoto({
        maintenanceLogId: id,
        url: base64,
        uploadedAt: new Date().toISOString(),
      });
      photos.push(photo);
    }
    const logForPhoto = await storage.getMaintenanceLog(id);
    audit(req.session?.userEmail || "unknown", `Uploaded ${files.length} photo(s) to maintenance log: ${logForPhoto?.cabinName || "unknown"} - ${logForPhoto?.description || "unknown"}`);
    res.status(201).json(photos);
  });

  app.delete("/api/photos/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    await storage.deletePhoto(id);
    audit(req.session?.userEmail || "unknown", `Deleted photo from maintenance log`);
    res.status(204).send();
  });

  // === RECURRING MAINTENANCE ===
  app.get("/api/recurring-maintenance", async (_req, res) => {
    const items = await storage.getRecurringMaintenance();
    res.json(items);
  });

  app.post("/api/recurring-maintenance", async (req, res) => {
    const parsed = insertRecurringMaintenanceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.message });
    }
    if (!parsed.data.startDate) {
      return res.status(400).json({ message: "Starting Date is required for new recurring tasks" });
    }
    const item = await storage.createRecurringMaintenance(parsed.data);
    audit(req.session?.userEmail || "unknown", `Added recurring maintenance: ${item.cabinName || parsed.data.cabinId} - ${parsed.data.description}`);
    res.status(201).json(item);
  });

  app.patch("/api/recurring-maintenance/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const updated = await storage.updateRecurringMaintenance(id, req.body);
    if (!updated) return res.status(404).json({ message: "Not found" });
    const fields = Object.keys(req.body).join(", ");
    audit(req.session?.userEmail || "unknown", `Edited recurring maintenance: ${updated.cabinName || updated.cabinId} - ${updated.description} (${fields})`);
    res.json(updated);
  });

  app.post("/api/recurring-maintenance/sync-last-done", async (req, res) => {
    try {
      const allLogs = await storage.getMaintenanceLogs();
      const completedLogs = allLogs.filter((l) => l.status === "Complete" && l.completedDate);
      const recurringItems = await storage.getRecurringMaintenance();

      const updates: { cabinId: string; cabinName: string; task: string; completedDate: string }[] = [];

      for (const ri of recurringItems) {
        const matches = completedLogs.filter(
          (log) =>
            log.cabinId === ri.cabinId &&
            log.description.trim().toLowerCase() === ri.description.trim().toLowerCase()
        );

        if (matches.length > 0) {
          const latestDate = matches
            .map((m) => m.completedDate!)
            .sort()
            .pop()!;

          if (!ri.lastDone || latestDate > ri.lastDone) {
            await storage.updateRecurringMaintenance(ri.id, { lastDone: latestDate });
            const matchingLog = matches.find((m) => m.completedDate === latestDate);
            updates.push({
              cabinId: ri.cabinId,
              cabinName: matchingLog?.cabinName || ri.cabinId,
              task: ri.description,
              completedDate: latestDate,
            });
          }
        }
      }

      res.json({
        totalRecurring: recurringItems.length,
        updatedCount: updates.length,
        updates,
      });
    } catch (err: any) {
      res.status(500).json({ message: err.message || "Sync failed" });
    }
  });

  app.post("/api/recurring-maintenance/run-tasks", async (req, res) => {
    try {
      const result = await runRecurringTaskCreation();
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ message: err.message || "Run tasks failed" });
    }
  });

  app.get("/api/recurring-maintenance/auto-run-status", async (_req, res) => {
    try {
      const lastRun = await storage.getSetting("recurring_auto_run_last");
      res.json({ lastRun: lastRun || null });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/recurring-maintenance/:id/mark-done", async (req, res) => {
    const id = parseInt(req.params.id);
    const updated = await storage.updateRecurringMaintenance(id, {
      lastDone: new Date().toISOString().split("T")[0],
    });
    if (!updated) return res.status(404).json({ message: "Not found" });
    audit(req.session?.userEmail || "unknown", `Marked recurring maintenance done: ${updated.cabinName || updated.cabinId} - ${updated.description}`);
    res.json(updated);
  });

  app.delete("/api/recurring-maintenance/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const item = await storage.getRecurringMaintenanceItem(id);
    await storage.deleteRecurringMaintenance(id);
    audit(req.session?.userEmail || "unknown", `Deleted recurring maintenance: ${item?.cabinName || item?.cabinId || "unknown"} - ${item?.description || "unknown"}`);
    res.status(204).send();
  });

  app.post("/api/recurring-maintenance/bulk-edit", async (req, res) => {
    const { ids, updates } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ message: "No IDs provided" });
    const allowedFields = ["assignedTo", "priority", "status"];
    const safeUpdates: Record<string, string> = {};
    for (const key of allowedFields) {
      if (updates[key] !== undefined) safeUpdates[key] = updates[key];
    }
    if (Object.keys(safeUpdates).length === 0) return res.status(400).json({ message: "No valid updates" });
    let updatedCount = 0;
    for (const id of ids) {
      const result = await storage.updateRecurringMaintenance(id, safeUpdates);
      if (result) updatedCount++;
    }
    audit(req.session?.userEmail || "unknown", `Bulk edited ${updatedCount} recurring maintenance items: ${Object.keys(safeUpdates).join(", ")}`);
    res.json({ updatedCount });
  });

  // === VALIDATION: RECURRING TASKS ===
  app.get("/api/validation/recurring-tasks", async (_req, res) => {
    const items = await storage.getRecurringTasks();
    res.json(items);
  });

  app.post("/api/validation/recurring-tasks", async (req, res) => {
    const parsed = insertRecurringTaskSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const item = await storage.createRecurringTask(parsed.data);
    audit(req.session?.userEmail || "unknown", `Added recurring task template: ${parsed.data.name}`);
    res.status(201).json(item);
  });

  app.patch("/api/validation/recurring-tasks/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const shouldPropagate = req.body.recurrencePattern !== undefined || req.body.recurrDays !== undefined;

    if (shouldPropagate) {
      const result = await storage.updateRecurringTaskAndPropagate(id, req.body);
      if (!result) return res.status(404).json({ message: "Not found" });
      const { updated, linkedUpdated } = result;
      audit(req.session?.userEmail || "unknown", `Edited recurring task template: ${updated.name}${linkedUpdated > 0 ? ` (updated ${linkedUpdated} linked schedule${linkedUpdated !== 1 ? 's' : ''})` : ''}`);
      res.json({ ...updated, linkedUpdated });
    } else {
      const updated = await storage.updateRecurringTask(id, req.body);
      if (!updated) return res.status(404).json({ message: "Not found" });
      audit(req.session?.userEmail || "unknown", `Edited recurring task template: ${updated.name}`);
      res.json({ ...updated, linkedUpdated: 0 });
    }
  });

  app.delete("/api/validation/recurring-tasks/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const task = await storage.getRecurringTask(id);
    await storage.deleteRecurringTask(id);
    audit(req.session?.userEmail || "unknown", `Deleted recurring task template: ${task?.name || `#${id}`}`);
    res.status(204).send();
  });

  // === VALIDATION: PEOPLE ===
  app.get("/api/validation/people", async (_req, res) => {
    const items = await storage.getPeople();
    res.json(items);
  });

  app.post("/api/validation/people", async (req, res) => {
    const parsed = insertValidationItemSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const item = await storage.createPerson(parsed.data);
    audit(req.session?.userEmail || "unknown", `Added person: ${parsed.data.name}`);
    res.status(201).json(item);
  });

  app.patch("/api/validation/people/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const parsed = insertValidationItemSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const updated = await storage.updatePerson(id, parsed.data);
    if (!updated) return res.status(404).json({ message: "Not found" });
    audit(req.session?.userEmail || "unknown", `Edited person: ${updated.name}`);
    res.json(updated);
  });

  app.delete("/api/validation/people/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const people = await storage.getPeople();
    const person = people.find(p => p.id === id);
    await storage.deletePerson(id);
    audit(req.session?.userEmail || "unknown", `Deleted person: ${person?.name || "unknown"}`);
    res.status(204).send();
  });

  // === VALIDATION: PRIORITIES ===
  app.get("/api/validation/priorities", async (_req, res) => {
    const items = await storage.getPriorities();
    res.json(items);
  });

  app.post("/api/validation/priorities", async (req, res) => {
    const parsed = insertValidationItemSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const item = await storage.createPriority(parsed.data);
    audit(req.session?.userEmail || "unknown", `Added priority: ${parsed.data.name}`);
    res.status(201).json(item);
  });

  app.patch("/api/validation/priorities/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const parsed = insertValidationItemSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const updated = await storage.updatePriority(id, parsed.data);
    if (!updated) return res.status(404).json({ message: "Not found" });
    audit(req.session?.userEmail || "unknown", `Edited priority: ${updated.name}`);
    res.json(updated);
  });

  app.delete("/api/validation/priorities/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const priorities = await storage.getPriorities();
    const priority = priorities.find(p => p.id === id);
    await storage.deletePriority(id);
    audit(req.session?.userEmail || "unknown", `Deleted priority: ${priority?.name || "unknown"}`);
    res.status(204).send();
  });

  // === VALIDATION: MAINT STATUSES ===
  app.get("/api/validation/maint-statuses", async (_req, res) => {
    const items = await storage.getMaintStatuses();
    res.json(items);
  });

  app.post("/api/validation/maint-statuses", async (req, res) => {
    const parsed = insertValidationItemSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const item = await storage.createMaintStatus(parsed.data);
    audit(req.session?.userEmail || "unknown", `Added maintenance status: ${parsed.data.name}`);
    res.status(201).json(item);
  });

  app.patch("/api/validation/maint-statuses/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const parsed = insertValidationItemSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const updated = await storage.updateMaintStatus(id, parsed.data);
    if (!updated) return res.status(404).json({ message: "Not found" });
    audit(req.session?.userEmail || "unknown", `Edited maintenance status: ${updated.name}`);
    res.json(updated);
  });

  app.delete("/api/validation/maint-statuses/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const statuses = await storage.getMaintStatuses();
    const status = statuses.find(s => s.id === id);
    await storage.deleteMaintStatus(id);
    audit(req.session?.userEmail || "unknown", `Deleted maintenance status: ${status?.name || "unknown"}`);
    res.status(204).send();
  });

  // === VALIDATION: RECURRING STATUSES ===
  app.get("/api/validation/recurring-statuses", async (_req, res) => {
    const items = await storage.getRecurringStatuses();
    res.json(items);
  });

  app.post("/api/validation/recurring-statuses", async (req, res) => {
    const parsed = insertValidationItemSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const item = await storage.createRecurringStatus(parsed.data);
    audit(req.session?.userEmail || "unknown", `Added recurring status: ${parsed.data.name}`);
    res.status(201).json(item);
  });

  app.patch("/api/validation/recurring-statuses/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const parsed = insertValidationItemSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const updated = await storage.updateRecurringStatus(id, parsed.data);
    if (!updated) return res.status(404).json({ message: "Not found" });
    audit(req.session?.userEmail || "unknown", `Edited recurring status: ${updated.name}`);
    res.json(updated);
  });

  app.delete("/api/validation/recurring-statuses/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const statuses = await storage.getRecurringStatuses();
    const status = statuses.find(s => s.id === id);
    await storage.deleteRecurringStatus(id);
    audit(req.session?.userEmail || "unknown", `Deleted recurring status: ${status?.name || "unknown"}`);
    res.status(204).send();
  });

  // === CABIN COMPASS ===
  app.get("/api/cabin-compass", async (req, res) => {
    try {
      const numDays = Math.min(Math.max(parseInt(req.query.days as string) || 11, 1), 365);
      const now = new Date();
      const testStart = new Date(now.toLocaleDateString("en-CA", { timeZone: "America/New_York" }) + "T12:00:00");
      const dates: string[] = [];
      for (let i = 0; i < numDays; i++) {
        const d = new Date(testStart);
        d.setDate(testStart.getDate() + i);
        dates.push(d.toISOString().split("T")[0]);
      }

      const windowStart = dates[0];
      const windowEnd = dates[dates.length - 1];
      const dayBeforeStart = new Date(windowStart + "T12:00:00");
      dayBeforeStart.setDate(dayBeforeStart.getDate() - 1);
      const queryStart = dayBeforeStart.toISOString().split("T")[0];

      const [allCabins, relevantBookings] = await Promise.all([
        storage.getCabins(),
        db.select({
          unitId: bookings.unitId,
          firstNight: bookings.firstNight,
          lastNight: bookings.lastNight,
          bookingId: bookings.bookingId,
          type: bookings.type,
          firstName: bookings.firstName,
          lastName: bookings.lastName,
          phone: bookings.phone,
          resId: bookings.resId,
        }).from(bookings).where(
          and(
            lte(bookings.firstNight, windowEnd),
            gte(bookings.lastNight, queryStart),
          )
        ),
      ]);

      const allBookingsForNextCheckin = await db.select({
        unitId: bookings.unitId,
        firstNight: bookings.firstNight,
        resId: bookings.resId,
      }).from(bookings).where(
        gte(bookings.firstNight, windowStart)
      );

      const nextCheckInsByUnit = new Map<string, string[]>();
      for (const b of allBookingsForNextCheckin) {
        const fn = excelDateToString(b.firstNight);
        if (!b.unitId || !fn) continue;
        if (!b.resId) continue;
        if (!nextCheckInsByUnit.has(b.unitId)) {
          nextCheckInsByUnit.set(b.unitId, []);
        }
        nextCheckInsByUnit.get(b.unitId)!.push(fn);
      }
      nextCheckInsByUnit.forEach((dates) => {
        dates.sort();
      });

      const getNextCheckIn = (unitId: string, afterDate: string): string | null => {
        const dates = nextCheckInsByUnit.get(unitId);
        if (!dates) return null;
        for (const d of dates) {
          if (d > afterDate) return d;
        }
        return null;
      };

      const formatNextCheckIn = (dateStr: string): string => {
        const d = new Date(dateStr + "T12:00:00");
        const dayAbbr = d.toLocaleDateString("en-US", { weekday: "short" });
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const dd = String(d.getDate()).padStart(2, "0");
        return `${dayAbbr} ${mm}/${dd}`;
      };

      const formatGuestPhone = (phone: string | null): string => {
        if (!phone) return "";
        const digits = phone.replace(/\D/g, "");
        if (digits.length === 10) {
          return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
        }
        if (digits.length === 11 && digits[0] === "1") {
          return `(${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
        }
        return phone;
      };

      const formatGuestInfo = (b: { firstName: string | null; lastName: string | null; phone: string | null }): string => {
        const name = [b.firstName, b.lastName].filter(Boolean).join(" ");
        const ph = formatGuestPhone(b.phone);
        if (name && ph) return `${name} ${ph}`;
        return name || ph || "";
      };

      const normDate = (d: string | null): string | null => d ? excelDateToString(d) : null;

      const checkInsByUnitDate = new Map<string, boolean>();
      const checkOutsByUnitDate = new Map<string, boolean>();
      const reservedByUnitDate = new Map<string, boolean>();
      const guestCheckInByUnitDate = new Map<string, string>();
      const guestCheckOutByUnitDate = new Map<string, string>();
      const bookingTypeByUnitDate = new Map<string, string>();
      const holdCheckoutByUnitDate = new Map<string, string>();

      for (const b of relevantBookings) {
        if (!b.unitId) continue;
        if (!b.resId && !b.bookingId) continue;
        const firstNight = normDate(b.firstNight);
        const lastNight = normDate(b.lastNight);
        const isHold = b.type && b.type !== "Reservation";

        if (!isHold) {
          if (firstNight) {
            checkInsByUnitDate.set(`${b.unitId}_${firstNight}`, true);
            const guestInfo = formatGuestInfo(b);
            if (guestInfo) {
              const ciKey = `${b.unitId}_${firstNight}`;
              const existing = guestCheckInByUnitDate.get(ciKey);
              guestCheckInByUnitDate.set(ciKey, existing ? `${existing}; ${guestInfo}` : guestInfo);
            }
          }
          if (lastNight) {
            const lastNightDate = new Date(lastNight + "T12:00:00");
            lastNightDate.setDate(lastNightDate.getDate() + 1);
            const checkOutDate = lastNightDate.toISOString().split("T")[0];
            checkOutsByUnitDate.set(`${b.unitId}_${checkOutDate}`, true);
            const guestInfo = formatGuestInfo(b);
            if (guestInfo) {
              const coKey = `${b.unitId}_${checkOutDate}`;
              const existing = guestCheckOutByUnitDate.get(coKey);
              guestCheckOutByUnitDate.set(coKey, existing ? `${existing}; ${guestInfo}` : guestInfo);
            }
          }
          if (firstNight && lastNight) {
            const start = new Date(firstNight + "T12:00:00");
            const end = new Date(lastNight + "T12:00:00");
            const cur = new Date(start);
            while (cur <= end) {
              reservedByUnitDate.set(`${b.unitId}_${cur.toISOString().split("T")[0]}`, true);
              cur.setDate(cur.getDate() + 1);
            }
          }
        } else {
          if (firstNight && lastNight) {
            const start = new Date(firstNight + "T12:00:00");
            const end = new Date(lastNight + "T12:00:00");
            const cur = new Date(start);
            while (cur <= end) {
              bookingTypeByUnitDate.set(`${b.unitId}_${cur.toISOString().split("T")[0]}`, b.type!);
              cur.setDate(cur.getDate() + 1);
            }
            const holdCheckoutDate = new Date(end);
            holdCheckoutDate.setDate(holdCheckoutDate.getDate() + 1);
            const holdCoKey = `${b.unitId}_${holdCheckoutDate.toISOString().split("T")[0]}`;
            if (!bookingTypeByUnitDate.has(holdCoKey)) {
              holdCheckoutByUnitDate.set(holdCoKey, b.type!);
            }
          }
        }
      }

      const rows = [];
      for (const dateStr of dates) {
        for (const cabin of allCabins) {
          const key = `${cabin.unitId}_${dateStr}`;
          const hasCheckIn = checkInsByUnitDate.has(key);
          const hasCheckOut = checkOutsByUnitDate.has(key);
          const isReserved = reservedByUnitDate.has(key);
          const holdType = bookingTypeByUnitDate.get(key) || null;
          const isTurn = hasCheckIn && hasCheckOut;

          let am = "";
          let noon = "";
          let pm = "";

          if (isTurn) {
            am = "Occupied";
            noon = "Open";
            pm = "Occupied";
          } else if (hasCheckOut && !hasCheckIn) {
            am = "Occupied";
            noon = "Open";
            pm = "Open";
          } else if (hasCheckIn && !hasCheckOut) {
            am = "Open";
            noon = "Open";
            pm = "Occupied";
          } else if (isReserved) {
            am = "Occupied";
            noon = "Occupied";
            pm = "Occupied";
          } else {
            am = "Open";
            noon = "Open";
            pm = "Open";
          }

          if (holdType) {
            if (am === "Open") am = holdType;
            if (noon === "Open") noon = holdType;
            if (pm === "Open") pm = holdType;
          }

          const holdCo = holdCheckoutByUnitDate.get(key) || null;
          if (holdCo && !holdType) {
            if (am === "Open") am = holdCo;
            if (noon === "Open") noon = holdCo;
          }

          let status = "";
          if (isTurn) {
            status = "Turn";
          } else if (hasCheckIn && !hasCheckOut) {
            status = "Open all morning, next check-in 4pm";
            if (holdType || holdCo) status += ` - ${holdType || holdCo}`;
          } else if (hasCheckOut && !hasCheckIn) {
            const nextCI = getNextCheckIn(cabin.unitId, dateStr);
            status = nextCI
              ? `Check-out 10am - Next check-in ${formatNextCheckIn(nextCI)}`
              : "Check-out 10am - No upcoming check-in";
            if (holdType || holdCo) status += ` - ${holdType || holdCo}`;
          } else if (!isReserved && (holdType || holdCo)) {
            const nextCI = getNextCheckIn(cabin.unitId, dateStr);
            status = nextCI
              ? `Open all day - Next check-in ${formatNextCheckIn(nextCI)} - ${holdType || holdCo}`
              : `Open all day - ${holdType || holdCo}`;
          } else if (!isReserved) {
            const nextCI = getNextCheckIn(cabin.unitId, dateStr);
            status = nextCI
              ? `Open all day - Next check-in ${formatNextCheckIn(nextCI)}`
              : "Open all day - No upcoming check-in";
          } else {
            status = "Occupied";
          }

          rows.push({
            date: dateStr,
            cabinId: cabin.unitId,
            cabinName: cabin.name,
            address: cabin.address,
            type: cabin.type || "",
            snowNotes: cabin.snowNotes || "",
            reserved: isReserved && !holdType,
            checkIn: hasCheckIn,
            checkOut: hasCheckOut,
            turn: isTurn,
            guestCheckingIn: hasCheckIn ? (guestCheckInByUnitDate.get(key) || "") : "",
            guestCheckingOut: hasCheckOut ? (guestCheckOutByUnitDate.get(key) || "") : "",
            am,
            noon,
            pm,
            status,
          });
        }
      }

      res.json({ rows, dates });
    } catch (err: any) {
      res.status(500).json({ message: err.message || "Failed to generate cabin compass data" });
    }
  });

  // === WEEKLY VIEW ===
  app.get("/api/weekly-tasks", async (req, res) => {
    try {
      const numDays = Math.min(Math.max(parseInt(req.query.days as string) || 7, 1), 365);
      const now = new Date();
      const todayStart = new Date(now.toLocaleDateString("en-CA", { timeZone: "America/New_York" }) + "T12:00:00");
      const dates: string[] = [];
      for (let i = 0; i < numDays; i++) {
        const d = new Date(todayStart);
        d.setDate(todayStart.getDate() + i);
        dates.push(d.toISOString().split("T")[0]);
      }

      const windowStart = dates[0];
      const windowEnd = dates[dates.length - 1];
      const dayBeforeStart = new Date(windowStart + "T12:00:00");
      dayBeforeStart.setDate(dayBeforeStart.getDate() - 1);
      const queryStart = dayBeforeStart.toISOString().split("T")[0];

      const [allCabins, relevantBookings, allLogs] = await Promise.all([
        storage.getCabins(),
        db.select({
          unitId: bookings.unitId,
          firstNight: bookings.firstNight,
          lastNight: bookings.lastNight,
          bookingId: bookings.bookingId,
          type: bookings.type,
          resId: bookings.resId,
        }).from(bookings).where(
          and(
            lte(bookings.firstNight, windowEnd),
            gte(bookings.lastNight, queryStart),
          )
        ),
        storage.getMaintenanceLogs(),
      ]);

      const allBookingsForNextCheckin = await db.select({
        unitId: bookings.unitId,
        firstNight: bookings.firstNight,
        resId: bookings.resId,
      }).from(bookings).where(
        gte(bookings.firstNight, windowStart)
      );

      const nextCheckInsByUnit = new Map<string, string[]>();
      for (const b of allBookingsForNextCheckin) {
        const fn = excelDateToString(b.firstNight);
        if (!b.unitId || !fn) continue;
        if (!b.resId) continue;
        if (!nextCheckInsByUnit.has(b.unitId)) {
          nextCheckInsByUnit.set(b.unitId, []);
        }
        nextCheckInsByUnit.get(b.unitId)!.push(fn);
      }
      nextCheckInsByUnit.forEach((dates) => { dates.sort(); });

      const getNextCheckIn = (unitId: string, afterDate: string): string | null => {
        const dates = nextCheckInsByUnit.get(unitId);
        if (!dates) return null;
        for (const d of dates) {
          if (d > afterDate) return d;
        }
        return null;
      };

      const formatNextCheckIn = (dateStr: string): string => {
        const d = new Date(dateStr + "T12:00:00");
        const dayAbbr = d.toLocaleDateString("en-US", { weekday: "short" });
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const dd = String(d.getDate()).padStart(2, "0");
        return `${dayAbbr} ${mm}/${dd}`;
      };

      const normDate = (d: string | null): string | null => d ? excelDateToString(d) : null;

      const checkInsByUnitDate = new Map<string, boolean>();
      const checkOutsByUnitDate = new Map<string, boolean>();
      const reservedByUnitDate = new Map<string, boolean>();
      const bookingTypeByUnitDate = new Map<string, string>();
      const holdCheckoutByUnitDate = new Map<string, string>();

      for (const b of relevantBookings) {
        if (!b.unitId) continue;
        if (!b.resId && !b.bookingId) continue;
        const firstNight = normDate(b.firstNight);
        const lastNight = normDate(b.lastNight);
        const isHold = b.type && b.type !== "Reservation";

        if (!isHold) {
          if (firstNight) {
            checkInsByUnitDate.set(`${b.unitId}_${firstNight}`, true);
          }
          if (lastNight) {
            const lastNightDate = new Date(lastNight + "T12:00:00");
            lastNightDate.setDate(lastNightDate.getDate() + 1);
            const checkOutDate = lastNightDate.toISOString().split("T")[0];
            checkOutsByUnitDate.set(`${b.unitId}_${checkOutDate}`, true);
          }
          if (firstNight && lastNight) {
            const start = new Date(firstNight + "T12:00:00");
            const end = new Date(lastNight + "T12:00:00");
            const cur = new Date(start);
            while (cur <= end) {
              reservedByUnitDate.set(`${b.unitId}_${cur.toISOString().split("T")[0]}`, true);
              cur.setDate(cur.getDate() + 1);
            }
          }
        } else {
          if (firstNight && lastNight) {
            const start = new Date(firstNight + "T12:00:00");
            const end = new Date(lastNight + "T12:00:00");
            const cur = new Date(start);
            while (cur <= end) {
              bookingTypeByUnitDate.set(`${b.unitId}_${cur.toISOString().split("T")[0]}`, b.type!);
              cur.setDate(cur.getDate() + 1);
            }
            const holdCheckoutDate = new Date(end);
            holdCheckoutDate.setDate(holdCheckoutDate.getDate() + 1);
            const holdCoKey = `${b.unitId}_${holdCheckoutDate.toISOString().split("T")[0]}`;
            if (!bookingTypeByUnitDate.has(holdCoKey)) {
              holdCheckoutByUnitDate.set(holdCoKey, b.type!);
            }
          }
        }
      }

      const openLogs = allLogs.filter((l) => l.status !== "Complete");

      const logsByCabin = new Map<string, typeof openLogs>();
      for (const log of openLogs) {
        if (!logsByCabin.has(log.cabinId)) {
          logsByCabin.set(log.cabinId, []);
        }
        logsByCabin.get(log.cabinId)!.push(log);
      }

      const days: Array<{
        date: string;
        label: string;
        items: Array<{
          date: string;
          cabinId: string;
          cabinName: string;
          task: string;
          notes: string;
          assignedTo: string;
          priority: string;
          status: string;
          type: string;
          logId: number;
          cabinStatus: string;
        }>;
      }> = [];

      for (const dateStr of dates) {
        const d = new Date(dateStr + "T12:00:00");
        const dayName = d.toLocaleDateString("en-US", { weekday: "long" });
        const dateLabel = d.toLocaleDateString("en-US", { month: "numeric", day: "numeric", year: "numeric" });
        const label = `${dayName} ${dateLabel}`;

        const items: typeof days[0]["items"] = [];

        for (const cabin of allCabins) {
          const key = `${cabin.unitId}_${dateStr}`;
          const hasCheckIn = checkInsByUnitDate.has(key);
          const hasCheckOut = checkOutsByUnitDate.has(key);
          const isReserved = reservedByUnitDate.has(key);
          const holdType = bookingTypeByUnitDate.get(key) || null;
          const holdCo = holdCheckoutByUnitDate.get(key) || null;
          const isTurn = hasCheckIn && hasCheckOut;

          let cabinStatus = "";
          if (isTurn) {
            cabinStatus = "Turn";
          } else if (hasCheckIn && !hasCheckOut) {
            cabinStatus = "Open all morning, next check-in 4pm";
            if (holdType || holdCo) cabinStatus += ` - ${holdType || holdCo}`;
          } else if (hasCheckOut && !hasCheckIn) {
            const nextCI = getNextCheckIn(cabin.unitId, dateStr);
            cabinStatus = nextCI
              ? `Check-out 10am - Next check-in ${formatNextCheckIn(nextCI)}`
              : "Check-out 10am - No upcoming check-in";
            if (holdType || holdCo) cabinStatus += ` - ${holdType || holdCo}`;
          } else if (!isReserved && (holdType || holdCo)) {
            const nextCI = getNextCheckIn(cabin.unitId, dateStr);
            cabinStatus = nextCI
              ? `Open all day - Next check-in ${formatNextCheckIn(nextCI)} - ${holdType || holdCo}`
              : `Open all day - ${holdType || holdCo}`;
          } else if (!isReserved) {
            const nextCI = getNextCheckIn(cabin.unitId, dateStr);
            cabinStatus = nextCI
              ? `Open all day - Next check-in ${formatNextCheckIn(nextCI)}`
              : "Open all day - No upcoming check-in";
          } else {
            cabinStatus = "Occupied";
          }

          const cabinLogs = logsByCabin.get(cabin.unitId) || [];
          for (const log of cabinLogs) {
            const isFullyOccupied = isReserved && !hasCheckIn && !hasCheckOut;
            const showTask = !isFullyOccupied || (!!log.assignIfOccupied && !!log.assigned);
            if (showTask) {
              items.push({
                date: dateStr,
                cabinId: cabin.unitId,
                cabinName: cabin.name,
                task: log.description,
                notes: log.notes || "",
                assigned: !!log.assigned,
                assignedTo: log.assignedTo || "",
                priority: log.priority || "",
                status: log.status || "",
                type: log.type || "",
                logId: log.id,
                cabinStatus,
              });
            }
          }
        }

        days.push({ date: dateStr, label, items });
      }

      res.json({ days });
    } catch (err: any) {
      res.status(500).json({ message: err.message || "Failed to generate weekly tasks" });
    }
  });

  // === BOOKINGS ===
  app.get("/api/bookings", async (req, res) => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit as string) || 100));
    const search = (req.query.search as string) || "";
    const cabins = req.query.cabins ? (req.query.cabins as string).split(",").filter(Boolean) : [];
    const sources = req.query.sources ? (req.query.sources as string).split(",").filter(Boolean) : [];
    const sortKey = (req.query.sortKey as string) || "";
    const sortDir = (req.query.sortDir as string) || "asc";
    const checkInFrom = (req.query.checkInFrom as string) || "";
    const checkInTo = (req.query.checkInTo as string) || "";
    const types = req.query.types ? (req.query.types as string).split(",").filter(Boolean) : [];

    const result = await storage.getBookingsPaginated({ page, limit, search, cabins, sources, sortKey, sortDir, checkInFrom, checkInTo, types });
    res.json(result);
  });

  app.get("/api/bookings/calendar", async (req, res) => {
    const startDate = (req.query.startDate as string) || "";
    const endDate = (req.query.endDate as string) || "";
    if (!startDate || !endDate) {
      return res.status(400).json({ error: "startDate and endDate are required" });
    }
    const rows = await db.select({
      unitId: bookings.unitId,
      cabinName: bookings.cabinName,
      firstNight: bookings.firstNight,
      lastNight: bookings.lastNight,
      type: bookings.type,
      firstName: bookings.firstName,
      lastName: bookings.lastName,
      email: bookings.email,
      phone: bookings.phone,
      nights: bookings.nights,
      fees: bookings.fees,
      tax: bookings.tax,
      total: bookings.total,
      rent: bookings.rent,
      payments: bookings.payments,
      balDue: bookings.balDue,
      adults: bookings.adults,
      children: bookings.children,
      people: bookings.people,
    })
    .from(bookings)
    .where(
      and(
        lte(bookings.firstNight, endDate),
        gte(bookings.lastNight, startDate)
      )
    );
    const normalizedRows = rows.map(r => ({
      ...r,
      firstNight: excelDateToString(r.firstNight),
      lastNight: excelDateToString(r.lastNight),
    }));
    res.json(normalizedRows);
  });

  app.get("/api/bookings/filter-options", async (_req, res) => {
    const options = await storage.getBookingFilterOptions();
    res.json(options);
  });

  app.post("/api/bookings/clear", async (req, res) => {
    await storage.clearBookings();
    audit(req.session?.userEmail || "unknown", `Cleared all bookings data`);
    res.json({ ok: true });
  });

  app.post("/api/bookings/normalize-dates", requireAdmin, async (req, res) => {
    try {
      const allBookings = await db.select({
        id: bookings.id,
        firstNight: bookings.firstNight,
        lastNight: bookings.lastNight,
        creationDate: bookings.creationDate,
      }).from(bookings);

      let updated = 0;
      for (const b of allBookings) {
        const normFirst = excelDateToString(b.firstNight);
        const normLast = excelDateToString(b.lastNight);
        const normCreation = excelDateToString(b.creationDate);

        const setFirst = normFirst !== null ? normFirst : b.firstNight;
        const setLast = normLast !== null ? normLast : b.lastNight;
        const setCreation = normCreation !== null ? normCreation : b.creationDate;

        if (setFirst !== b.firstNight || setLast !== b.lastNight || setCreation !== b.creationDate) {
          await db.update(bookings).set({
            firstNight: setFirst,
            lastNight: setLast,
            creationDate: setCreation,
          }).where(eq(bookings.id, b.id));
          updated++;
        }
      }

      res.json({ ok: true, total: allBookings.length, updated });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.post("/api/bookings/import", upload.single("file"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const workbook = XLSX.read(req.file.buffer, { type: "buffer" });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];

      const headerRow = XLSX.utils.sheet_to_json(sheet, { header: 1 })[0] as string[];
      if (!headerRow || !validateTemplateHeaders(headerRow)) {
        return res.status(400).json({ message: "The uploaded file does not match the expected booking import template. Please use the correct template and try again." });
      }

      const rawRows = XLSX.utils.sheet_to_json(sheet);
      const bookingRows = parseBookingRows(rawRows);
      await storage.clearBookings();
      await storage.bulkInsertBookings(bookingRows);

      await storage.setSetting("bookings_last_import", new Date().toISOString());

      audit(req.session?.userEmail || "unknown", `Imported bookings: ${bookingRows.length} records from uploaded file`);
      res.json({ imported: bookingRows.length });
    } catch (err: any) {
      res.status(500).json({ message: err.message || "Import failed" });
    }
  });

  app.get("/api/bookings/last-import", async (_req, res) => {
    const value = await storage.getSetting("bookings_last_import");
    res.json({ lastImport: value });
  });

  // === CABIN INFO ===
  app.get("/api/cabin-info", requireAuth, async (req, res) => {
    const cabinId = req.query.cabinId as string | undefined;
    const category = req.query.category as string | undefined;
    const field = req.query.field as string | undefined;
    const includeInactive = req.query.includeInactive === "true";
    const conditions = [];
    if (!includeInactive) conditions.push(dsql`(${cabinInfo.status} = 'Active' OR ${cabinInfo.status} IS NULL)`);
    if (cabinId) conditions.push(eq(cabinInfo.cabinId, cabinId));
    if (category) conditions.push(eq(cabinInfo.category, category));
    if (field) conditions.push(eq(cabinInfo.field, field));
    const rows = conditions.length > 0
      ? await db.select().from(cabinInfo).where(and(...conditions)).orderBy(cabinInfo.sortOrder, cabinInfo.field)
      : await db.select().from(cabinInfo).orderBy(cabinInfo.sortOrder, cabinInfo.field);
    res.json(rows);
  });

  app.get("/api/cabin-info/categories", requireAuth, async (req, res) => {
    const includeInactive = req.query.includeInactive === "true";
    const query = db.selectDistinct({ category: cabinInfo.category }).from(cabinInfo);
    const rows = includeInactive
      ? await query.orderBy(cabinInfo.category)
      : await query.where(dsql`(${cabinInfo.status} = 'Active' OR ${cabinInfo.status} IS NULL)`).orderBy(cabinInfo.category);
    res.json(rows.map((r) => r.category));
  });

  app.get("/api/cabin-info/fields", requireAuth, async (req, res) => {
    const category = req.query.category as string | undefined;
    if (!category) return res.status(400).json({ error: "category is required" });
    const includeInactive = req.query.includeInactive === "true";
    const conditions: any[] = [eq(cabinInfo.category, category)];
    if (!includeInactive) conditions.push(dsql`(${cabinInfo.status} = 'Active' OR ${cabinInfo.status} IS NULL)`);
    const rows = await db.selectDistinct({ field: cabinInfo.field })
      .from(cabinInfo)
      .where(and(...conditions))
      .orderBy(cabinInfo.field);
    res.json(rows.map((r) => r.field));
  });

  app.patch("/api/cabin-info", requireAdmin, async (req, res) => {
    const updates: { cabinId: string; category: string; field: string; value: string }[] = req.body;
    if (!Array.isArray(updates) || updates.length === 0) {
      return res.status(400).json({ error: "Array of updates required" });
    }
    for (const u of updates) {
      await db.update(cabinInfo)
        .set({ value: u.value })
        .where(
          and(
            eq(cabinInfo.cabinId, u.cabinId),
            eq(cabinInfo.category, u.category),
            eq(cabinInfo.field, u.field)
          )
        );
    }
    res.json({ ok: true, count: updates.length });
  });

  app.get("/api/cabin-info/structure", requireAuth, async (_req, res) => {
    const rows = await db.execute(dsql`
      SELECT DISTINCT ON (category, field) category, field, status, sort_order
      FROM cabin_info
      ORDER BY category, field, id
    `);
    const typed = (rows.rows || rows) as { category: string; field: string; status: string | null; sort_order: number | null }[];
    const structure: Record<string, { fields: { name: string; status: string; sortOrder: number }[]; status: string }> = {};
    for (const r of typed) {
      if (!structure[r.category]) {
        structure[r.category] = { fields: [], status: "Active" };
      }
      structure[r.category].fields.push({ name: r.field, status: r.status || "Active", sortOrder: r.sort_order ?? 0 });
    }
    for (const cat of Object.keys(structure)) {
      structure[cat].fields.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
      const allInactive = structure[cat].fields.every((f) => f.status === "Inactive");
      if (allInactive && structure[cat].fields.length > 0) {
        structure[cat].status = "Inactive";
      }
    }
    res.json(structure);
  });

  app.patch("/api/cabin-info/reorder-fields", requireAdmin, async (req, res) => {
    const { category, fields } = req.body as { category: string; fields: string[] };
    if (!category || !Array.isArray(fields)) return res.status(400).json({ error: "category and fields array are required" });
    for (let i = 0; i < fields.length; i++) {
      await db.update(cabinInfo)
        .set({ sortOrder: i })
        .where(and(eq(cabinInfo.category, category), eq(cabinInfo.field, fields[i])));
    }
    res.json({ ok: true });
  });

  app.post("/api/cabin-info/category", requireAdmin, async (req, res) => {
    const { category, field } = req.body;
    if (!category || !field) return res.status(400).json({ error: "category and field are required" });
    const existing = await db.select().from(cabinInfo)
      .where(and(eq(cabinInfo.category, category), eq(cabinInfo.field, field)))
      .limit(1);
    if (existing.length > 0) return res.status(409).json({ error: "This category/field combination already exists" });
    const allCabins = await db.select({ unitId: cabins.unitId, name: cabins.name }).from(cabins);
    const inserts = allCabins.map((c) => ({
      cabinId: c.unitId,
      cabinName: c.name,
      category,
      field,
      value: "",
      status: "Active",
      sortOrder: 0,
    }));
    if (inserts.length > 0) {
      await db.insert(cabinInfo).values(inserts);
    }
    res.json({ ok: true, cabinCount: inserts.length });
  });

  app.post("/api/cabin-info/field", requireAdmin, async (req, res) => {
    const { category, field } = req.body;
    if (!category || !field) return res.status(400).json({ error: "category and field are required" });
    const existing = await db.select().from(cabinInfo)
      .where(and(eq(cabinInfo.category, category), eq(cabinInfo.field, field)))
      .limit(1);
    if (existing.length > 0) return res.status(409).json({ error: "This field already exists in the category" });
    const maxOrder = await db.select({ max: dsql`COALESCE(MAX(${cabinInfo.sortOrder}), -1)` })
      .from(cabinInfo).where(eq(cabinInfo.category, category));
    const nextOrder = ((maxOrder[0]?.max as number) ?? -1) + 1;
    const allCabins = await db.select({ unitId: cabins.unitId, name: cabins.name }).from(cabins);
    const inserts = allCabins.map((c) => ({
      cabinId: c.unitId,
      cabinName: c.name,
      category,
      field,
      value: "",
      status: "Active",
      sortOrder: nextOrder,
    }));
    if (inserts.length > 0) {
      await db.insert(cabinInfo).values(inserts);
    }
    res.json({ ok: true, cabinCount: inserts.length });
  });

  app.patch("/api/cabin-info/category-status", requireAdmin, async (req, res) => {
    const { category, status } = req.body;
    if (!category || !["Active", "Inactive"].includes(status)) {
      return res.status(400).json({ error: "category and valid status (Active/Inactive) required" });
    }
    const result = await db.update(cabinInfo)
      .set({ status })
      .where(eq(cabinInfo.category, category));
    res.json({ ok: true });
  });

  app.patch("/api/cabin-info/field-status", requireAdmin, async (req, res) => {
    const { category, field, status } = req.body;
    if (!category || !field || !["Active", "Inactive"].includes(status)) {
      return res.status(400).json({ error: "category, field, and valid status required" });
    }
    await db.update(cabinInfo)
      .set({ status })
      .where(and(eq(cabinInfo.category, category), eq(cabinInfo.field, field)));
    res.json({ ok: true });
  });

  app.patch("/api/cabin-info/rename-category", requireAdmin, async (req, res) => {
    const { oldName, newName } = req.body;
    if (!oldName || !newName) return res.status(400).json({ error: "oldName and newName required" });
    const existing = await db.select().from(cabinInfo)
      .where(eq(cabinInfo.category, newName)).limit(1);
    if (existing.length > 0) return res.status(409).json({ error: "A category with that name already exists" });
    await db.update(cabinInfo)
      .set({ category: newName })
      .where(eq(cabinInfo.category, oldName));
    res.json({ ok: true });
  });

  app.patch("/api/cabin-info/rename-field", requireAdmin, async (req, res) => {
    const { category, oldName, newName } = req.body;
    if (!category || !oldName || !newName) return res.status(400).json({ error: "category, oldName, and newName required" });
    const existing = await db.select().from(cabinInfo)
      .where(and(eq(cabinInfo.category, category), eq(cabinInfo.field, newName))).limit(1);
    if (existing.length > 0) return res.status(409).json({ error: "A field with that name already exists in this category" });
    await db.update(cabinInfo)
      .set({ field: newName })
      .where(and(eq(cabinInfo.category, category), eq(cabinInfo.field, oldName)));
    res.json({ ok: true });
  });

  // === AUDIT LOGS ===
  app.get("/api/audit-logs", requireAdmin, async (req, res) => {
    const search = (req.query.search as string) || "";
    const userEmail = (req.query.userEmail as string) || "";
    const startDate = (req.query.startDate as string) || "";
    const endDate = (req.query.endDate as string) || "";
    const logs = await storage.getAuditLogs({ search, userEmail, startDate, endDate });
    res.json(logs);
  });

  app.get("/api/audit-logs/users", requireAdmin, async (_req, res) => {
    const users = await storage.getAuditLogUsers();
    res.json(users);
  });

  app.delete("/api/audit-logs", requireAdmin, async (req, res) => {
    await storage.clearAuditLogs();
    audit(req.session?.userEmail || "unknown", `Cleared all audit logs`);
    res.json({ ok: true });
  });

  app.post("/api/audit-logs/export", async (req, res) => {
    const { page } = req.body;
    audit(req.session?.userEmail || "unknown", `Exported data from ${page || "unknown page"}`);
    res.json({ ok: true });
  });

  app.post("/api/reset-test-data", requireAdmin, async (req, res) => {
    try {
      const filePath = path.resolve("attached_assets/file_1771694355476.xlsx");
      if (!fs.existsSync(filePath)) {
        return res.status(500).json({ message: "Reset data file not found" });
      }
      const fileBuffer = fs.readFileSync(filePath);
      const workbook = XLSX.read(fileBuffer, { type: "buffer" });
      const getSheet = (name: string) => {
        const sheet = workbook.Sheets[name];
        if (!sheet) return [];
        return XLSX.utils.sheet_to_json(sheet);
      };
      const getSheetRaw = (name: string) => {
        const sheet = workbook.Sheets[name];
        if (!sheet) return [];
        return XLSX.utils.sheet_to_json(sheet, { header: 1 }) as any[][];
      };

      const cabinRows = getSheet("cabins").map((r: any) => ({
        unitId: String(r["unit_id"] ?? ""),
        name: String(r["name"] ?? ""),
        address: r["address"] ? String(r["address"]) : null,
        type: r["type"] ? String(r["type"]) : null,
        snowNotes: r["snow_notes"] ? String(r["snow_notes"]) : null,
      }));

      const maintenanceLogRows = getSheet("maintenance_logs").map((r: any) => ({
        cabinId: String(r["cabin_id"] ?? ""),
        cabinName: String(r["cabin_name"] ?? ""),
        description: String(r["description"] ?? ""),
        assignedTo: r["assigned"] ? String(r["assigned"]) : null,
        priority: r["priority"] ? String(r["priority"]) : null,
        status: r["status"] ? String(r["status"]) : null,
        type: r["type"] ? String(r["type"]) : null,
        logDate: excelDateToString(r["log_date"]),
        notes: r["notes"] ? String(r["notes"]) : null,
        recurring: r["recurring"] ? String(r["recurring"]) : null,
        completedDate: excelDateToString(r["completed_date"]),
        photo: r["photo"] ? String(r["photo"]) : null,
        comment: r["comment"] ? String(r["comment"]) : null,
        completedBy: r["completed_by"] ? String(r["completed_by"]) : null,
      }));

      const recurringMaintenanceRows = getSheet("recurring_maintenance").map((r: any) => ({
        cabinId: String(r["cabin_id"] ?? ""),
        description: String(r["description"] ?? ""),
        assignedTo: r["assigned"] ? String(r["assigned"]) : null,
        priority: r["priority"] ? String(r["priority"]) : null,
        status: r["status"] ? String(r["status"]) : null,
        lastDone: excelDateToString(r["last_done"]),
        recurrDays: r["recurr_days"] != null ? Number(r["recurr_days"]) : null,
      }));

      const recurringTaskRows = getSheet("validation_recurring_tasks").map((r: any) => ({
        name: String(r["Recurring Task"] ?? r["name"] ?? ""),
        notes: r["Notes"] ?? r["notes"] ? String(r["Notes"] ?? r["notes"]) : null,
        recurrDays: r["Frequency"] ?? r["recurr_days"] != null ? Number(r["Frequency"] ?? r["recurr_days"]) : null,
      }));

      const peopleRows = getSheet("validation_people").map((r: any) => ({
        name: String(r["name"] ?? ""),
      }));

      const priorityRows = getSheet("validation_priorities").map((r: any) => ({
        name: String(r["name"] ?? ""),
      }));

      const maintStatusRows = getSheet("validation_maint_status").map((r: any) => ({
        name: String(r["name"] ?? ""),
      }));

      const recurringStatusRaw = getSheetRaw("validation_recurring_statuses");
      const recurringStatusRows: { name: string }[] = [];
      for (const row of recurringStatusRaw) {
        const val = row[0] && String(row[0]).trim();
        if (val && val.toLowerCase() !== "name") {
          recurringStatusRows.push({ name: val });
        }
      }

      const bookingRows = getSheet("bookings").map((r: any) => ({
        resId: r["res_id"] ? String(r["res_id"]) : null,
        bookingId: r["booking_id"] ? String(r["booking_id"]) : null,
        creationDate: excelDateToString(r["creation_date"]),
        firstName: r["first_name"] ? String(r["first_name"]) : null,
        lastName: r["last_name"] ? String(r["last_name"]) : null,
        phone: r["phone"] ? String(r["phone"]) : null,
        email: r["email"] ? String(r["email"]) : null,
        type: r["type"] ? String(r["type"]) : null,
        adults: r["adults"] != null ? Number(r["adults"]) || 0 : null,
        children: r["children"] != null ? Number(r["children"]) || 0 : null,
        people: r["people"] != null ? Number(r["people"]) || 0 : null,
        firstNight: excelDateToString(r["first_night"]),
        lastNight: excelDateToString(r["last_night"]),
        nights: r["nights"] != null ? Number(r["nights"]) || 0 : null,
        cabinName: r["cabin_name"] ? String(r["cabin_name"]) : null,
        unitId: r["unit_id"] ? String(r["unit_id"]) : null,
        fees: r["fees"] != null ? String(r["fees"]) : null,
        tax: r["tax"] != null ? String(r["tax"]) : null,
        total: r["total"] != null ? String(r["total"]) : null,
        rent: r["rent"] != null ? String(r["rent"]) : null,
        payments: r["payments"] != null ? String(r["payments"]) : null,
        balDue: r["bal_due"] != null ? String(r["bal_due"]) : null,
        source: r["source"] ? String(r["source"]) : null,
      }));

      const result = await storage.resetAllData({
        cabinRows,
        maintenanceLogRows,
        recurringMaintenanceRows,
        recurringTaskRows,
        peopleRows,
        priorityRows,
        maintStatusRows,
        recurringStatusRows,
        bookingRows,
      });

      audit(req.session?.userEmail || "unknown", `Reset test data: ${Object.entries(result.counts).map(([k, v]) => `${k}=${v}`).join(", ")}`);
      res.json(result);
    } catch (err: any) {
      console.error("Reset test data error:", err);
      res.status(500).json({ message: err.message || "Reset failed" });
    }
  });

  // ── HeavenChat (AI Assistant) ──

  const HEAVENCHAT_SCHEMA = `
DATABASE SCHEMA (PostgreSQL):

TABLE cabins (id serial PK, unit_id text UNIQUE, name text, address text, type text ['City'|'County'], snow_notes text)
TABLE maintenance_logs (id serial PK, cabin_id text, cabin_name text, description text, notes text, assigned_to text, assigned boolean, priority text, status text, type text ['Recurring'|'Non-Recurring'], recurring text, log_date text, completed_date text, completed_by text, photo text, comment text, order_items jsonb -- array of {name, completed} for "Need to Order" or "Ordered" status tasks)
TABLE maintenance_photos (id serial PK, maintenance_log_id integer, url text, uploaded_at text)
TABLE recurring_maintenance (id serial PK, cabin_id text, recurring_task_id integer, description text, assigned_to text, priority text, status text ['Active'|'Inactive'], last_done text, recurr_days integer)
TABLE validation_recurring_tasks (id serial PK, name text, notes text, recurr_days integer)
TABLE bookings (id serial PK, res_id text, booking_id text, creation_date text, first_name text, last_name text, phone text, email text, type text, adults integer, children integer, people integer, first_night text, last_night text, nights integer, cabin_name text, unit_id text, fees text, tax text, total text, rent text, payments text, bal_due text, source text)
TABLE validation_people (id serial PK, name text UNIQUE)
TABLE validation_priorities (id serial PK, name text UNIQUE)
TABLE validation_maint_statuses (id serial PK, name text UNIQUE)
TABLE validation_recurring_statuses (id serial PK, name text UNIQUE)

KEY RELATIONSHIPS:
- cabins.unit_id links to maintenance_logs.cabin_id, recurring_maintenance.cabin_id, bookings.unit_id
- cabins.name links to bookings.cabin_name
- recurring_maintenance.recurring_task_id links to validation_recurring_tasks.id
- maintenance_photos.maintenance_log_id links to maintenance_logs.id

IMPORTANT NOTES:
- Date fields (log_date, completed_date, first_night, last_night, last_done, creation_date) are stored as TEXT in formats like 'YYYY-MM-DD' or 'MM/DD/YYYY'. Use text comparison or CAST as needed.
- A maintenance item is "open" when status != 'Complete' AND completed_date IS NULL.
- A maintenance item is "completed" when status = 'Complete' OR completed_date IS NOT NULL.
- A cabin is "available"/"open" on a date when NO booking has first_night <= date AND last_night >= date.
- Cabin type "City" = Gatlinburg city limits, "County" = Sevier County outside city.
- A recurring task is "overdue" when last_done + recurr_days interval < today (or last_done IS NULL).
- Priority values: Emergency, High, Med, Low, Info
- Maintenance status values: New, Complete, Need to Order, Ordered, MCM Maint, Info Only, Schedule with Vendor Needed, Escalated
- People: Josh, Christia, Matt, Pat, Vendor, MCM

BOOKING & AVAILABILITY QUERY PATTERNS:
All booking date fields (first_night, last_night, creation_date) use 'YYYY-MM-DD' text format. Direct string comparison (e.g., first_night >= '2026-03-01') works correctly for date ordering.

1. FIND AVAILABLE CABINS for a date range (cabins with NO overlapping booking):
   SELECT c.unit_id, c.name FROM cabins c WHERE NOT EXISTS (SELECT 1 FROM bookings b WHERE b.unit_id = c.unit_id AND b.first_night <= '2026-03-15' AND b.last_night >= '2026-03-10') ORDER BY c.name LIMIT 500

2. FIND UPCOMING BOOKINGS for a specific cabin:
   SELECT first_night, last_night, type, first_name, last_name, nights, adults, children FROM bookings WHERE unit_id = '101' AND first_night >= '2026-03-01' ORDER BY first_night LIMIT 500

3. COUNT BOOKINGS / OCCUPANCY for a date range:
   SELECT c.unit_id, c.name, COUNT(b.id) AS booking_count, SUM(CAST(NULLIF(b.total, '') AS numeric)) AS total_revenue FROM cabins c LEFT JOIN bookings b ON b.unit_id = c.unit_id AND b.first_night <= '2026-03-31' AND b.last_night >= '2026-03-01' GROUP BY c.unit_id, c.name ORDER BY booking_count DESC LIMIT 500

4. FIND OPEN GAPS between bookings for a cabin (next available periods):
   SELECT unit_id, last_night AS prev_checkout, LEAD(first_night) OVER (PARTITION BY unit_id ORDER BY first_night) AS next_checkin FROM bookings WHERE unit_id = '101' AND last_night >= '2026-03-01' ORDER BY first_night LIMIT 500

5. BOOKING TYPE BREAKDOWN (Reservation vs Maintenance vs Housekeeping vs Other):
   SELECT type, COUNT(*) AS count FROM bookings WHERE first_night >= '2026-03-01' AND first_night <= '2026-03-31' GROUP BY type ORDER BY count DESC LIMIT 500

6. GUEST LOOKUP by name, email, or phone:
   SELECT cabin_name, unit_id, first_night, last_night, first_name, last_name, email, phone, type FROM bookings WHERE LOWER(first_name || ' ' || last_name) LIKE LOWER('%smith%') ORDER BY first_night DESC LIMIT 500

7. CABINS WITH MOST AVAILABILITY in a period (fewest booked nights):
   SELECT c.unit_id, c.name, COALESCE(SUM(CAST(b.nights AS integer)), 0) AS booked_nights FROM cabins c LEFT JOIN bookings b ON b.unit_id = c.unit_id AND b.first_night <= '2026-03-31' AND b.last_night >= '2026-03-01' AND b.type = 'Reservation' GROUP BY c.unit_id, c.name ORDER BY booked_nights ASC LIMIT 500

8. DAILY AVAILABILITY using generate_series (count of available cabins per day):
   SELECT d::date AS day, COUNT(*) AS available_cabins FROM generate_series('2026-03-01'::date, '2026-03-31'::date, '1 day') d CROSS JOIN cabins c WHERE NOT EXISTS (SELECT 1 FROM bookings b WHERE b.unit_id = c.unit_id AND b.first_night <= d::date::text AND b.last_night >= d::date::text) GROUP BY d::date ORDER BY d::date LIMIT 500

IMPORTANT: When the user asks about "availability" or "open cabins," always query the bookings table — do NOT try to answer from company knowledge alone. Availability is dynamic data that changes with every booking.

SECURITY: You may ONLY query the tables listed above. Do NOT access app_users, audit_logs, app_settings, or users tables. Do NOT include semicolons in queries. Do NOT use INTO, pg_catalog, pg_sleep, information_schema, or any PostgreSQL system functions.

=== HEAVEN'S CABINS COMPANY KNOWLEDGE ===

BRAND: Heaven's Cabins — Gatlinburg's Most Luxurious Cabins. A collection of elegantly finished luxury vacation rental homes with breathtaking views and spectacular outdoor living spaces in the Smoky Mountains. Secured the top spot for vacation home rentals in Tennessee and earned a position among the top 20 in the nation by US Travel News. Located in sought-after areas like Chalet Village and Greystone Heights.

CONTACT: Phone 865-263-1980, Office Hours Daily 9am-6pm Eastern Time, Email stay@heavenscabins.com, Website heavenscabins.com

COMPANY STORY: Founded by husband-and-wife team Andre and Lauren, who frequently visited Gatlinburg. They purchased a vacation home, then moved to East Tennessee to grow the business. On November 28, 2016, they lost 7 of 8 cabins in a devastating wildfire. They rebuilt everything and continued expanding. Friends Matt and Monica joined — Matt heads customer service and day-to-day operations, Monica handles graphic design and marketing. Patrick (Andre's cousin) heads accounting and helps with customer service. Josh leads the maintenance team. Christia assists in keeping cabins fully stocked.

THE TEAM:
- Andre & Lauren: Heaven's Cabins Owners
- Matt & Monica: MMPD Owners, operations/marketing
- Pat (Patrick) & Jocelle: MMPD Owners, accounting/customer service
- Josh & Christia: Maintenance team

CABIN DETAILS (51 properties on heavenscabins.com, all have hot tub, game room, fully stocked kitchen, mountain views, Wi-Fi, cable TV):
- A Little Bit Of Heaven: 1,425 sqft, sleeps 6, 2 beds, 2 baths. Game room: shuffleboard, foosball. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: Chalet Village, views of Mt. LeConte.
- A Slice of Heaven: 1,950 sqft, sleeps 6, 2 beds, 2 baths. Game room: pool table, shuffleboard, foosball, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: Chalet Village, views of Mt. LeConte.
- Above It All: 2,750 sqft, sleeps 8, 4 beds, 4 baths. Game room: pool table, shuffleboard, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: Greystone Heights, views of Mt. LeConte.
- Badens Haven: 2,100 sqft, sleeps 6, 2 beds, 2 baths. Game room: pool table, shuffleboard, foosball, poker. Outdoor: hot tub, grill. Indoor: fireplace, king beds. Location: Chalet Village, views of Mt. LeConte.
- Beyond Heaven: 4,080 sqft, sleeps 12, 6 beds, 6 baths. Game room: pool table, shuffleboard, foosball, air hockey, arcade, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, theater, king beds. Location: Chalet Village, panoramic Mt. LeConte views, 3 levels of decks.
- Birds Eye View: 3,150 sqft, sleeps 8, 4 beds, 3 baths. Game room: pool table, shuffleboard, foosball, poker. Outdoor: hot tub, fire pit, grill. Indoor: theater, fireplace, king beds. Location: Chalet Village, views of Mt. LeConte.
- Cedar Tops: 4,040 sqft, sleeps 12, 6 beds, 6 baths. Game room: pool table, foosball, air hockey, arcade, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, theater, nursery, king beds. Location: Chalet Village North, 180-degree views of Mt. LeConte.
- City Lights: 1,500 sqft, sleeps 6, 2 beds, 2 baths. Game room: shuffleboard, foosball, arcade. Outdoor: hot tub, grill. Indoor: theater, fireplace, king beds. Location: Greystone Heights, views of Mt. LeConte and downtown.
- Closer to Heaven: 2,120 sqft, sleeps 8, 3 beds, 3 baths. Game room: shuffleboard, foosball, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, theater, king beds. Location: Chalet Village, views of Mt. LeConte.
- Colts Cove: 1,500 sqft, sleeps 6, 2 beds, 2 baths. Game room: shuffleboard, foosball. Outdoor: hot tub, grill. Indoor: fireplace, king beds. Location: near downtown, views of Mt. LeConte.
- Floating In Heaven: 1,700 sqft, sleeps 6, 2 beds, 2 baths. Game room: pool table, foosball, arcade, ping pong, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: Chalet Village, mountain views.
- Heaven On Earth: 1,900 sqft, sleeps 6, 3 beds, 3 baths. Game room: pool table, shuffleboard, foosball, arcade. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: Chalet Village, 3 master suites with private deck access.
- Heaven's Backyard: 2,300 sqft, sleeps 8, 3 beds, 3 baths. Game room: foosball, shuffleboard, air hockey, arcade, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: near downtown Gatlinburg.
- Heaven's Crown: 7,500 sqft, sleeps 18, 9 beds, 9 baths. VRBO Vacation Rental of the Year. Game room: pool table, foosball, shuffleboard, air hockey, arcade, ping pong, poker. Outdoor: hot tub, 12x22 heated indoor pool, fire pit, grill. Indoor: theater, fireplace, nursery, king beds, 2 dishwashers, 2 refrigerators, 2 ovens. Location: Greystone Heights, 1 mile from downtown.
- Heaven's Escape: 1,470 sqft, sleeps 6, 2 beds, 2 baths. Game room: shuffleboard, foosball, arcade. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: Chalet Village, views of Mt. LeConte.
- Heaven's Hangout: 2,200 sqft, sleeps 6, 3 beds, 3 baths. Game room: pool table, shuffleboard, foosball, arcade, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: Chalet Village, views of Mt. LeConte.
- Heaven's Heartbeat: 1,050 sqft, sleeps 6, 2 beds, 2 baths. Game room: shuffleboard, arcade. Outdoor: hot tub, fire pit. Indoor: fireplace, king beds. Location: Chalet Village, views of Mt. LeConte.
- Heaven's Lookout: 1,900 sqft, sleeps 6, 2 beds, 2 baths. Game room: pool table, shuffleboard, foosball, poker. Outdoor: hot tub, grill. Indoor: fireplace, king beds. Location: Chalet Village North, 3 miles from downtown, screened porches.
- Heaven's Mountain Lodge: 3,900 sqft, sleeps 12, 6 beds, 6 baths. Game room: shuffleboard, foosball, arcade, poker. Outdoor: hot tub, fire pit, grill. Indoor: theater, fireplace, king beds. Location: Chalet Village, panoramic views of Mt. LeConte and surrounding valleys.
- Heaven's Paradise: 5,700 sqft, sleeps 16, 8 beds, 6 baths. Game room: pool table, shuffleboard, foosball, air hockey. Outdoor: hot tub, indoor pool, fire pit, grill. Indoor: theater, fireplace, nursery, king beds. Location: above downtown Gatlinburg, breathtaking Smoky Mountain views. 6 master suites, 2 youth rooms, 2 nurseries.
- Heaven's Peak: 2,350 sqft, sleeps 8, 3 beds, 3 baths. Game room: shuffleboard, foosball, arcade. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: Chalet Village, views of Mt. LeConte.
- Heaven's Playground: 3,450 sqft, sleeps 10, 5 beds, 4 baths. Game room: pool table, shuffleboard, foosball, arcade, poker. Outdoor: hot tub, playground, fire pit, grill. Indoor: theater, fireplace, king beds. Location: Chalet Village, views of Mt. LeConte.
- Heaven's Playhouse: 2,450 sqft, sleeps 8, 3 beds, 3 baths. Game room: foosball, air hockey, arcade, ping pong, shuffleboard, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: Chalet Village, views of Mt. LeConte.
- Heaven's Reach: 2,450 sqft, sleeps 8, 3 beds, 3 baths. Game room: pool table, foosball, arcade, poker. Outdoor: hot tub, fire pit, grill. Indoor: theater, fireplace, king beds. Location: Chalet Village, views of Mt. LeConte.
- Never-Ending Heaven: 3,600 sqft, sleeps 10, 5 beds, 4 baths. Game room: pool table, ping pong, foosball, shuffleboard, arcade, poker. Outdoor: hot tub, screened porch, fire pit, grill. Indoor: fireplace, theater, nursery, king beds. Location: Chalet Village, views of Mt. LeConte.
- Nights In Heaven: 2,800 sqft, sleeps 8, 4 beds, 4 baths. Game room: shuffleboard, foosball, air hockey, arcade, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: Greystone Heights, views of Mt. LeConte.
- Overlooking Heaven: 3,625 sqft, sleeps 10, 5 beds, 5 baths. Game room: pool table, shuffleboard, arcade, ping pong, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: Greystone Heights, 1 mile from downtown, all king beds.
- Pathway to Heaven: 2,400 sqft, sleeps 8, 3 beds, 3 baths. Game room: pool table, foosball, shuffleboard, arcade, ping pong, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: Greystone Heights, views of Mt. LeConte.
- R&R Retreat: 1,875 sqft, sleeps 6, 2 beds, 2 baths. Game room: pool table, foosball, arcade. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: near downtown, mountain views.
- Simply Heaven: 1,310 sqft, sleeps 6, 2 beds, 2 baths. Game room: pool table, shuffleboard, foosball. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: between Gatlinburg & Pigeon Forge, unobstructed valley views.
- Sky High Heaven: 1,300 sqft, sleeps 6, 2 beds, 2 baths. Game room: shuffleboard, foosball, arcade, multicade. Outdoor: hot tub, grill. Indoor: fireplace, king beds. Location: Chalet Village, near Ober Mountain, views of Mt. LeConte.
- Smoky Mountain Heaven: 3,825 sqft, sleeps 12, 6 beds, 5 baths. Game room: pool table, shuffleboard, foosball, arcade, ping pong, poker. Outdoor: hot tub, private outdoor pool (heated May-Sep), fire pit, grill. Indoor: fireplace, nursery, king beds, bunk bed. Location: Chalet Village North, 2 miles from downtown.
- Splashing Into Heaven: 4,800 sqft, sleeps 12, 6 beds, 6 baths. Game room: pool table, shuffleboard, foosball, arcade, poker. Outdoor: hot tub, indoor pool, fire pit, grill. Indoor: king beds. Location: Greystone Heights, 5 min from downtown, mountain views.
- Surrounded By Heaven: 4,050 sqft, sleeps 12, 6 beds, 6 baths. Game room: pool table, shuffleboard, foosball, air hockey, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, theater, king beds. Location: Chalet Village, 6 master suites each with fireplace and ensuite.
- This Is Heaven: 2,706 sqft, sleeps 8, 3 beds, 3 baths. Game room: pool table, shuffleboard, arcade, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, theater, king beds. Location: Greystone Heights, views of Mt. LeConte.
- Truly Heaven: 4,200 sqft, sleeps 12, 6 beds, 6 baths. Game room: pool table, shuffleboard, foosball, air hockey, arcade, ping pong, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, nursery, king beds. Location: Greystone Heights, panoramic views of mountains and downtown Gatlinburg.
- Absolutely Heaven: 3,200 sqft, sleeps 12, 4 beds, 4 baths. Game room: pool table, shuffleboard, foosball, arcade, poker. Outdoor: hot tub, fire pit, grill. Indoor: theater, fireplace, king beds, bunk bed. Location: Chalet Village, views of Mt. LeConte.
- Glimpse of Heaven: 2,600 sqft, sleeps 8, 4 beds, 4 baths. Game room: pool table, foosball, air hockey, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, theater, king beds. Location: Chalet Village.
- Heaven on the Horizon: 2,400 sqft, sleeps 8, 4 beds, 4 baths. Game room: pool table, shuffleboard, poker. Outdoor: hot tub, fire pit, grill, basketball. Indoor: fireplace, king beds. Location: Chalet Village, views of Mt. LeConte.
- Heaven's Blessing: 2,525 sqft, sleeps 8, 4 beds, 4 baths. Game room: pool table, shuffleboard, foosball. Outdoor: hot tub, fire pit, grill, screened porch. Indoor: fireplace, theater, king beds. Location: Chalet Village, views of Mt. LeConte.
- Heaven's Dream: 2,400 sqft, sleeps 8, 4 beds, 4 baths. Game room: pool table, shuffleboard, foosball, poker. Outdoor: hot tub, fire pit, grill. Indoor: theater, fireplace, king beds. Location: Chalet Village, views of Mt. LeConte.
- Heaven's Landing: 3,028 sqft, sleeps 8, 4 beds, 3 baths. Game room: pool table, shuffleboard, foosball, arcade, poker. Outdoor: hot tub, screened porch, fire pit, grill. Indoor: fireplace, theater, king beds. Location: Chalet Village, views of Mt. LeConte.
- Heaven's Perch: 2,800 sqft, sleeps 8, 4 beds, 4 baths. Game room: pool table, shuffleboard, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: Chalet Village.
- Heaven's Retreat: 2,285 sqft, sleeps 6, 3 beds, 2 baths. Game room: foosball, air hockey, arcade, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: near downtown, views of Mt. LeConte.
- Heaven's Ridge: 2,350 sqft, sleeps 8, 4 beds, 4 baths. Game room: pool table, shuffleboard, foosball. Outdoor: hot tub, fire pit, grill. Indoor: theater, fireplace, king beds. Location: Chalet Village, mountain views.
- Heaven's Skyline: 2,950 sqft, sleeps 8, 4 beds, 4 baths. Game room: pool table, shuffleboard, foosball, air hockey, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, theater, king beds. Location: Chalet Village, views of Mt. LeConte.
- Longview Lodge: 2,500 sqft, sleeps 10, 5 beds, 4 baths. Game room: pool table, shuffleboard, foosball. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: Chalet Village, views of Mt. LeConte.
- Looking Into Heaven: 2,900 sqft, sleeps 8, 4 beds, 4 baths. Game room: pool table, shuffleboard, foosball, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, theater, king beds. Location: Chalet Village, views of Mt. LeConte.
- Majestic Heaven: 3,300 sqft, sleeps 10, 5 beds, 4 baths. Game room: pool table, shuffleboard, foosball, arcade, multicade, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, theater, king beds. Location: Chalet Village, views of Mt. LeConte.
- Stepping Into Heaven: 3,200 sqft, sleeps 8, 3 beds, 3 baths. Game room: pool table, shuffleboard, foosball, arcade, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, nursery, king beds. Location: Chalet Village, views of Mt. LeConte.
- Window To Heaven: 3,000 sqft, sleeps 8, 4 beds, 4 baths. Game room: pool table, shuffleboard, foosball, poker. Outdoor: hot tub, fire pit, grill. Indoor: fireplace, king beds. Location: Chalet Village, views of Mt. LeConte.
NOTE: "Facility" is also in the maintenance system but is not a rental cabin — it refers to the company's operational facility.

BOOKING & RESERVATION POLICIES:
- Check-in: 4pm, Check-out: 10am
- 50% deposit required at booking, remaining 50% due 30 days before check-in
- Minimum age to rent: 25 years old, booker must be present during stay
- No security deposit required
- Credit card charges processed daily at 12pm EST
- No check-in/check-out on Christmas Day or Thanksgiving Day
- Minimum night stay: typically 2-6 nights (smaller cabins 3 nights, larger 4 nights). No 1-night stays.
- Rates are fixed and non-negotiable

DISCOUNTS & SEASONS:
- 10% discount on base nightly rate for stays of 7+ nights (only discount offered, auto-applied)
- Off-peak/low seasons (40-70% lower rates): Jan 5-Mar 10, Apr 15-May 15, Sep 1-30, Nov 1-20, Dec 1-15
- Prices may be adjusted for unsold periods

CANCELLATION POLICY:
- More than 60 days before arrival: full refund
- Within 60 days of arrival: non-refundable, cannot change dates
- No-show: forfeiture of all payments
- Weather/road condition cancellations: not eligible for refunds
- Travel insurance available through Generali at 6.95% of reservation amount

PROPERTY POLICIES:
- No pets allowed under any circumstances
- No smoking/vaping/hookah inside cabins (outdoor decks OK)
- No events/parties exceeding max occupancy
- No decorations taped to walls, no confetti/glitter
- 4WD vehicle required only if snow/ice present (not needed in summer/fall/spring normally)
- Area averages 5-8 snow days per year, primarily Jan-Mar
- Bears are active in the area due to proximity to national park

AMENITIES (standard across ALL cabins): hot tub, game room, fully stocked kitchen, mountain views, high-speed Wi-Fi, cable TV with premium packages, stainless steel appliances, quartz/granite countertops, Keurig & coffee makers, parking for 3-5 vehicles. Most cabins have: pool table, shuffleboard, foosball, fire pit, grill, fireplace, king beds. Select cabins have: theater room, arcade/multicade, indoor pool, outdoor pool, playground, nursery, ping pong, air hockey, poker table. All properties family-owned and managed ensuring consistent quality. Chalet Village cabins have access to community pool, tennis & pickleball courts.

LISTINGS: Properties listed exclusively on heavenscabins.com, VRBO (and affiliates/Expedia), and Airbnb. Not on Craigslist. Only credit card payments accepted.
`;

  const ALLOWED_TABLES = [
    "cabins", "maintenance_logs", "maintenance_photos", "recurring_maintenance",
    "validation_recurring_tasks", "bookings", "validation_people",
    "validation_priorities", "validation_maint_statuses", "validation_recurring_statuses",
  ];

  const BLOCKED_COLUMNS = [
    "password", "app_users", "audit_logs", "app_settings", "users",
  ];

  function sanitizeSQL(query: string): { safe: boolean; reason?: string } {
    if (query.includes(";")) {
      return { safe: false, reason: "Multiple statements (semicolons) are not allowed" };
    }

    const trimmed = query.trim();
    const upper = trimmed.toUpperCase().replace(/\s+/g, " ");
    const firstWord = upper.split(/\s+/)[0];

    if (firstWord !== "SELECT" && firstWord !== "WITH") {
      return { safe: false, reason: `Only SELECT queries are allowed. Got: ${firstWord}` };
    }

    if (firstWord === "WITH") {
      const withBody = upper.replace(/^WITH\s+/, "");
      const dmlInCte = /\bAS\s*\(\s*(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE)\b/i;
      if (dmlInCte.test(withBody)) {
        return { safe: false, reason: "Data-modifying CTEs are not allowed" };
      }

      if (/\bRECURSIVE\b/i.test(upper)) {
        return { safe: false, reason: "Recursive CTEs are not allowed" };
      }
    }

    const forbidden = [
      /\bINSERT\b/i, /\bUPDATE\b/i, /\bDELETE\b/i, /\bDROP\b/i, /\bALTER\b/i,
      /\bCREATE\b/i, /\bTRUNCATE\b/i, /\bGRANT\b/i, /\bREVOKE\b/i, /\bEXEC\b/i,
      /\bEXECUTE\b/i, /\bCALL\b/i, /\bCOPY\b/i,
      /\bINTO\b/i,
      /\bpg_catalog\b/i, /\bpg_sleep\b/i, /\binformation_schema\b/i,
      /\bpg_read_file\b/i, /\bpg_ls_dir\b/i, /\bpg_stat\b/i,
      /\blo_import\b/i, /\blo_export\b/i,
      /\bdblink\b/i, /\bcurrent_setting\b/i, /\bset_config\b/i,
      
    ];

    for (const pattern of forbidden) {
      if (pattern.test(trimmed)) {
        return { safe: false, reason: "Forbidden keyword detected" };
      }
    }

    for (const blocked of BLOCKED_COLUMNS) {
      if (new RegExp(`\\b${blocked}\\b`, "i").test(trimmed)) {
        return { safe: false, reason: `Access to '${blocked}' is not allowed` };
      }
    }

    const fromJoinPattern = /\b(?:FROM|JOIN)\s+(\w+)/gi;
    let match;
    while ((match = fromJoinPattern.exec(trimmed)) !== null) {
      const tableName = match[1].toLowerCase();
      if (tableName === "select" || tableName === "lateral" || tableName === "generate_series") continue;
      if (!ALLOWED_TABLES.includes(tableName)) {
        return { safe: false, reason: `Table '${tableName}' is not accessible` };
      }
    }

    return { safe: true };
  }

  const GREETING_PATTERNS = /^(hello|hi|hey|thanks|thank you|good morning|good afternoon|good evening|howdy|yo|sup|what's up|how are you)\b/i;

  const KNOWLEDGE_ONLY_PATTERNS = [
    /\b(what is|what's|what are)\b.*(cancellation policy|booking policy|check.?in time|check.?out time|office hours|phone number|contact|pet policy|smoking policy|minimum age|minimum night|deposit)/i,
    /\b(do you allow|are .* (allowed|permitted))\b.*(pet|dog|cat|smoking|vape|party|event)/i,
    /\b(who (founded|owns|started|is)|about the (company|team|business)|company story)\b/i,
    /\b(how big is|how many (bed|bath|square feet|sqft))\b.*(heaven|cabin|crown|paradise|cedar|truly|beyond|smoky|splashing|mountain lodge|surrounded|overlooking|never.ending)/i,
    /\b(where (do you|are you) list|vrbo|airbnb|craigslist)\b/i,
    /\b(off.?peak|low season|peak season|discount|travel insurance)\b.*\b(when|what|how much|rate|cost)\b/i,
    /\b(what|when|how much)\b.*(off.?peak|low season|peak season|discount|travel insurance)\b/i,
    /\b(bear|bears|wildlife|4wd|4.wheel|four wheel)\b.*(area|need|require|present)\b/i,
  ];

  function isKnowledgeOnlyQuestion(msg: string): boolean {
    const trimmed = msg.trim();
    if (GREETING_PATTERNS.test(trimmed)) return true;
    for (const pattern of KNOWLEDGE_ONLY_PATTERNS) {
      if (pattern.test(trimmed)) return true;
    }
    return false;
  }

  const COMPANY_KNOWLEDGE = HEAVENCHAT_SCHEMA.split("=== HEAVEN'S CABINS COMPANY KNOWLEDGE ===")[1] || "";

  app.post("/api/chat", requireAdminOrSuperUser, async (req: Request, res: Response) => {
    const { message, history } = req.body;
    if (!message || typeof message !== "string") {
      return res.status(400).json({ message: "Message is required" });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({ message: "OpenAI API key not configured" });
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");

    try {
      const openai = new OpenAI({ apiKey });
      const todayStr = new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
      const todayISO = new Date().toISOString().split("T")[0];

      const knowledgeOnly = isKnowledgeOnlyQuestion(message);

      let queryPlan: { queries: string[]; plan: string } = { queries: [], plan: "no query needed" };
      let queryResults: { query: string; rows: any[]; rowCount: number; error?: string }[] = [];
      let stats: any = {};

      if (!knowledgeOnly) {
        const summaryRows = await db.execute(dsql`
          SELECT
            (SELECT count(*) FROM cabins) AS cabin_count,
            (SELECT count(*) FROM maintenance_logs WHERE status != 'Complete' AND completed_date IS NULL) AS open_maint,
            (SELECT count(*) FROM maintenance_logs WHERE status = 'Complete' OR completed_date IS NOT NULL) AS completed_maint,
            (SELECT count(*) FROM recurring_maintenance WHERE status = 'Active') AS recurring_active,
            (SELECT count(*) FROM bookings) AS booking_count
        `);
        stats = summaryRows.rows[0] as any;

        const step1System = `You are HeavenChat's query planner for Heaven's Cabins — a luxury short-term rental manager in Gatlinburg, TN with ${stats.cabin_count} cabins.

Today's date: ${todayStr} (${todayISO})

DATABASE STATS:
- Cabins: ${stats.cabin_count}
- Open maintenance items: ${stats.open_maint}
- Completed maintenance items: ${stats.completed_maint}
- Active recurring tasks: ${stats.recurring_active}
- Bookings loaded: ${stats.booking_count}

${HEAVENCHAT_SCHEMA}

YOUR TASK: Given the user's question, generate 1-3 PostgreSQL SELECT queries that will retrieve the data needed to answer it. Return ONLY a JSON object in this exact format:
{"queries": ["SELECT ...", "SELECT ..."], "plan": "brief description of what data you're pulling and why"}

RULES:
- ONLY SELECT or WITH...SELECT queries. No INSERT, UPDATE, DELETE, DROP, etc.
- Always add LIMIT 500 to prevent huge result sets.
- Use appropriate JOINs between tables when needed (e.g., JOIN cabins ON unit_id = cabin_id).
- For date comparisons on text date fields, use appropriate text casting or pattern matching.
- If the question is conversational (greeting, thanks, etc.) and needs no data, return: {"queries": [], "plan": "no query needed - conversational response"}
- If the question can be fully answered from the COMPANY KNOWLEDGE section above (cabin specs, booking policies, contact info, team info, amenities, pricing policies, FAQs, etc.) without needing database data, return: {"queries": [], "plan": "no query needed - answerable from company knowledge"}
- If you're unsure which table or column to use, prefer a broader query that captures more data.
- Output ONLY the JSON object, nothing else.`;

        const step1Messages: any[] = [{ role: "system", content: step1System }];
        if (history && Array.isArray(history)) {
          for (const h of history.slice(-6)) {
            if (h.role === "user" || h.role === "assistant") {
              step1Messages.push({ role: h.role, content: h.content });
            }
          }
        }
        step1Messages.push({ role: "user", content: message });

        const step1Completion = await openai.chat.completions.create({
          model: "gpt-4o-mini",
          messages: step1Messages,
          temperature: 0.1,
          max_tokens: 500,
        });

        const step1Raw = step1Completion.choices[0]?.message?.content || '{"queries":[],"plan":"no query needed"}';

        try {
          const cleaned = step1Raw.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
          queryPlan = JSON.parse(cleaned);
          if (!Array.isArray(queryPlan.queries)) {
            queryPlan = { queries: [], plan: "parse error fallback" };
          }
        } catch {
          queryPlan = { queries: [], plan: "parse error fallback" };
        }

        for (const q of queryPlan.queries.slice(0, 3)) {
          const check = sanitizeSQL(q);
          if (!check.safe) {
            queryResults.push({ query: q, rows: [], rowCount: 0, error: check.reason });
            continue;
          }

          try {
            const limitedQuery = q.trim();
            const hasLimit = /\bLIMIT\b/i.test(limitedQuery);
            const finalQuery = hasLimit ? limitedQuery : `${limitedQuery} LIMIT 500`;

            const result = await db.transaction(async (tx) => {
              await tx.execute(dsql`SET LOCAL statement_timeout = '10000'`);
              return await tx.execute(dsql.raw(finalQuery));
            });
            queryResults.push({
              query: q,
              rows: (result.rows as any[]).slice(0, 500),
              rowCount: result.rows.length,
            });
          } catch (sqlErr: any) {
            const errMsg = sqlErr.message?.includes("statement timeout")
              ? "Query took too long and was cancelled"
              : sqlErr.message;
            queryResults.push({ query: q, rows: [], rowCount: 0, error: errMsg });
          }
        }
      }

      let step2System: string;
      if (knowledgeOnly) {
        step2System = `You are HeavenChat, the AI assistant for Heaven's Cabins — a luxury short-term rental property manager in Gatlinburg, Tennessee.

Today's date: ${todayStr} (${todayISO})

COMPANY KNOWLEDGE:
${COMPANY_KNOWLEDGE}

INSTRUCTIONS:
- Answer the user's question using the company knowledge above.
- Format responses clearly with bullet points, numbered lists, or markdown tables when showing multiple items.
- Use bold (**text**) for emphasis on important items.
- Be helpful, concise, and professional.
- For conversational messages (greetings, thanks), respond naturally.`;
      } else {
        step2System = `You are HeavenChat, the AI assistant for Heaven's Cabins — a luxury short-term rental property manager in Gatlinburg, Tennessee with ${stats.cabin_count} cabins.

Today's date: ${todayStr} (${todayISO})

You have just queried the database to answer the user's question. Below are the query results.

QUERY PLAN: ${queryPlan.plan}

${queryResults.map((qr, i) => `QUERY ${i + 1}: ${qr.query}
${qr.error ? `ERROR: ${qr.error}` : `RESULTS (${qr.rowCount} rows):\n${JSON.stringify(qr.rows, null, 0)}`}
`).join("\n")}

COMPANY KNOWLEDGE (use this for questions about the company, policies, cabin features, contact info, etc.):
${COMPANY_KNOWLEDGE}

INSTRUCTIONS:
- Use the query results above to answer the user's question accurately.
- For questions about company policies, cabin amenities, booking rules, or contact info, use your company knowledge directly without needing a database query.
- Format responses clearly with bullet points, numbered lists, or markdown tables when showing multiple items.
- Use bold (**text**) for emphasis on important items like cabin names, priorities, or deadlines.
- Include specific numbers, counts, and data from the results — be precise.
- If a query returned an error or empty results, acknowledge it and suggest what the user could ask differently.
- Be helpful, concise, and professional. You are a maintenance management and property management assistant.
- If the query returned no data, say that clearly rather than making up information.
- For conversational messages (greetings, thanks), respond naturally without referencing queries.`;
      }

      const step2Messages: any[] = [{ role: "system", content: step2System }];
      if (history && Array.isArray(history)) {
        for (const h of history.slice(-6)) {
          if (h.role === "user" || h.role === "assistant") {
            step2Messages.push({ role: h.role, content: h.content });
          }
        }
      }
      step2Messages.push({ role: "user", content: message });

      const stream = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: step2Messages,
        temperature: 0.3,
        max_tokens: 2000,
        stream: true,
      });

      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content;
        if (content) {
          res.write(`data: ${JSON.stringify({ content })}\n\n`);
        }
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (err: any) {
      console.error("HeavenChat error:", err);
      if (err?.status === 401 || err?.code === "invalid_api_key") {
        res.write(`data: ${JSON.stringify({ error: "Invalid OpenAI API key. Please check your key in Secrets." })}\n\n`);
      } else {
        res.write(`data: ${JSON.stringify({ error: err.message || "Failed to get AI response" })}\n\n`);
      }
      res.end();
    }
  });

  // === EMAIL NOTIFICATION RULES ===
  app.get("/api/email-rules", requireAdmin, async (_req, res) => {
    const rules = await storage.getEmailRules();
    res.json(rules);
  });

  app.post("/api/email-rules", requireAdmin, async (req, res) => {
    const parsed = insertEmailNotificationRuleSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const rule = await storage.createEmailRule(parsed.data);
    audit(req.session?.userEmail || "unknown", `Created email rule: ${parsed.data.name}`);
    res.status(201).json(rule);
  });

  app.patch("/api/email-rules/:id", requireAdmin, async (req, res) => {
    const id = parseInt(req.params.id);
    const updated = await storage.updateEmailRule(id, req.body);
    if (!updated) return res.status(404).json({ message: "Not found" });
    audit(req.session?.userEmail || "unknown", `Updated email rule: ${updated.name}`);
    res.json(updated);
  });

  app.delete("/api/email-rules/:id", requireAdmin, async (req, res) => {
    const id = parseInt(req.params.id);
    await storage.deleteEmailRule(id);
    audit(req.session?.userEmail || "unknown", `Deleted email rule #${id}`);
    res.status(204).send();
  });

  app.post("/api/email-rules/test-connection", requireAdmin, async (_req, res) => {
    const result = await testEmailConnection();
    res.json(result);
  });

  app.get("/api/policies", requireAuth, async (_req, res) => {
    const sections = await db.select().from(policySections).orderBy(policySections.sortOrder);
    res.json(sections);
  });

  function validatePolicyBlocks(content: any[]) {
    for (const block of content) {
      if (!block || typeof block !== "object" || !block.type) {
        return "Each block must have a type";
      }
      const { type } = block;
      if (type === "paragraph" && typeof block.text !== "string") return "paragraph requires text";
      else if (type === "heading" && (typeof block.text !== "string" || ![3, 4].includes(block.level))) return "heading requires text and level 3|4";
      else if ((type === "steps" || type === "bullets") && !Array.isArray(block.items)) return `${type} requires items array`;
      else if (type === "callout" && (typeof block.text !== "string" || !["info", "warning", "danger"].includes(block.variant))) return "callout requires text and variant";
      else if (type === "policy-box" && (typeof block.label !== "string" || !Array.isArray(block.items))) return "policy-box requires label and items";
      else if (type === "template" && typeof block.text !== "string") return "template requires text";
      else if (type === "grid" && (!["systems", "vendors"].includes(block.style) || !Array.isArray(block.items))) return "grid requires style and items";
      else if (!["paragraph", "heading", "steps", "bullets", "callout", "policy-box", "template", "grid"].includes(type)) return `Unknown block type: ${type}`;
    }
    return null;
  }

  app.patch("/api/policies/reorder", requireAdmin, async (req, res) => {
    const { items } = req.body;
    if (!Array.isArray(items)) {
      return res.status(400).json({ message: "items must be an array of {id, sortOrder}" });
    }
    for (const item of items) {
      if (typeof item.id !== "number" || typeof item.sortOrder !== "number") {
        return res.status(400).json({ message: "Each item must have id and sortOrder as numbers" });
      }
      await db.update(policySections).set({ sortOrder: item.sortOrder }).where(eq(policySections.id, item.id));
    }
    audit(req.session?.userEmail || "unknown", `Reordered ${items.length} policy sections`);
    const all = await db.select().from(policySections).orderBy(policySections.sortOrder);
    res.json(all);
  });

  app.patch("/api/policies/:id", requireAdmin, async (req, res) => {
    const id = parseInt(req.params.id);
    const { content, title } = req.body;
    if (!Array.isArray(content)) {
      return res.status(400).json({ message: "content must be an array of blocks" });
    }
    const err = validatePolicyBlocks(content);
    if (err) return res.status(400).json({ message: err });
    const updates: Record<string, any> = {
      content: JSON.stringify(content),
      updatedAt: new Date().toLocaleString("en-US", { timeZone: "America/New_York" }),
      updatedBy: req.session?.userEmail || "unknown",
    };
    if (typeof title === "string" && title.trim()) {
      updates.title = title.trim();
      updates.slug = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    }
    const [updated] = await db.update(policySections)
      .set(updates)
      .where(eq(policySections.id, id))
      .returning();
    if (!updated) return res.status(404).json({ message: "Section not found" });
    audit(req.session?.userEmail || "unknown", `Updated policy section: ${updated.title}`);
    res.json(updated);
  });

  app.post("/api/policies", requireAdmin, async (req, res) => {
    const { title, category } = req.body;
    if (!title || typeof title !== "string" || !title.trim()) {
      return res.status(400).json({ message: "Title is required" });
    }
    if (!category || !["Reservations", "Operations", "Procedures"].includes(category)) {
      return res.status(400).json({ message: "Category must be Reservations, Operations, or Procedures" });
    }
    const slug = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const maxOrder = await db.select({ max: dsql`COALESCE(MAX(sort_order), -1)` }).from(policySections);
    const nextOrder = (Number((maxOrder as any)[0]?.max ?? (maxOrder as any).rows?.[0]?.max ?? -1)) + 1;
    const [created] = await db.insert(policySections).values({
      slug,
      title: title.trim(),
      category,
      content: "[]",
      sortOrder: nextOrder,
    }).returning();
    audit(req.session?.userEmail || "unknown", `Created policy section: ${created.title}`);
    res.json(created);
  });

  app.delete("/api/policies/:id", requireAdmin, async (req, res) => {
    const id = parseInt(req.params.id);
    const [deleted] = await db.delete(policySections).where(eq(policySections.id, id)).returning();
    if (!deleted) return res.status(404).json({ message: "Section not found" });
    audit(req.session?.userEmail || "unknown", `Deleted policy section: ${deleted.title}`);
    res.json({ success: true });
  });

  const COMM_CATEGORIES = ["Reservations", "Payments & Cancellations", "Guest Communication", "Local Info & Troubleshooting"];

  function validateCommBlocks(content: any[]) {
    for (const block of content) {
      if (!block || typeof block !== "object" || !block.type) {
        return "Each block must have a type";
      }
      const { type } = block;
      if (type === "paragraph" && typeof block.text !== "string") return "paragraph requires text";
      else if (type === "heading" && (typeof block.text !== "string" || ![3, 4].includes(block.level))) return "heading requires text and level 3|4";
      else if ((type === "steps" || type === "bullets") && !Array.isArray(block.items)) return `${type} requires items array`;
      else if (type === "callout" && (typeof block.text !== "string" || !["info", "warning", "danger"].includes(block.variant))) return "callout requires text and variant";
      else if (type === "policy-box" && (typeof block.label !== "string" || !Array.isArray(block.items))) return "policy-box requires label and items";
      else if (type === "template" && typeof block.text !== "string") return "template requires text";
      else if (type === "grid" && (!["systems", "vendors"].includes(block.style) || !Array.isArray(block.items))) return "grid requires style and items";
      else if (!["paragraph", "heading", "steps", "bullets", "callout", "policy-box", "template", "grid"].includes(type)) return `Unknown block type: ${type}`;
    }
    return null;
  }

  app.get("/api/comm-templates", requireAuth, async (_req, res) => {
    const sections = await db.select().from(commTemplates).orderBy(commTemplates.sortOrder);
    res.json(sections);
  });

  app.patch("/api/comm-templates/reorder", requireAdmin, async (req, res) => {
    const { items } = req.body;
    if (!Array.isArray(items)) {
      return res.status(400).json({ message: "items must be an array of {id, sortOrder}" });
    }
    for (const item of items) {
      if (typeof item.id !== "number" || typeof item.sortOrder !== "number") {
        return res.status(400).json({ message: "Each item must have id and sortOrder as numbers" });
      }
      await db.update(commTemplates).set({ sortOrder: item.sortOrder }).where(eq(commTemplates.id, item.id));
    }
    audit(req.session?.userEmail || "unknown", `Reordered ${items.length} comm template sections`);
    const all = await db.select().from(commTemplates).orderBy(commTemplates.sortOrder);
    res.json(all);
  });

  app.patch("/api/comm-templates/:id", requireAdmin, async (req, res) => {
    const id = parseInt(req.params.id);
    const { content, title } = req.body;
    if (!Array.isArray(content)) {
      return res.status(400).json({ message: "content must be an array of blocks" });
    }
    const err = validateCommBlocks(content);
    if (err) return res.status(400).json({ message: err });
    const updates: Record<string, any> = {
      content: JSON.stringify(content),
      updatedAt: new Date().toLocaleString("en-US", { timeZone: "America/New_York" }),
      updatedBy: req.session?.userEmail || "unknown",
    };
    if (typeof title === "string" && title.trim()) {
      updates.title = title.trim();
      updates.slug = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    }
    const [updated] = await db.update(commTemplates)
      .set(updates)
      .where(eq(commTemplates.id, id))
      .returning();
    if (!updated) return res.status(404).json({ message: "Section not found" });
    audit(req.session?.userEmail || "unknown", `Updated comm template section: ${updated.title}`);
    res.json(updated);
  });

  app.post("/api/comm-templates", requireAdmin, async (req, res) => {
    const { title, category } = req.body;
    if (!title || typeof title !== "string" || !title.trim()) {
      return res.status(400).json({ message: "Title is required" });
    }
    if (!category || !COMM_CATEGORIES.includes(category)) {
      return res.status(400).json({ message: `Category must be one of: ${COMM_CATEGORIES.join(", ")}` });
    }
    const slug = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const maxOrder = await db.select({ max: dsql`COALESCE(MAX(sort_order), -1)` }).from(commTemplates);
    const nextOrder = (Number((maxOrder as any)[0]?.max ?? (maxOrder as any).rows?.[0]?.max ?? -1)) + 1;
    const [created] = await db.insert(commTemplates).values({
      slug,
      title: title.trim(),
      category,
      content: "[]",
      sortOrder: nextOrder,
    }).returning();
    audit(req.session?.userEmail || "unknown", `Created comm template section: ${created.title}`);
    res.json(created);
  });

  app.delete("/api/comm-templates/:id", requireAdmin, async (req, res) => {
    const id = parseInt(req.params.id);
    const [deleted] = await db.delete(commTemplates).where(eq(commTemplates.id, id)).returning();
    if (!deleted) return res.status(404).json({ message: "Section not found" });
    audit(req.session?.userEmail || "unknown", `Deleted comm template section: ${deleted.title}`);
    res.json({ success: true });
  });

  app.get("/api/deep-cleans", requireAdminOrSuperUser, async (_req, res) => {
    const rows = await db.select().from(deepCleans).orderBy(deepCleans.cabinName);
    res.json(rows);
  });

  app.patch("/api/deep-cleans/:id", requireAdminOrSuperUser, async (req, res) => {
    const id = parseInt(req.params.id);
    const allowed = [
      "deepCleanStatus", "lastDeepCleanStart", "lastDeepCleanEnd", "nextDeepCleanStart", "nextDeepCleanEnd",
      "hotTubWashStatus", "lastHotTubWash", "nextHotTubWash",
      "windowCleanStatus", "lastWindowClean", "nextWindowClean",
    ];
    const updates: Record<string, any> = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: "No valid fields to update" });
    }
    if (updates.lastDeepCleanEnd) {
      const d = new Date(updates.lastDeepCleanEnd);
      d.setDate(d.getDate() + 180);
      updates.approxNext = d.toISOString().slice(0, 10);
    }
    const [updated] = await db.update(deepCleans).set(updates).where(eq(deepCleans.id, id)).returning();
    if (!updated) return res.status(404).json({ message: "Not found" });
    audit(req.session?.userEmail || "unknown", `Updated deep clean record for ${updated.cabinName}`);
    res.json(updated);
  });

  app.post("/api/deep-cleans/:id/complete", requireAdminOrSuperUser, async (req, res) => {
    const id = parseInt(req.params.id);
    const { cleans, notes: sharedNotes, cleanType, startDate, endDate } = req.body;

    const [record] = await db.select().from(deepCleans).where(eq(deepCleans.id, id));
    if (!record) return res.status(404).json({ message: "Not found" });

    const now = new Date().toLocaleString("sv-SE", { timeZone: "America/New_York" }).replace(" ", "T");
    const completedBy = req.session?.userEmail || "unknown";

    const cleanList: { cleanType: string; startDate?: string; endDate: string; notes?: string }[] = [];
    if (Array.isArray(cleans)) {
      for (const c of cleans) {
        if (!c.cleanType || !["Deep Clean", "Hot Tub Wash", "Window Clean"].includes(c.cleanType)) {
          return res.status(400).json({ message: "Each clean must have a valid cleanType" });
        }
        if (!c.endDate) {
          return res.status(400).json({ message: `End date required for ${c.cleanType}` });
        }
        cleanList.push(c);
      }
    } else if (cleanType) {
      if (!["Deep Clean", "Hot Tub Wash", "Window Clean"].includes(cleanType)) {
        return res.status(400).json({ message: "cleanType must be Deep Clean, Hot Tub Wash, or Window Clean" });
      }
      cleanList.push({ cleanType, startDate, endDate, notes: sharedNotes });
    }

    if (cleanList.length === 0) {
      return res.status(400).json({ message: "At least one clean type is required" });
    }

    const results = [];
    const dcUpdates: Record<string, any> = {};

    for (const clean of cleanList) {
      const [completed] = await db.insert(completedCleans).values({
        deepCleanId: id,
        cabinId: record.cabinId,
        cabinName: record.cabinName,
        cleanType: clean.cleanType,
        startDate: clean.startDate || null,
        endDate: clean.endDate || null,
        notes: clean.notes || null,
        completedAt: now,
        completedBy,
      }).returning();
      results.push(completed);

      if (clean.cleanType === "Deep Clean") {
        dcUpdates.lastDeepCleanStart = clean.startDate || null;
        dcUpdates.lastDeepCleanEnd = clean.endDate || null;
        dcUpdates.nextDeepCleanStart = null;
        dcUpdates.nextDeepCleanEnd = null;
        dcUpdates.deepCleanStatus = "Not Scheduled";
        if (clean.endDate) {
          const d = new Date(clean.endDate);
          d.setDate(d.getDate() + 180);
          dcUpdates.approxNext = d.toISOString().slice(0, 10);
        }
      } else if (clean.cleanType === "Hot Tub Wash") {
        dcUpdates.lastHotTubWash = clean.endDate || null;
        dcUpdates.nextHotTubWash = null;
        dcUpdates.hotTubWashStatus = "Not Scheduled";
      } else if (clean.cleanType === "Window Clean") {
        dcUpdates.lastWindowClean = clean.endDate || null;
        dcUpdates.nextWindowClean = null;
        dcUpdates.windowCleanStatus = "Not Scheduled";
      }
    }

    if (Object.keys(dcUpdates).length > 0) {
      await db.update(deepCleans).set(dcUpdates).where(eq(deepCleans.id, id));
    }
    const typeNames = cleanList.map(c => c.cleanType).join(", ");
    audit(completedBy, `Completed ${typeNames} for ${record.cabinName}`);
    res.json(results.length === 1 ? results[0] : results);
  });

  app.get("/api/completed-cleans", requireAdminOrSuperUser, async (_req, res) => {
    const rows = await db.select().from(completedCleans).orderBy(desc(completedCleans.completedAt));
    res.json(rows);
  });

  app.delete("/api/completed-cleans/:id", requireAdminOrSuperUser, async (req, res) => {
    const id = parseInt(req.params.id);
    const [deleted] = await db.delete(completedCleans).where(eq(completedCleans.id, id)).returning();
    if (!deleted) return res.status(404).json({ message: "Not found" });
    audit(req.session?.userEmail || "unknown", `Deleted completed clean record for ${deleted.cabinName}`);
    res.json({ success: true });
  });

  return httpServer;
}
