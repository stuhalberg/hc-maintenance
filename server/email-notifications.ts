import { storage } from "./storage";
import { sendEmail } from "./email";
import type { MaintenanceLog } from "@shared/schema";

export type EmailTrigger = "task_escalated" | "task_assigned" | "task_completed" | "task_created" | "recurring_tasks_auto_created";

export interface TriggerData {
  cabinId: string;
  cabinName: string;
  task: string;
  notes: string;
  priority: string;
  status: string;
  assignedTo: string;
  type: string;
  comment: string;
  photoCount: number;
  createdCount?: number;
  taskList?: string;
}

const TEMPLATE_VARS: Record<string, (data: TriggerData, triggeredBy: string) => string> = {
  "{{cabinName}}": (d) => d.cabinName || "",
  "{{cabinId}}": (d) => d.cabinId || "",
  "{{task}}": (d) => d.task || "",
  "{{notes}}": (d) => d.notes || "",
  "{{priority}}": (d) => d.priority || "",
  "{{status}}": (d) => d.status || "",
  "{{assignedTo}}": (d) => d.assignedTo || "",
  "{{type}}": (d) => d.type || "",
  "{{comment}}": (d) => d.comment || "",
  "{{photoCount}}": (d) => String(d.photoCount || 0),
  "{{triggeredBy}}": (_d, by) => by,
  "{{triggeredAt}}": () => new Date().toLocaleString("en-US", { timeZone: "America/New_York" }),
  "{{createdCount}}": (d) => String(d.createdCount || 0),
  "{{taskList}}": (d) => d.taskList || "(none)",
};

function fillTemplate(template: string, data: TriggerData, triggeredBy: string): string {
  let result = template;
  for (const [placeholder, resolver] of Object.entries(TEMPLATE_VARS)) {
    result = result.replaceAll(placeholder, resolver(data, triggeredBy));
  }
  return result;
}

async function resolveRecipients(
  recipientType: string,
  customRecipients: string | null,
  data: TriggerData,
  triggeredByEmail: string
): Promise<string[]> {
  switch (recipientType) {
    case "all_admins": {
      const users = await storage.getAppUsers();
      return users.filter((u) => u.role === "Administrator").map((u) => u.email);
    }
    case "assigned_person": {
      if (!data.assignedTo) return [];
      const users = await storage.getAppUsers();
      const match = users.find((u) => u.email.toLowerCase().startsWith(data.assignedTo.toLowerCase()));
      return match ? [match.email] : [];
    }
    case "triggered_by": {
      return triggeredByEmail ? [triggeredByEmail] : [];
    }
    case "custom": {
      if (!customRecipients) return [];
      return customRecipients.split(",").map((e) => e.trim()).filter(Boolean);
    }
    default:
      return [];
  }
}

export function logDataFromMaintenanceLog(log: MaintenanceLog, photoCount: number = 0): TriggerData {
  return {
    cabinId: log.cabinId,
    cabinName: log.cabinName,
    task: log.description,
    notes: log.notes || "",
    priority: log.priority || "",
    status: log.status || "",
    assignedTo: log.assignedTo || "",
    type: log.type || "",
    comment: log.comment || "",
    photoCount,
  };
}

export async function logDataFromMaintenanceLogWithPhotos(log: MaintenanceLog): Promise<TriggerData> {
  const photos = await storage.getPhotosForLog(log.id);
  return logDataFromMaintenanceLog(log, photos.length);
}

export async function processEmailTrigger(
  trigger: EmailTrigger,
  data: TriggerData,
  triggeredByEmail: string
): Promise<void> {
  console.log(`[EMAIL] Trigger fired: ${trigger} for ${data.cabinName} - ${data.task} by ${triggeredByEmail}`);
  try {
    const rules = await storage.getEmailRulesByTrigger(trigger);
    console.log(`[EMAIL] Found ${rules.length} enabled rule(s) for trigger "${trigger}"`);
    if (rules.length === 0) return;

    for (const rule of rules) {
      const recipients = await resolveRecipients(
        rule.recipientType,
        rule.customRecipients,
        data,
        triggeredByEmail
      );
      console.log(`[EMAIL] Rule "${rule.name}" → recipients: ${recipients.join(", ") || "(none)"}`);
      if (recipients.length === 0) continue;

      const subject = fillTemplate(rule.subjectTemplate, data, triggeredByEmail);
      const body = fillTemplate(rule.bodyTemplate, data, triggeredByEmail);

      console.log(`[EMAIL] Sending: "${subject}" to ${recipients.join(", ")}`);
      sendEmail(recipients, subject, body).then((ok) => {
        console.log(`[EMAIL] Send result: ${ok ? "SUCCESS" : "FAILED"}`);
        if (ok) {
          storage.createAuditLog({
            userEmail: "system",
            action: `Email notification sent: "${rule.name}" to ${recipients.join(", ")} (trigger: ${trigger})`,
          }).catch(() => {});
        }
      });
    }
  } catch (err: any) {
    console.error("[EMAIL] Trigger processing error:", err?.message || err);
  }
}
