import { storage } from "./storage";
import { db } from "./db";
import { maintenanceLogs, recurringMaintenance, bookings, emailNotificationRules } from "@shared/schema";
import XLSX from "xlsx";
import path from "path";
import bcrypt from "bcryptjs";

const CABINS_DATA = [
  { unitId: "123", name: "Simply Heaven", address: "123 Chestnut Ln", type: "County", snowNotes: "In shade and drive up is steep. Often a problem" },
  { unitId: "303", name: "Heaven's Backyard", address: "303 Savage Garden Rd", type: "County", snowNotes: null },
  { unitId: "318", name: "Pathway to Heaven", address: "318 Greystone Heights Rd", type: "City", snowNotes: "Very steep driveway but faces sun" },
  { unitId: "326", name: "R&R Retreat", address: "326 Raccoon Ridge Rd", type: "County", snowNotes: "Very flat driveway. Never an issue" },
  { unitId: "413", name: "Above it All", address: "413 Smoky View Rd", type: "County", snowNotes: null },
  { unitId: "417", name: "Truly Heaven", address: "417 Smoky View Rd", type: "County", snowNotes: null },
  { unitId: "420", name: "Splashing into Heaven", address: "420 Greystone Heights Rd", type: "County", snowNotes: "No issues" },
  { unitId: "436", name: "This is Heaven", address: "436 Greystone Heights Rd", type: "County", snowNotes: null },
  { unitId: "438", name: "Overlooking Heaven", address: "438 Greystone Heights Rd", type: "County", snowNotes: null },
  { unitId: "458", name: "Heaven's Paradise", address: "458 Greystone Heights Rd", type: "County", snowNotes: "In shade. But typically not a problem" },
  { unitId: "509", name: "City Lights", address: "509 Smoky View Ct", type: "City", snowNotes: "In city but steep driveway. Would need to shovel snow" },
  { unitId: "521", name: "Nights in Heaven", address: "521 Smoky View Ct", type: "County", snowNotes: "Faces sun. Driveway clears up quickly." },
  { unitId: "527", name: "Heaven's Crown", address: "527 Smoky View Ct", type: "County", snowNotes: null },
  { unitId: "529", name: "Stepping into Heaven", address: "529 Greenbriar Ln", type: "County", snowNotes: null },
  { unitId: "541", name: "Smoky Mountain Heaven", address: "541 Greenbriar Ln", type: "County", snowNotes: "Faces sun. Driveway clears up quickly." },
  { unitId: "547", name: "Heaven's Escape", address: "547 Greenbriar Ln", type: "County", snowNotes: null },
  { unitId: "705", name: "Colts Cove", address: "705 Colt Lane", type: "County", snowNotes: null },
  { unitId: "715", name: "Heaven's Blessing", address: "715 Bear Walk Way", type: "County", snowNotes: null },
  { unitId: "729", name: "Window to Heaven", address: "729 Wiley Oakley Dr", type: "County", snowNotes: null },
  { unitId: "749", name: "Heaven's Reach", address: "749 Village Loop Rd", type: "County", snowNotes: null },
  { unitId: "775", name: "Heaven on Earth", address: "775 Chestnut Dr", type: "County", snowNotes: "In a lot of shade. Sometimes an issue. Private road that does not get plowed" },
  { unitId: "805", name: "Heaven's Mountain Lodge", address: "805 Oakley Way", type: "County", snowNotes: "Flat driveway BUT this is on the private road that does not get plowed" },
  { unitId: "809", name: "Absolutely Heaven", address: "809 Village PL", type: "County", snowNotes: null },
  { unitId: "815", name: "Majestic Heaven", address: "815 Oakley Way", type: "County", snowNotes: null },
  { unitId: "817", name: "Never-ending Heaven", address: "817 Leisure Ln", type: "County", snowNotes: null },
  { unitId: "819", name: "Surrounded by Heaven", address: "819 Sourwood Dr", type: "County", snowNotes: null },
  { unitId: "820", name: "Heaven's Landing", address: "820 Village PL", type: "County", snowNotes: null },
  { unitId: "837", name: "Heaven's Perch", address: "837 Piney Butt Loop", type: "County", snowNotes: null },
  { unitId: "839", name: "Heaven's Skyline", address: "839 N Skyline Dr", type: "County", snowNotes: "Faces sun. Driveway clears up quickly. But driveway is long and steep." },
  { unitId: "841", name: "Heaven's Lookout", address: "841 Piney Butt Loop", type: "County", snowNotes: null },
  { unitId: "854", name: "Heaven's Retreat", address: "854 Boyd Blvd", type: "County", snowNotes: null },
  { unitId: "880", name: "A Slice of Heaven", address: "880 Sourwood Dr", type: "County", snowNotes: null },
  { unitId: "890", name: "Heaven's Hangout", address: "890 Sourwood Dr", type: "County", snowNotes: null },
  { unitId: "906", name: "Glimpse of Heaven", address: "906 Aspen Ln", type: "County", snowNotes: "Steep driveway and in shade." },
  { unitId: "913", name: "A Little Bit Of Heaven", address: "913 Boyd Blvd", type: "County", snowNotes: "Shaded and roads never get treated" },
  { unitId: "915", name: "Heaven's Peak", address: "915 Wiley Oakley Dr", type: "County", snowNotes: null },
  { unitId: "916", name: "Closer to Heaven", address: "916 Piney Butt Way", type: "County", snowNotes: null },
  { unitId: "917", name: "Beyond Heaven", address: "917 W Cedar Ln", type: "County", snowNotes: null },
  { unitId: "921", name: "Cedar Tops", address: "921 W Cedar Lane", type: "County", snowNotes: null },
  { unitId: "932", name: "Heaven on the Horizon", address: "932 Sourwood Dr", type: "County", snowNotes: null },
  { unitId: "934", name: "Heaven's Playground", address: "934 Elm Rd", type: "County", snowNotes: "Very flat driveway" },
  { unitId: "944", name: "Heaven's Ridge", address: "944 Crooked Ridge Rd", type: "County", snowNotes: null },
  { unitId: "949", name: "Heaven's Playhouse", address: "949 Elm Rd", type: "County", snowNotes: null },
  { unitId: "951", name: "Floating in Heaven", address: "951 Village Loop Rd", type: "County", snowNotes: null },
  { unitId: "979", name: "Heaven's Dream", address: "979 Chestnut Dr", type: "County", snowNotes: "Faces sun. Driveway clears up quickly" },
  { unitId: "1107", name: "Birds Eye View", address: "1107 Longview Ct", type: "County", snowNotes: null },
  { unitId: "1128", name: "Longview Lodge", address: "1128 Longview Ct", type: "County", snowNotes: null },
  { unitId: "1304", name: "Heaven's Heartbeat", address: "1304 Garrett Dr", type: "County", snowNotes: null },
  { unitId: "1317", name: "Sky High Heaven", address: "1317 Ski View Dr", type: "County", snowNotes: null },
  { unitId: "1424", name: "Badens Haven", address: "1424 South Baden Dr", type: "County", snowNotes: null },
  { unitId: "1140", name: "Facility", address: "1140 Little Smoky View Rd", type: "County", snowNotes: null },
  { unitId: "819b", name: "Looking into Heaven", address: "819 Oakley Way", type: "County", snowNotes: null },
];

const PEOPLE_DATA = ["Josh", "Christia", "Matt", "Pat", "Vendor", "MCM"];
const PRIORITIES_DATA = ["Emergency", "High", "Med", "Low", "Info"];
const MAINT_STATUSES_DATA = ["New", "Complete", "Order", "MCM Maint", "Info Only", "Schedule with Vendor Needed", "Escalated"];
const RECURRING_STATUSES_DATA = ["Active", "Inactive"];

function excelDateToString(val: any): string | null {
  if (val == null || val === "") return null;
  if (typeof val === "number") {
    const date = new Date((val - 25569) * 86400 * 1000);
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, "0");
    const d = String(date.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return String(val).trim() || null;
}

async function seedMaintenanceFromSpreadsheet() {
  const filePath = path.resolve("attached_assets/Maintenance_1771527301012.xlsm");
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.readFile(filePath);
  } catch {
    console.log("WARNING: Spreadsheet file not found at " + filePath);
    console.log("Maintenance/recurring data will not be seeded. Place the Excel file in attached_assets/ and restart.");
    return;
  }

  await db.delete(maintenanceLogs);
  await db.delete(recurringMaintenance);
  console.log("Cleared existing maintenance_logs and recurring_maintenance tables");

  const cabinLookup: Record<string, string> = {};
  for (const c of CABINS_DATA) {
    cabinLookup[c.unitId] = c.name;
  }

  const maintSheet = wb.Sheets["MaintLog"];
  const maintRows = XLSX.utils.sheet_to_json(maintSheet, { defval: "" });
  const maintInserts = (maintRows as any[]).map((r) => ({
    cabinId: r["Cabin ID"] != null ? String(r["Cabin ID"]) : null,
    cabinName: r["Cabin Name"] || null,
    description: r["Description"] || null,
    assigned: r["Assigned"] || null,
    priority: r["Priority"] || null,
    status: r["Status"] || null,
    recurring: r["Recurring"] || null,
    logDate: excelDateToString(r["Log Date"]),
    completedDate: excelDateToString(r["Completed"]),
    photo: r["Photo"] || null,
    comment: r["Comment"] || null,
  })).filter((r) => r.description && r.description.trim());

  for (const r of maintRows as any[]) {
    const uid = r["Cabin ID"] != null ? String(r["Cabin ID"]).trim() : "";
    const name = r["Cabin Name"] || "";
    if (uid && name) cabinLookup[uid] = name;
  }

  const compSheet = wb.Sheets["Completed"];
  const compRows = XLSX.utils.sheet_to_json(compSheet, { defval: "" });
  const compInserts = (compRows as any[]).map((r) => {
    const cid = r["Cabin ID"] != null ? String(r["Cabin ID"]).trim() : "";
    return {
      cabinId: cid || null,
      cabinName: cabinLookup[cid] || cid || "Unknown",
      description: r["Description"] || null,
      assigned: r["Assigned"] || null,
      priority: r["Priority"] || null,
      status: r["Status"] || "Complete",
      recurring: r["Recurring"] || null,
      logDate: excelDateToString(r["Log Date"]),
      completedDate: excelDateToString(r["Completed Date"]),
      photo: null,
      comment: null,
    };
  }).filter((r) => r.description && r.description.trim());

  const recSheet = wb.Sheets["RecurringMaint"];
  const recRows = XLSX.utils.sheet_to_json(recSheet, { defval: "" });
  const recInserts = (recRows as any[]).map((r) => ({
    cabinId: r["Cabin ID"] != null ? String(r["Cabin ID"]) : null,
    description: r["Description"] || null,
    assigned: r["Assigned"] || null,
    priority: r["Priority"] || null,
    status: r["Status"] || "Active",
    lastDone: excelDateToString(r["Last Done"]),
    recurrDays: r["Recurr Days"] != null ? Number(r["Recurr Days"]) || null : null,
  })).filter((r) => r.description && r.description.trim());

  const batchSize = 100;

  console.log(`Seeding ${maintInserts.length} active maintenance logs from spreadsheet...`);
  for (let i = 0; i < maintInserts.length; i += batchSize) {
    await db.insert(maintenanceLogs).values(maintInserts.slice(i, i + batchSize));
  }

  console.log(`Seeding ${compInserts.length} completed maintenance logs from spreadsheet...`);
  for (let i = 0; i < compInserts.length; i += batchSize) {
    await db.insert(maintenanceLogs).values(compInserts.slice(i, i + batchSize));
  }

  console.log(`Seeding ${recInserts.length} recurring maintenance items from spreadsheet...`);
  for (let i = 0; i < recInserts.length; i += batchSize) {
    await db.insert(recurringMaintenance).values(recInserts.slice(i, i + batchSize));
  }

  console.log(`Spreadsheet seed complete: ${maintInserts.length + compInserts.length} maintenance logs, ${recInserts.length} recurring tasks`);

  const eRawSheet = wb.Sheets["E_Raw"];
  if (eRawSheet) {
    await db.delete(bookings);
    const rawRows = XLSX.utils.sheet_to_json(eRawSheet, { defval: "" }) as any[];

    const headerRow = rawRows[0];
    const colMap: Record<string, string> = {};
    for (const [key, val] of Object.entries(headerRow)) {
      colMap[String(val)] = key;
    }

    const dataRows = rawRows.slice(1).filter((r: any) => {
      const resId = r[colMap["Res ID"]] ?? "";
      return resId !== "" && resId !== "Res ID";
    });

    const bookingInserts = dataRows.map((r: any) => ({
      resId: r[colMap["Res ID"]] != null ? String(r[colMap["Res ID"]]) : null,
      bookingId: r[colMap["Booking ID"]] != null ? String(r[colMap["Booking ID"]]) : null,
      creationDate: excelDateToString(r[colMap["Creation Date"]]),
      firstName: r[colMap["First"]] || null,
      lastName: r[colMap["Last"]] || null,
      phone: r[colMap["Phone"]] != null ? String(r[colMap["Phone"]]) : null,
      email: r[colMap["Email"]] || null,
      type: r[colMap["Type"]] || null,
      adults: r[colMap["Adults"]] != null && r[colMap["Adults"]] !== "" ? Number(r[colMap["Adults"]]) || 0 : null,
      children: r[colMap["Children"]] != null && r[colMap["Children"]] !== "" ? Number(r[colMap["Children"]]) || 0 : null,
      people: r[colMap["People"]] != null && r[colMap["People"]] !== "" ? Number(r[colMap["People"]]) || 0 : null,
      firstNight: excelDateToString(r[colMap["First Night"]]),
      lastNight: excelDateToString(r[colMap["Last Night"]]),
      nights: r[colMap["Nights"]] != null && r[colMap["Nights"]] !== "" ? Number(r[colMap["Nights"]]) || 0 : null,
      cabinName: r[colMap["Cabin Name"]] || null,
      unitId: r[colMap["Unit ID"]] != null ? String(r[colMap["Unit ID"]]) : null,
      fees: r[colMap["Fees"]] != null && r[colMap["Fees"]] !== "" ? String(r[colMap["Fees"]]) : null,
      tax: r[colMap["Tax"]] != null && r[colMap["Tax"]] !== "" ? String(r[colMap["Tax"]]) : null,
      total: r[colMap["Total"]] != null && r[colMap["Total"]] !== "" ? String(r[colMap["Total"]]) : null,
      rent: r[colMap["Rent"]] != null && r[colMap["Rent"]] !== "" ? String(r[colMap["Rent"]]) : null,
      payments: r[colMap["Payments"]] != null && r[colMap["Payments"]] !== "" ? String(r[colMap["Payments"]]) : null,
      balDue: r[colMap["Bal Due"]] != null && r[colMap["Bal Due"]] !== "" ? String(r[colMap["Bal Due"]]) : null,
      source: r[colMap["Source"]] || null,
    }));

    console.log(`Seeding ${bookingInserts.length} bookings from E_Raw tab...`);
    for (let i = 0; i < bookingInserts.length; i += batchSize) {
      await db.insert(bookings).values(bookingInserts.slice(i, i + batchSize));
    }
    console.log(`Bookings seed complete: ${bookingInserts.length} bookings`);
  }
}

export async function seedDatabase() {
  const userCount = await storage.getAppUserCount();
  if (userCount === 0) {
    console.log("Seeding default users...");
    const hash = await bcrypt.hash("password1", 10);
    const defaultUsers = [
      { email: "maintenance@heavenscabins.com", role: "Administrator" },
      { email: "josh@heavenscabins.com", role: "User" },
      { email: "christia@heavenscabins.com", role: "User" },
      { email: "matt@heavenscabins.com", role: "Administrator" },
      { email: "sabrina@heavenscabins.com", role: "Administrator" },
      { email: "patrick@heavenscabins.com", role: "Administrator" },
      { email: "andre@heavenscabins.com", role: "Administrator" },
      { email: "monica@heavenscabins.com", role: "Administrator" },
    ];
    for (const u of defaultUsers) {
      await storage.createAppUser({ email: u.email, password: hash, role: u.role });
    }
    console.log(`Seeded ${defaultUsers.length} default users`);
  }

  const count = await storage.getCabinCount();
  if (count > 0) {
    console.log("Database already seeded with cabins, skipping cabin seed...");

    const maintCount = await storage.getMaintenanceLogCount();
    const bookingCount = await storage.getBookingCount();
    if (maintCount < 100 || bookingCount < 100) {
      console.log(`Maintenance: ${maintCount}, Bookings: ${bookingCount} — re-importing from spreadsheet...`);
      await seedMaintenanceFromSpreadsheet();
    }
  } else {
    console.log("Seeding database with cabin data...");

    for (const cabin of CABINS_DATA) {
      await storage.createCabin(cabin);
    }
    console.log(`Seeded ${CABINS_DATA.length} cabins`);

    await seedMaintenanceFromSpreadsheet();
  }

  const allExistingRules = await storage.getEmailRules();
  const hasRecurringAutoRule = allExistingRules.some((r) => r.trigger === "recurring_tasks_auto_created");
  if (!hasRecurringAutoRule && allExistingRules.length > 0) {
    console.log("Seeding recurring_tasks_auto_created email rule...");
    await storage.createEmailRule({
      name: "Recurring Tasks Auto-Created",
      trigger: "recurring_tasks_auto_created",
      enabled: false,
      recipientType: "all_admins",
      customRecipients: null,
      subjectTemplate: "🔄 {{createdCount}} Recurring Task(s) Auto-Created",
      bodyTemplate: "The automated daily check created {{createdCount}} recurring maintenance task(s).\n\n{{taskList}}\n\nTime: {{triggeredAt}}",
    });
  }

  const emailRuleCount = await storage.getEmailRuleCount();
  if (emailRuleCount === 0) {
    console.log("Seeding default email notification rules...");
    await storage.createEmailRule({
      name: "Escalation Alert",
      trigger: "task_escalated",
      enabled: true,
      recipientType: "all_admins",
      customRecipients: null,
      subjectTemplate: "⚠️ Task Escalated: {{task}} at {{cabinName}}",
      bodyTemplate: "A maintenance task has been escalated.\n\nCabin: {{cabinName}} ({{cabinId}})\nTask: {{task}}\nPriority: {{priority}}\nAssigned To: {{assignedTo}}\nNotes: {{notes}}\nEscalated By: {{triggeredBy}}\nTime: {{triggeredAt}}",
    });
    await storage.createEmailRule({
      name: "Task Assignment Notice",
      trigger: "task_assigned",
      enabled: false,
      recipientType: "assigned_person",
      customRecipients: null,
      subjectTemplate: "You've been assigned: {{task}} at {{cabinName}}",
      bodyTemplate: "You have been assigned a maintenance task.\n\nCabin: {{cabinName}} ({{cabinId}})\nTask: {{task}}\nPriority: {{priority}}\nNotes: {{notes}}\nAssigned By: {{triggeredBy}}\nTime: {{triggeredAt}}",
    });
    await storage.createEmailRule({
      name: "Task Completed",
      trigger: "task_completed",
      enabled: false,
      recipientType: "all_admins",
      customRecipients: null,
      subjectTemplate: "✅ Task Completed: {{task}} at {{cabinName}}",
      bodyTemplate: "A maintenance task has been completed.\n\nCabin: {{cabinName}} ({{cabinId}})\nTask: {{task}}\nCompleted By: {{triggeredBy}}\nTime: {{triggeredAt}}",
    });
    await storage.createEmailRule({
      name: "New Task Created",
      trigger: "task_created",
      enabled: false,
      recipientType: "all_admins",
      customRecipients: null,
      subjectTemplate: "🆕 New Task: {{task}} at {{cabinName}}",
      bodyTemplate: "A new maintenance task has been created.\n\nCabin: {{cabinName}} ({{cabinId}})\nTask: {{task}}\nPriority: {{priority}}\nAssigned To: {{assignedTo}}\nNotes: {{notes}}\nCreated By: {{triggeredBy}}\nTime: {{triggeredAt}}",
    });
    await storage.createEmailRule({
      name: "Recurring Tasks Auto-Created",
      trigger: "recurring_tasks_auto_created",
      enabled: false,
      recipientType: "all_admins",
      customRecipients: null,
      subjectTemplate: "🔄 {{createdCount}} Recurring Task(s) Auto-Created",
      bodyTemplate: "The automated daily check created {{createdCount}} recurring maintenance task(s).\n\n{{taskList}}\n\nTime: {{triggeredAt}}",
    });
    console.log("Seeded 5 default email notification rules");
  }

  const peopleCount = await storage.getPeopleCount();
  if (peopleCount > 0) {
    console.log("Validation data already seeded, skipping...");
    return;
  }

  console.log("Seeding validation data...");

  for (const name of PEOPLE_DATA) {
    await storage.createPerson({ name });
  }
  for (const name of PRIORITIES_DATA) {
    await storage.createPriority({ name });
  }
  for (const name of MAINT_STATUSES_DATA) {
    await storage.createMaintStatus({ name });
  }
  for (const name of RECURRING_STATUSES_DATA) {
    await storage.createRecurringStatus({ name });
  }

  console.log("Validation data seeding complete!");
  console.log("Database seeding complete!");
}
