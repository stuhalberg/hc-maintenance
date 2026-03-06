import XLSX from "xlsx";
import { db } from "./db";
import { maintenanceLogs, recurringMaintenance } from "@shared/schema";
import { sql } from "drizzle-orm";
import path from "path";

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

async function importAll() {
  const filePath = path.resolve("attached_assets/Maintenance_1771527301012.xlsm");
  const wb = XLSX.readFile(filePath);

  // === IMPORT MAINTLOG (active items) ===
  const maintSheet = wb.Sheets["MaintLog"];
  const maintRows = XLSX.utils.sheet_to_json(maintSheet, { defval: "" });
  console.log(`MaintLog sheet has ${maintRows.length} rows`);

  const maintInserts = maintRows.map((r: any) => ({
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
  })).filter((r: any) => r.description && r.description.trim());

  // Build cabin ID -> name lookup from Data tab
  const dataSheet = wb.Sheets["Data"];
  const dataRows = XLSX.utils.sheet_to_json(dataSheet, { defval: "" });
  const cabinLookup: Record<string, string> = {};
  for (const r of dataRows as any[]) {
    const uid = r["UnitID"] != null ? String(r["UnitID"]).trim() : "";
    const name = r["Property Name"] || "";
    if (uid && name) cabinLookup[uid] = name;
  }
  // Also build from MaintLog active items (they have both ID and Name)
  for (const r of maintRows as any[]) {
    const uid = r["Cabin ID"] != null ? String(r["Cabin ID"]).trim() : "";
    const name = r["Cabin Name"] || "";
    if (uid && name) cabinLookup[uid] = name;
  }

  // === IMPORT COMPLETED (completed items) ===
  const compSheet = wb.Sheets["Completed"];
  const compRows = XLSX.utils.sheet_to_json(compSheet, { defval: "" });
  console.log(`Completed sheet has ${compRows.length} rows`);

  const compInserts = compRows.map((r: any) => {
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
  }).filter((r: any) => r.description && r.description.trim());

  // === IMPORT RECURRING ===
  const recSheet = wb.Sheets["RecurringMaint"];
  const recRows = XLSX.utils.sheet_to_json(recSheet, { defval: "" });
  console.log(`RecurringMaint sheet has ${recRows.length} rows`);

  const recInserts = recRows.map((r: any) => ({
    cabinId: r["Cabin ID"] != null ? String(r["Cabin ID"]) : null,
    description: r["Description"] || null,
    assigned: r["Assigned"] || null,
    priority: r["Priority"] || null,
    status: r["Status"] || "Active",
    lastDone: excelDateToString(r["Last Done"]),
    recurrDays: r["Recurr Days"] != null ? Number(r["Recurr Days"]) || null : null,
    recurrencePattern: r["Recurr Days"] != null && Number(r["Recurr Days"]) > 0
      ? JSON.stringify({ type: "daily", interval: Number(r["Recurr Days"]) })
      : null,
  })).filter((r: any) => r.description && r.description.trim());

  // Clear existing data and insert all
  console.log("Clearing existing maintenance_logs...");
  await db.delete(maintenanceLogs);

  console.log(`Inserting ${maintInserts.length} active maintenance logs...`);
  const batchSize = 100;
  for (let i = 0; i < maintInserts.length; i += batchSize) {
    const batch = maintInserts.slice(i, i + batchSize);
    await db.insert(maintenanceLogs).values(batch);
  }

  console.log(`Inserting ${compInserts.length} completed maintenance logs...`);
  for (let i = 0; i < compInserts.length; i += batchSize) {
    const batch = compInserts.slice(i, i + batchSize);
    await db.insert(maintenanceLogs).values(batch);
  }

  console.log("Clearing existing recurring_maintenance...");
  await db.delete(recurringMaintenance);

  console.log(`Inserting ${recInserts.length} recurring maintenance items...`);
  for (let i = 0; i < recInserts.length; i += batchSize) {
    const batch = recInserts.slice(i, i + batchSize);
    await db.insert(recurringMaintenance).values(batch);
  }

  // Verify counts
  const [maintCount] = await db.select({ count: sql<number>`count(*)` }).from(maintenanceLogs);
  const [recCount] = await db.select({ count: sql<number>`count(*)` }).from(recurringMaintenance);

  console.log(`\nImport complete!`);
  console.log(`  Maintenance logs: ${Number(maintCount.count)} (${maintInserts.length} active + ${compInserts.length} completed)`);
  console.log(`  Recurring tasks: ${Number(recCount.count)}`);
}

importAll()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Import failed:", err);
    process.exit(1);
  });
