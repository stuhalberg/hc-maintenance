import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, date, serial, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export type OrderItem = { name: string; completed: boolean };

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const appUsers = pgTable("app_users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  password: text("password").notNull(),
  role: text("role").notNull().default("User"),
});

export const cabins = pgTable("cabins", {
  id: serial("id").primaryKey(),
  unitId: text("unit_id").notNull().unique(),
  name: text("name").notNull(),
  address: text("address").notNull(),
  type: text("type").default("County"),
  snowNotes: text("snow_notes"),
});

export const maintenanceLogs = pgTable("maintenance_logs", {
  id: serial("id").primaryKey(),
  cabinId: text("cabin_id").notNull(),
  cabinName: text("cabin_name").notNull(),
  description: text("description").notNull(),
  notes: text("notes"),
  assignedTo: text("assigned_to"),
  assigned: boolean("assigned").default(false),
  assignIfOccupied: boolean("assign_if_occupied").default(false),
  priority: text("priority").default("High"),
  status: text("status").default("New"),
  type: text("type").default("Non-Recurring"),
  recurring: text("recurring"),
  logDate: text("log_date"),
  completedDate: text("completed_date"),
  completedBy: text("completed_by"),
  photo: text("photo"),
  comment: text("comment"),
  orderItems: jsonb("order_items").$type<OrderItem[]>(),
});

export const maintenancePhotos = pgTable("maintenance_photos", {
  id: serial("id").primaryKey(),
  maintenanceLogId: integer("maintenance_log_id").notNull(),
  url: text("url").notNull(),
  uploadedAt: text("uploaded_at"),
});

export const validationRecurringTasks = pgTable("validation_recurring_tasks", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  notes: text("notes"),
  recurrDays: integer("recurr_days").default(365),
  recurrencePattern: text("recurrence_pattern"),
});

export const recurringMaintenance = pgTable("recurring_maintenance", {
  id: serial("id").primaryKey(),
  cabinId: text("cabin_id").notNull(),
  recurringTaskId: integer("recurring_task_id"),
  description: text("description").notNull(),
  assignedTo: text("assigned_to"),
  priority: text("priority").default("High"),
  status: text("status").default("Active"),
  startDate: text("start_date"),
  lastDone: text("last_done"),
  recurrDays: integer("recurr_days").default(365),
  recurrencePattern: text("recurrence_pattern"),
});

export const validationPeople = pgTable("validation_people", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
});

export const validationPriorities = pgTable("validation_priorities", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
});

export const validationMaintStatuses = pgTable("validation_maint_statuses", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
});

export const validationRecurringStatuses = pgTable("validation_recurring_statuses", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
});

export const bookings = pgTable("bookings", {
  id: serial("id").primaryKey(),
  resId: text("res_id"),
  bookingId: text("booking_id"),
  creationDate: text("creation_date"),
  firstName: text("first_name"),
  lastName: text("last_name"),
  phone: text("phone"),
  email: text("email"),
  type: text("type"),
  adults: integer("adults"),
  children: integer("children"),
  people: integer("people"),
  firstNight: text("first_night"),
  lastNight: text("last_night"),
  nights: integer("nights"),
  cabinName: text("cabin_name"),
  unitId: text("unit_id"),
  fees: text("fees"),
  tax: text("tax"),
  total: text("total"),
  rent: text("rent"),
  payments: text("payments"),
  balDue: text("bal_due"),
  source: text("source"),
});

export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  userEmail: text("user_email").notNull(),
  action: text("action").notNull(),
  timestamp: timestamp("timestamp").notNull().defaultNow(),
});

export const appSettings = pgTable("app_settings", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  value: text("value"),
});

export const emailNotificationRules = pgTable("email_notification_rules", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  trigger: text("trigger").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  recipientType: text("recipient_type").notNull().default("all_admins"),
  customRecipients: text("custom_recipients"),
  subjectTemplate: text("subject_template").notNull(),
  bodyTemplate: text("body_template").notNull(),
});

export const cabinInfo = pgTable("cabin_info", {
  id: serial("id").primaryKey(),
  cabinId: text("cabin_id").notNull(),
  cabinName: text("cabin_name").notNull(),
  category: text("category").notNull(),
  field: text("field").notNull(),
  value: text("value").default(""),
  status: text("status").default("Active"),
  sortOrder: integer("sort_order").default(0),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export const insertAppUserSchema = createInsertSchema(appUsers).omit({ id: true });
export const insertCabinSchema = createInsertSchema(cabins).omit({ id: true });
export const insertMaintenanceLogSchema = createInsertSchema(maintenanceLogs).omit({ id: true });
export const insertMaintenancePhotoSchema = createInsertSchema(maintenancePhotos).omit({ id: true });
export const insertRecurringTaskSchema = createInsertSchema(validationRecurringTasks).omit({ id: true });
export const insertRecurringMaintenanceSchema = createInsertSchema(recurringMaintenance).omit({ id: true });
export const insertValidationItemSchema = z.object({ name: z.string().min(1) });
export const insertBookingSchema = createInsertSchema(bookings).omit({ id: true });
export const insertAuditLogSchema = createInsertSchema(auditLogs).omit({ id: true, timestamp: true });
export const insertEmailNotificationRuleSchema = createInsertSchema(emailNotificationRules).omit({ id: true });

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type Cabin = typeof cabins.$inferSelect;
export type InsertCabin = z.infer<typeof insertCabinSchema>;
export type MaintenanceLog = typeof maintenanceLogs.$inferSelect;
export type InsertMaintenanceLog = z.infer<typeof insertMaintenanceLogSchema>;
export type MaintenancePhoto = typeof maintenancePhotos.$inferSelect;
export type InsertMaintenancePhoto = z.infer<typeof insertMaintenancePhotoSchema>;
export type RecurringTask = typeof validationRecurringTasks.$inferSelect;
export type InsertRecurringTask = z.infer<typeof insertRecurringTaskSchema>;
export type RecurringMaintenance = typeof recurringMaintenance.$inferSelect;
export type InsertRecurringMaintenance = z.infer<typeof insertRecurringMaintenanceSchema>;
export type ValidationItem = { id: number; name: string };
export type InsertValidationItem = z.infer<typeof insertValidationItemSchema>;
export type AppUser = typeof appUsers.$inferSelect;
export type InsertAppUser = z.infer<typeof insertAppUserSchema>;
export type Booking = typeof bookings.$inferSelect;
export type InsertBooking = z.infer<typeof insertBookingSchema>;
export type AuditLog = typeof auditLogs.$inferSelect;
export type InsertAuditLog = z.infer<typeof insertAuditLogSchema>;
export type EmailNotificationRule = typeof emailNotificationRules.$inferSelect;
export type InsertEmailNotificationRule = z.infer<typeof insertEmailNotificationRuleSchema>;

export const guestFeedback = pgTable("guest_feedback", {
  id: serial("id").primaryKey(),
  cabinId: text("cabin_id").notNull(),
  cabinName: text("cabin_name").notNull(),
  cleanliness: integer("cleanliness").notNull(),
  suppliesQuality: integer("supplies_quality").notNull(),
  physicalCondition: integer("physical_condition").notNull(),
  furnishingsCondition: integer("furnishings_condition").notNull(),
  comments: text("comments"),
  submittedAt: text("submitted_at").notNull(),
});

export const insertGuestFeedbackSchema = createInsertSchema(guestFeedback).omit({ id: true });
export type GuestFeedback = typeof guestFeedback.$inferSelect;
export type InsertGuestFeedback = z.infer<typeof insertGuestFeedbackSchema>;

export const insertCabinInfoSchema = createInsertSchema(cabinInfo).omit({ id: true });
export type CabinInfo = typeof cabinInfo.$inferSelect;
export type InsertCabinInfo = z.infer<typeof insertCabinInfoSchema>;

export const policySections = pgTable("policy_sections", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 100 }).notNull().unique(),
  title: text("title").notNull(),
  category: text("category").notNull(),
  content: text("content").notNull().default(""),
  sortOrder: integer("sort_order").default(0),
  updatedAt: text("updated_at"),
  updatedBy: text("updated_by"),
});

export const insertPolicySectionSchema = createInsertSchema(policySections).omit({ id: true });
export type PolicySection = typeof policySections.$inferSelect;
export type InsertPolicySection = z.infer<typeof insertPolicySectionSchema>;

export const commTemplates = pgTable("comm_templates", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 100 }).notNull().unique(),
  title: text("title").notNull(),
  category: text("category").notNull(),
  content: text("content").notNull().default(""),
  sortOrder: integer("sort_order").default(0),
  updatedAt: text("updated_at"),
  updatedBy: text("updated_by"),
});

export const insertCommTemplateSchema = createInsertSchema(commTemplates).omit({ id: true });
export type CommTemplate = typeof commTemplates.$inferSelect;
export type InsertCommTemplate = z.infer<typeof insertCommTemplateSchema>;

export const deepCleans = pgTable("deep_cleans", {
  id: serial("id").primaryKey(),
  cabinId: text("cabin_id").notNull(),
  cabinName: text("cabin_name").notNull(),
  address: text("address").notNull(),
  bedrooms: integer("bedrooms").notNull().default(0),
  glassRailing: text("glass_railing").default("N"),
  minimumNights: integer("minimum_nights").default(2),
  deepCleanStatus: text("deep_clean_status").default("Not Scheduled"),
  lastDeepCleanStart: text("last_deep_clean_start"),
  lastDeepCleanEnd: text("last_deep_clean_end"),
  approxNext: text("approx_next"),
  nextDeepCleanStart: text("next_deep_clean_start"),
  nextDeepCleanEnd: text("next_deep_clean_end"),
  hotTubWashStatus: text("hot_tub_wash_status").default("Not Scheduled"),
  lastHotTubWash: text("last_hot_tub_wash"),
  nextHotTubWash: text("next_hot_tub_wash"),
  windowCleanStatus: text("window_clean_status").default("Not Scheduled"),
  lastWindowClean: text("last_window_clean"),
  nextWindowClean: text("next_window_clean"),
});

export const insertDeepCleanSchema = createInsertSchema(deepCleans).omit({ id: true });
export type DeepClean = typeof deepCleans.$inferSelect;
export type InsertDeepClean = z.infer<typeof insertDeepCleanSchema>;

export const completedCleans = pgTable("completed_cleans", {
  id: serial("id").primaryKey(),
  deepCleanId: integer("deep_clean_id").notNull(),
  cabinId: text("cabin_id").notNull(),
  cabinName: text("cabin_name").notNull(),
  cleanType: text("clean_type").notNull(),
  startDate: text("start_date"),
  endDate: text("end_date"),
  notes: text("notes"),
  completedAt: text("completed_at").notNull(),
  completedBy: text("completed_by").notNull(),
});

export const insertCompletedCleanSchema = createInsertSchema(completedCleans).omit({ id: true });
export type CompletedClean = typeof completedCleans.$inferSelect;
export type InsertCompletedClean = z.infer<typeof insertCompletedCleanSchema>;
