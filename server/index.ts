import express, { type Request, Response, NextFunction } from "express";
import session from "express-session";
import { registerRoutes, runRecurringTaskCreation } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { seedDatabase } from "./seed";
import { processEmailTrigger, type TriggerData } from "./email-notifications";
import { storage } from "./storage";
import { db } from "./db";
import { policySections, deepCleans, cabins, commTemplates } from "@shared/schema";
import { createRequire } from "module";
const require2 = createRequire(import.meta.url);
const XLSX = require2("xlsx");
import path from "path";

const app = express();
const httpServer = createServer(app);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

app.use("/api", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.removeHeader("ETag");
  next();
});
app.set("etag", false);

app.use(
  session({
    secret: process.env.SESSION_SECRET || "heavens-cabins-dev-secret",
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      secure: false,
      httpOnly: true,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  })
);

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  await registerRoutes(httpServer, app);

  try {
    await seedDatabase();
  } catch (err) {
    console.error("Error seeding database:", err);
  }

  try {
    const { sql } = await import("drizzle-orm");
    await db.execute(sql`UPDATE maintenance_logs SET status = 'Need to Order' WHERE status = 'Order'`);
    await db.execute(sql`UPDATE validation_maint_statuses SET name = 'Need to Order' WHERE name = 'Order'`);
    await db.execute(sql`INSERT INTO validation_maint_statuses (name) SELECT 'Ordered' WHERE NOT EXISTS (SELECT 1 FROM validation_maint_statuses WHERE name = 'Ordered')`);
    await db.execute(sql`UPDATE email_notification_rules SET body_template = REPLACE(body_template, '{{taskList}}', '') WHERE body_template LIKE '%{{taskList}}%'`);
    await db.execute(sql`ALTER TABLE cabin_info ADD COLUMN IF NOT EXISTS sort_order INTEGER DEFAULT 0`);
    await db.execute(sql`
      WITH ranked AS (
        SELECT id, ROW_NUMBER() OVER (PARTITION BY category ORDER BY field) - 1 AS rn
        FROM cabin_info
        WHERE sort_order = 0 OR sort_order IS NULL
      )
      UPDATE cabin_info SET sort_order = ranked.rn
      FROM ranked WHERE cabin_info.id = ranked.id
    `);
    const policyRows = await db.execute(sql`SELECT id, content FROM policy_sections`);
    const rows = (policyRows as any).rows ?? policyRows;
    const hasHtmlRows = rows.some((r: any) => {
      const c = String(r.content ?? "");
      return c.startsWith("<") || c === "";
    });
    if (rows.length === 0 || hasHtmlRows) {
      await db.execute(sql`DELETE FROM policy_sections`);
      await seedPolicySections();
      log("Policy sections re-seeded with JSON blocks");
    }
    const ctCount = await db.execute(sql`SELECT COUNT(*) as cnt FROM comm_templates`);
    const ctNum = parseInt(String((ctCount as any).rows?.[0]?.cnt ?? (ctCount as any)[0]?.cnt ?? "0"));
    if (ctNum === 0) {
      const { seedCommTemplates } = await import("./comm-template-seed");
      await seedCommTemplates();
      log("Communication templates seeded");
    }
    const dcCount = await db.execute(sql`SELECT COUNT(*) as cnt FROM deep_cleans`);
    const dcNum = parseInt(String((dcCount as any).rows?.[0]?.cnt ?? (dcCount as any)[0]?.cnt ?? "0"));
    if (dcNum === 0) {
      await seedDeepCleans();
      log("Deep cleans seeded from Excel");
    }
    log("Startup migrations complete (Order→Need to Order, taskList removal, cabin_info sort_order, policy_sections, deep_cleans, comm_templates)");
  } catch (err) {
    console.error("Startup migration error:", err);
  }

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    console.error("Internal Server Error:", err);

    if (res.headersSent) {
      return next(err);
    }

    return res.status(status).json({ message });
  });

  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
      reusePort: true,
    },
    () => {
      log(`serving on port ${port}`);
      startRecurringTaskScheduler();
    },
  );
})();

async function seedPolicySections() {
  const { policySeedData } = await import("./policy-seed");
  for (const section of policySeedData) {
    await db.insert(policySections).values({
      ...section,
      content: JSON.stringify(section.content),
    });
  }
}

async function seedDeepCleans() {
  const wb = XLSX.readFile(path.join(process.cwd(), "attached_assets", "deep_cleans_1772937384186.xlsx"));
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws) as Record<string, any>[];

  const allCabins = await db.select().from(cabins);
  const cabinMap = new Map<string, typeof allCabins[0]>();
  for (const c of allCabins) {
    cabinMap.set(c.name.trim().toLowerCase(), c);
  }

  function excelDate(serial: any): string | null {
    if (serial == null || serial === "") return null;
    const n = Number(serial);
    if (isNaN(n)) return null;
    const d = new Date((n - 25569) * 86400000);
    return d.toISOString().slice(0, 10);
  }

  function addDays(dateStr: string | null, days: number): string | null {
    if (!dateStr) return null;
    const d = new Date(dateStr);
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }

  for (const row of rows) {
    const name = String(row["Cabin Name"] || "").trim();
    const cabin = cabinMap.get(name.toLowerCase());
    const cabinId = cabin?.unitId || "";
    const lastEnd = excelDate(row["Last Deep Clean End"]);

    await db.insert(deepCleans).values({
      cabinId,
      cabinName: name,
      address: String(row["Address"] || ""),
      bedrooms: Number(row["Beds"]) || 0,
      glassRailing: String(row["Glass Railing"] || "N"),
      minimumNights: Number(row["Minimum Nights"]) || 2,
      deepCleanStatus: String(row["Deep Clean Status"] || "Not Scheduled"),
      lastDeepCleanStart: excelDate(row["Last Deep Clean Start"]),
      lastDeepCleanEnd: lastEnd,
      approxNext: lastEnd ? addDays(lastEnd, 180) : excelDate(row["Approx Next"]),
      nextDeepCleanStart: excelDate(row["Next Deep Clean Start"]),
      nextDeepCleanEnd: excelDate(row["Next Deep Clean End"]),
      hotTubWashStatus: String(row["Hot Tub Wash Status"] || "Not Scheduled"),
      lastHotTubWash: excelDate(row["Last Hot Tub Wash"]),
      nextHotTubWash: excelDate(row["Next Hot Tub Wash"]),
      windowCleanStatus: String(row["Window Clean Status"] || "Not Scheduled"),
      lastWindowClean: excelDate(row["Last Window Clean"]),
      nextWindowClean: excelDate(row["Next Window Clean"]),
    });
  }
}

async function executeRecurringTaskRun() {
  try {
    const result = await runRecurringTaskCreation();
    const timestamp = new Date().toLocaleString("en-US", { timeZone: "America/New_York" });
    await storage.setSetting("recurring_auto_run_last", timestamp);
    log(`[SCHEDULER] Recurring task auto-check complete: ${result.createdCount} created, ${result.skippedAlreadyOpenCount} already open, ${result.skippedNotDueCount} not due`);

    if (result.createdCount > 0) {
      const triggerData: TriggerData = {
        cabinId: "",
        cabinName: "",
        task: "",
        notes: "",
        priority: "",
        status: "",
        assignedTo: "",
        type: "Recurring",
        comment: "",
        photoCount: 0,
        createdCount: result.createdCount,
      };
      await processEmailTrigger("recurring_tasks_auto_created", triggerData, "system (automated)");
    }
  } catch (err) {
    console.error("[SCHEDULER] Recurring task auto-check failed:", err);
  }
}

function startRecurringTaskScheduler() {
  setTimeout(() => {
    log("[SCHEDULER] Running initial recurring task check on startup...");
    executeRecurringTaskRun();
  }, 10000);

  function getMsUntilTargetET(targetHour: number): number {
    const now = new Date();
    const etString = now.toLocaleString("en-US", { timeZone: "America/New_York", hour12: false });
    const [datePart, timePart] = etString.split(", ");
    const [hours, minutes, seconds] = timePart.split(":").map(Number);

    const etNowMs = hours * 3600000 + minutes * 60000 + seconds * 1000;
    const targetMs = targetHour * 3600000;
    const msInDay = 24 * 3600000;
    let ms = targetMs - etNowMs;
    if (ms <= 0) ms += msInDay;
    return ms;
  }

  function scheduleNextRun() {
    const msUntilRun = getMsUntilTargetET(6);

    log(`[SCHEDULER] Next recurring task check scheduled in ${Math.round(msUntilRun / 60000)} minutes (6:00 AM ET)`);
    setTimeout(() => {
      log("[SCHEDULER] Running scheduled 6:00 AM ET recurring task check...");
      executeRecurringTaskRun();
      scheduleNextRun();
    }, msUntilRun);
  }

  scheduleNextRun();
}
