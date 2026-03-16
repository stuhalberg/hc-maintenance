import { db } from "./db";
import { eq, sql, or, ilike, asc, desc, and } from "drizzle-orm";
import {
  users, cabins, maintenanceLogs, recurringMaintenance,
  validationPeople, validationPriorities, validationMaintStatuses, validationRecurringStatuses,
  bookings, appUsers, maintenancePhotos, validationRecurringTasks, appSettings, auditLogs, emailNotificationRules,
  type User, type InsertUser,
  type Cabin, type InsertCabin,
  type MaintenanceLog, type InsertMaintenanceLog,
  type MaintenancePhoto, type InsertMaintenancePhoto,
  type RecurringTask, type InsertRecurringTask,
  type RecurringMaintenance, type InsertRecurringMaintenance,
  type ValidationItem, type InsertValidationItem,
  type Booking, type InsertBooking,
  type AppUser, type InsertAppUser,
  type AuditLog, type InsertAuditLog,
  type EmailNotificationRule, type InsertEmailNotificationRule,
  guestFeedback, type GuestFeedback, type InsertGuestFeedback,
} from "@shared/schema";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  getCabins(): Promise<Cabin[]>;
  getCabin(id: number): Promise<Cabin | undefined>;
  getCabinByUnitId(unitId: string): Promise<Cabin | undefined>;
  createCabin(cabin: InsertCabin): Promise<Cabin>;
  updateCabin(id: number, cabin: Partial<InsertCabin>): Promise<Cabin | undefined>;
  deleteCabin(id: number): Promise<void>;
  getCabinCount(): Promise<number>;

  getMaintenanceLogs(): Promise<MaintenanceLog[]>;
  getMaintenanceLog(id: number): Promise<MaintenanceLog | undefined>;
  getMaintenanceLogCount(): Promise<number>;
  createMaintenanceLog(log: InsertMaintenanceLog): Promise<MaintenanceLog>;
  updateMaintenanceLog(id: number, log: Partial<InsertMaintenanceLog>): Promise<MaintenanceLog | undefined>;
  deleteMaintenanceLog(id: number): Promise<void>;

  getPhotosForLog(maintenanceLogId: number): Promise<MaintenancePhoto[]>;
  addPhoto(photo: InsertMaintenancePhoto): Promise<MaintenancePhoto>;
  deletePhoto(id: number): Promise<void>;
  deletePhotosForLog(maintenanceLogId: number): Promise<void>;

  getRecurringTasks(): Promise<RecurringTask[]>;
  getRecurringTask(id: number): Promise<RecurringTask | undefined>;
  createRecurringTask(task: InsertRecurringTask): Promise<RecurringTask>;
  updateRecurringTask(id: number, task: Partial<InsertRecurringTask>): Promise<RecurringTask | undefined>;
  deleteRecurringTask(id: number): Promise<void>;

  updateRecurringTaskAndPropagate(id: number, task: Partial<InsertRecurringTask>): Promise<{ updated: RecurringTask; linkedUpdated: number } | undefined>;

  getRecurringMaintenance(): Promise<RecurringMaintenance[]>;
  getRecurringMaintenanceItem(id: number): Promise<RecurringMaintenance | undefined>;
  createRecurringMaintenance(item: InsertRecurringMaintenance): Promise<RecurringMaintenance>;
  updateRecurringMaintenance(id: number, item: Partial<InsertRecurringMaintenance>): Promise<RecurringMaintenance | undefined>;
  deleteRecurringMaintenance(id: number): Promise<void>;

  getPeople(): Promise<ValidationItem[]>;
  createPerson(item: InsertValidationItem): Promise<ValidationItem>;
  updatePerson(id: number, item: InsertValidationItem): Promise<ValidationItem | undefined>;
  deletePerson(id: number): Promise<void>;

  getPriorities(): Promise<ValidationItem[]>;
  createPriority(item: InsertValidationItem): Promise<ValidationItem>;
  updatePriority(id: number, item: InsertValidationItem): Promise<ValidationItem | undefined>;
  deletePriority(id: number): Promise<void>;

  getMaintStatuses(): Promise<ValidationItem[]>;
  createMaintStatus(item: InsertValidationItem): Promise<ValidationItem>;
  updateMaintStatus(id: number, item: InsertValidationItem): Promise<ValidationItem | undefined>;
  deleteMaintStatus(id: number): Promise<void>;

  getRecurringStatuses(): Promise<ValidationItem[]>;
  createRecurringStatus(item: InsertValidationItem): Promise<ValidationItem>;
  updateRecurringStatus(id: number, item: InsertValidationItem): Promise<ValidationItem | undefined>;
  deleteRecurringStatus(id: number): Promise<void>;

  getBookings(): Promise<Booking[]>;
  getBookingsPaginated(params: { page: number; limit: number; search?: string; cabins?: string[]; sources?: string[]; sortKey?: string; sortDir?: string; checkInFrom?: string; checkInTo?: string; types?: string[] }): Promise<{ data: Booking[]; total: number }>;
  getBookingCount(): Promise<number>;
  getBookingFilterOptions(): Promise<{ cabins: string[]; sources: string[]; types: string[] }>;
  clearBookings(): Promise<void>;
  bulkInsertBookings(items: InsertBooking[]): Promise<void>;
  resetAllData(data: {
    cabinRows: InsertCabin[];
    maintenanceLogRows: InsertMaintenanceLog[];
    recurringMaintenanceRows: InsertRecurringMaintenance[];
    recurringTaskRows: InsertRecurringTask[];
    peopleRows: InsertValidationItem[];
    priorityRows: InsertValidationItem[];
    maintStatusRows: InsertValidationItem[];
    recurringStatusRows: InsertValidationItem[];
    bookingRows: InsertBooking[];
  }): Promise<{ counts: Record<string, number> }>;

  getAppUsers(): Promise<AppUser[]>;
  getAppUserByEmail(email: string): Promise<AppUser | undefined>;
  getAppUserCount(): Promise<number>;
  createAppUser(user: InsertAppUser): Promise<AppUser>;
  updateAppUser(id: number, data: Partial<InsertAppUser>): Promise<AppUser | undefined>;
  deleteAppUser(id: number): Promise<void>;

  createAuditLog(log: InsertAuditLog): Promise<AuditLog>;
  getAuditLogs(params: { search?: string; userEmail?: string; startDate?: string; endDate?: string }): Promise<AuditLog[]>;
  getAuditLogUsers(): Promise<string[]>;
  clearAuditLogs(): Promise<void>;

  getEmailRules(): Promise<EmailNotificationRule[]>;
  getEmailRulesByTrigger(trigger: string): Promise<EmailNotificationRule[]>;
  createEmailRule(rule: InsertEmailNotificationRule): Promise<EmailNotificationRule>;
  updateEmailRule(id: number, rule: Partial<InsertEmailNotificationRule>): Promise<EmailNotificationRule | undefined>;
  deleteEmailRule(id: number): Promise<void>;
  getEmailRuleCount(): Promise<number>;

  createGuestFeedback(feedback: InsertGuestFeedback): Promise<GuestFeedback>;
  getGuestFeedback(): Promise<GuestFeedback[]>;
  getGuestFeedbackByCabin(cabinId: string): Promise<GuestFeedback[]>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async getCabins(): Promise<Cabin[]> {
    return db.select().from(cabins);
  }

  async getCabin(id: number): Promise<Cabin | undefined> {
    const [cabin] = await db.select().from(cabins).where(eq(cabins.id, id));
    return cabin;
  }

  async getCabinByUnitId(unitId: string): Promise<Cabin | undefined> {
    const [cabin] = await db.select().from(cabins).where(eq(cabins.unitId, unitId));
    return cabin;
  }

  async createCabin(cabin: InsertCabin): Promise<Cabin> {
    const [created] = await db.insert(cabins).values(cabin).returning();
    return created;
  }

  async updateCabin(id: number, cabin: Partial<InsertCabin>): Promise<Cabin | undefined> {
    const [updated] = await db.update(cabins).set(cabin).where(eq(cabins.id, id)).returning();
    return updated;
  }

  async deleteCabin(id: number): Promise<void> {
    await db.delete(cabins).where(eq(cabins.id, id));
  }

  async getCabinCount(): Promise<number> {
    const result = await db.select().from(cabins);
    return result.length;
  }

  async getMaintenanceLogCount(): Promise<number> {
    const result = await db.select().from(maintenanceLogs);
    return result.length;
  }

  async getMaintenanceLogs(): Promise<MaintenanceLog[]> {
    return db.select().from(maintenanceLogs);
  }

  async getMaintenanceLog(id: number): Promise<MaintenanceLog | undefined> {
    const [log] = await db.select().from(maintenanceLogs).where(eq(maintenanceLogs.id, id));
    return log;
  }

  async createMaintenanceLog(log: InsertMaintenanceLog): Promise<MaintenanceLog> {
    const [created] = await db.insert(maintenanceLogs).values(log).returning();
    return created;
  }

  async updateMaintenanceLog(id: number, log: Partial<InsertMaintenanceLog>): Promise<MaintenanceLog | undefined> {
    const [updated] = await db.update(maintenanceLogs).set(log).where(eq(maintenanceLogs.id, id)).returning();
    return updated;
  }

  async deleteMaintenanceLog(id: number): Promise<void> {
    await db.delete(maintenancePhotos).where(eq(maintenancePhotos.maintenanceLogId, id));
    await db.delete(maintenanceLogs).where(eq(maintenanceLogs.id, id));
  }

  // === PHOTOS ===
  async getPhotosForLog(maintenanceLogId: number): Promise<MaintenancePhoto[]> {
    return db.select().from(maintenancePhotos).where(eq(maintenancePhotos.maintenanceLogId, maintenanceLogId));
  }

  async addPhoto(photo: InsertMaintenancePhoto): Promise<MaintenancePhoto> {
    const [created] = await db.insert(maintenancePhotos).values(photo).returning();
    return created;
  }

  async deletePhoto(id: number): Promise<void> {
    await db.delete(maintenancePhotos).where(eq(maintenancePhotos.id, id));
  }

  async deletePhotosForLog(maintenanceLogId: number): Promise<void> {
    await db.delete(maintenancePhotos).where(eq(maintenancePhotos.maintenanceLogId, maintenanceLogId));
  }

  // === RECURRING TASKS (validation templates) ===
  async getRecurringTasks(): Promise<RecurringTask[]> {
    return db.select().from(validationRecurringTasks);
  }

  async getRecurringTask(id: number): Promise<RecurringTask | undefined> {
    const [task] = await db.select().from(validationRecurringTasks).where(eq(validationRecurringTasks.id, id));
    return task;
  }

  async createRecurringTask(task: InsertRecurringTask): Promise<RecurringTask> {
    const [created] = await db.insert(validationRecurringTasks).values(task).returning();
    return created;
  }

  async updateRecurringTask(id: number, task: Partial<InsertRecurringTask>): Promise<RecurringTask | undefined> {
    const [updated] = await db.update(validationRecurringTasks).set(task).where(eq(validationRecurringTasks.id, id)).returning();
    return updated;
  }

  async deleteRecurringTask(id: number): Promise<void> {
    await db.delete(validationRecurringTasks).where(eq(validationRecurringTasks.id, id));
  }

  async updateRecurringTaskAndPropagate(id: number, task: Partial<InsertRecurringTask>): Promise<{ updated: RecurringTask; linkedUpdated: number } | undefined> {
    return await db.transaction(async (tx) => {
      const [updated] = await tx.update(validationRecurringTasks).set(task).where(eq(validationRecurringTasks.id, id)).returning();
      if (!updated) return undefined;
      const setData = { recurrencePattern: updated.recurrencePattern ?? null, recurrDays: updated.recurrDays ?? null };
      const byId = await tx.update(recurringMaintenance)
        .set(setData)
        .where(eq(recurringMaintenance.recurringTaskId, id))
        .returning();
      const byName = await tx.update(recurringMaintenance)
        .set(setData)
        .where(and(
          sql`${recurringMaintenance.recurringTaskId} IS NULL`,
          eq(recurringMaintenance.description, updated.name)
        ))
        .returning();
      return { updated, linkedUpdated: byId.length + byName.length };
    });
  }

  // === RECURRING MAINTENANCE ===
  async getRecurringMaintenance(): Promise<RecurringMaintenance[]> {
    return db.select().from(recurringMaintenance);
  }

  async getRecurringMaintenanceItem(id: number): Promise<RecurringMaintenance | undefined> {
    const [item] = await db.select().from(recurringMaintenance).where(eq(recurringMaintenance.id, id));
    return item;
  }

  async createRecurringMaintenance(item: InsertRecurringMaintenance): Promise<RecurringMaintenance> {
    const [created] = await db.insert(recurringMaintenance).values(item).returning();
    return created;
  }

  async updateRecurringMaintenance(id: number, item: Partial<InsertRecurringMaintenance>): Promise<RecurringMaintenance | undefined> {
    const [updated] = await db.update(recurringMaintenance).set(item).where(eq(recurringMaintenance.id, id)).returning();
    return updated;
  }

  async deleteRecurringMaintenance(id: number): Promise<void> {
    await db.delete(recurringMaintenance).where(eq(recurringMaintenance.id, id));
  }

  // === VALIDATION: PEOPLE ===
  async getPeople(): Promise<ValidationItem[]> {
    return db.select().from(validationPeople);
  }

  async createPerson(item: InsertValidationItem): Promise<ValidationItem> {
    const [created] = await db.insert(validationPeople).values(item).returning();
    return created;
  }

  async updatePerson(id: number, item: InsertValidationItem): Promise<ValidationItem | undefined> {
    const [updated] = await db.update(validationPeople).set(item).where(eq(validationPeople.id, id)).returning();
    return updated;
  }

  async deletePerson(id: number): Promise<void> {
    await db.delete(validationPeople).where(eq(validationPeople.id, id));
  }

  // === VALIDATION: PRIORITIES ===
  async getPriorities(): Promise<ValidationItem[]> {
    return db.select().from(validationPriorities);
  }

  async createPriority(item: InsertValidationItem): Promise<ValidationItem> {
    const [created] = await db.insert(validationPriorities).values(item).returning();
    return created;
  }

  async updatePriority(id: number, item: InsertValidationItem): Promise<ValidationItem | undefined> {
    const [updated] = await db.update(validationPriorities).set(item).where(eq(validationPriorities.id, id)).returning();
    return updated;
  }

  async deletePriority(id: number): Promise<void> {
    await db.delete(validationPriorities).where(eq(validationPriorities.id, id));
  }

  // === VALIDATION: MAINT STATUSES ===
  async getMaintStatuses(): Promise<ValidationItem[]> {
    return db.select().from(validationMaintStatuses);
  }

  async createMaintStatus(item: InsertValidationItem): Promise<ValidationItem> {
    const [created] = await db.insert(validationMaintStatuses).values(item).returning();
    return created;
  }

  async updateMaintStatus(id: number, item: InsertValidationItem): Promise<ValidationItem | undefined> {
    const [updated] = await db.update(validationMaintStatuses).set(item).where(eq(validationMaintStatuses.id, id)).returning();
    return updated;
  }

  async deleteMaintStatus(id: number): Promise<void> {
    await db.delete(validationMaintStatuses).where(eq(validationMaintStatuses.id, id));
  }

  // === VALIDATION: RECURRING STATUSES ===
  async getRecurringStatuses(): Promise<ValidationItem[]> {
    return db.select().from(validationRecurringStatuses);
  }

  async createRecurringStatus(item: InsertValidationItem): Promise<ValidationItem> {
    const [created] = await db.insert(validationRecurringStatuses).values(item).returning();
    return created;
  }

  async updateRecurringStatus(id: number, item: InsertValidationItem): Promise<ValidationItem | undefined> {
    const [updated] = await db.update(validationRecurringStatuses).set(item).where(eq(validationRecurringStatuses.id, id)).returning();
    return updated;
  }

  async deleteRecurringStatus(id: number): Promise<void> {
    await db.delete(validationRecurringStatuses).where(eq(validationRecurringStatuses.id, id));
  }

  // === BOOKINGS ===
  async getBookings(): Promise<Booking[]> {
    return db.select().from(bookings);
  }

  async getBookingsPaginated(params: { page: number; limit: number; search?: string; cabins?: string[]; sources?: string[]; sortKey?: string; sortDir?: string; checkInFrom?: string; checkInTo?: string; types?: string[] }): Promise<{ data: Booking[]; total: number }> {
    const { page, limit, search, cabins: cabinFilter, sources: sourceFilter, sortKey, sortDir, checkInFrom, checkInTo, types: typeFilter } = params;
    const conditions: any[] = [];

    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(bookings.resId, q),
          ilike(bookings.bookingId, q),
          ilike(bookings.firstName, q),
          ilike(bookings.lastName, q),
          ilike(bookings.cabinName, q),
          ilike(bookings.email, q),
          ilike(bookings.source, q)
        )
      );
    }

    if (cabinFilter && cabinFilter.length > 0) {
      conditions.push(sql`${bookings.cabinName} IN (${sql.join(cabinFilter.map(c => sql`${c}`), sql`, `)})`);
    }

    if (sourceFilter && sourceFilter.length > 0) {
      conditions.push(sql`${bookings.source} IN (${sql.join(sourceFilter.map(s => sql`${s}`), sql`, `)})`);
    }

    if (checkInFrom) {
      conditions.push(sql`${bookings.firstNight} >= ${checkInFrom}`);
    }
    if (checkInTo) {
      conditions.push(sql`${bookings.firstNight} <= ${checkInTo}`);
    }

    if (typeFilter && typeFilter.length > 0) {
      conditions.push(sql`${bookings.type} IN (${sql.join(typeFilter.map(t => sql`${t}`), sql`, `)})`);
    }

    const whereClause = conditions.length > 0 ? sql`${sql.join(conditions, sql` AND `)}` : undefined;

    const validSortColumns: Record<string, any> = {
      resId: bookings.resId, bookingId: bookings.bookingId, creationDate: bookings.creationDate,
      firstName: bookings.firstName, lastName: bookings.lastName, phone: bookings.phone,
      email: bookings.email, type: bookings.type, adults: bookings.adults, children: bookings.children,
      people: bookings.people, firstNight: bookings.firstNight, lastNight: bookings.lastNight,
      nights: bookings.nights, cabinName: bookings.cabinName, unitId: bookings.unitId,
      fees: bookings.fees, tax: bookings.tax, total: bookings.total, rent: bookings.rent,
      payments: bookings.payments, balDue: bookings.balDue, source: bookings.source,
    };

    const sortColumn = sortKey && validSortColumns[sortKey] ? validSortColumns[sortKey] : bookings.id;
    const orderFn = sortDir === "desc" ? desc : asc;

    let dataQuery = db.select().from(bookings);
    let countQuery = db.select({ count: sql<number>`count(*)` }).from(bookings);

    if (whereClause) {
      dataQuery = dataQuery.where(whereClause) as any;
      countQuery = countQuery.where(whereClause) as any;
    }

    const [countResult, data] = await Promise.all([
      countQuery,
      (dataQuery as any).orderBy(orderFn(sortColumn)).limit(limit).offset((page - 1) * limit),
    ]);

    return { data, total: Number(countResult[0].count) };
  }

  async getBookingCount(): Promise<number> {
    const result = await db.select({ count: sql<number>`count(*)` }).from(bookings);
    return Number(result[0].count);
  }

  async getBookingFilterOptions(): Promise<{ cabins: string[]; sources: string[]; types: string[] }> {
    const [cabinRows, sourceRows, typeRows] = await Promise.all([
      db.selectDistinct({ val: bookings.cabinName }).from(bookings).where(sql`${bookings.cabinName} IS NOT NULL AND ${bookings.cabinName} != ''`),
      db.selectDistinct({ val: bookings.source }).from(bookings).where(sql`${bookings.source} IS NOT NULL AND ${bookings.source} != ''`),
      db.selectDistinct({ val: bookings.type }).from(bookings).where(sql`${bookings.type} IS NOT NULL AND ${bookings.type} != ''`),
    ]);
    return {
      cabins: cabinRows.map(r => r.val!).sort(),
      sources: sourceRows.map(r => r.val!).sort(),
      types: typeRows.map(r => r.val!).sort(),
    };
  }

  async clearBookings(): Promise<void> {
    await db.delete(bookings);
  }

  async bulkInsertBookings(items: InsertBooking[]): Promise<void> {
    if (items.length === 0) return;
    const batchSize = 500;
    for (let i = 0; i < items.length; i += batchSize) {
      const batch = items.slice(i, i + batchSize);
      await db.insert(bookings).values(batch);
    }
  }

  // === APP USERS ===
  async getAppUsers(): Promise<AppUser[]> {
    return db.select().from(appUsers);
  }

  async getAppUserByEmail(email: string): Promise<AppUser | undefined> {
    const [user] = await db.select().from(appUsers).where(eq(appUsers.email, email));
    return user;
  }

  async getAppUserCount(): Promise<number> {
    const result = await db.select({ count: sql<number>`count(*)` }).from(appUsers);
    return Number(result[0].count);
  }

  async createAppUser(user: InsertAppUser): Promise<AppUser> {
    const [created] = await db.insert(appUsers).values(user).returning();
    return created;
  }

  async updateAppUser(id: number, data: Partial<InsertAppUser>): Promise<AppUser | undefined> {
    const [updated] = await db.update(appUsers).set(data).where(eq(appUsers.id, id)).returning();
    return updated;
  }

  async deleteAppUser(id: number): Promise<void> {
    await db.delete(appUsers).where(eq(appUsers.id, id));
  }

  async resetAllData(data: {
    cabinRows: InsertCabin[];
    maintenanceLogRows: InsertMaintenanceLog[];
    recurringMaintenanceRows: InsertRecurringMaintenance[];
    recurringTaskRows: InsertRecurringTask[];
    peopleRows: InsertValidationItem[];
    priorityRows: InsertValidationItem[];
    maintStatusRows: InsertValidationItem[];
    recurringStatusRows: InsertValidationItem[];
    bookingRows: InsertBooking[];
  }): Promise<{ counts: Record<string, number> }> {
    const batchSize = 500;
    const bulkInsert = async (table: any, rows: any[]) => {
      if (rows.length === 0) return;
      for (let i = 0; i < rows.length; i += batchSize) {
        await db.insert(table).values(rows.slice(i, i + batchSize));
      }
    };

    await db.delete(recurringMaintenance);
    await db.delete(maintenanceLogs);
    await db.delete(validationRecurringTasks);
    await db.delete(cabins);
    await db.delete(validationPeople);
    await db.delete(validationPriorities);
    await db.delete(validationMaintStatuses);
    await db.delete(validationRecurringStatuses);
    await db.delete(bookings);

    await bulkInsert(cabins, data.cabinRows);
    await bulkInsert(validationPeople, data.peopleRows);
    await bulkInsert(validationPriorities, data.priorityRows);
    await bulkInsert(validationMaintStatuses, data.maintStatusRows);
    await bulkInsert(validationRecurringStatuses, data.recurringStatusRows);
    await bulkInsert(validationRecurringTasks, data.recurringTaskRows);
    await bulkInsert(maintenanceLogs, data.maintenanceLogRows);
    await bulkInsert(recurringMaintenance, data.recurringMaintenanceRows);
    await bulkInsert(bookings, data.bookingRows);

    return {
      counts: {
        cabins: data.cabinRows.length,
        maintenanceLogs: data.maintenanceLogRows.length,
        recurringMaintenance: data.recurringMaintenanceRows.length,
        recurringTasks: data.recurringTaskRows.length,
        people: data.peopleRows.length,
        priorities: data.priorityRows.length,
        maintStatuses: data.maintStatusRows.length,
        recurringStatuses: data.recurringStatusRows.length,
        bookings: data.bookingRows.length,
      },
    };
  }

  // === VALIDATION COUNTS (for seed check) ===
  async getPeopleCount(): Promise<number> {
    const result = await db.select().from(validationPeople);
    return result.length;
  }

  // === APP SETTINGS ===
  async getSetting(key: string): Promise<string | null> {
    const result = await db.select().from(appSettings).where(eq(appSettings.key, key));
    return result.length > 0 ? result[0].value : null;
  }

  async setSetting(key: string, value: string): Promise<void> {
    const existing = await db.select().from(appSettings).where(eq(appSettings.key, key));
    if (existing.length > 0) {
      await db.update(appSettings).set({ value }).where(eq(appSettings.key, key));
    } else {
      await db.insert(appSettings).values({ key, value });
    }
  }

  async createAuditLog(log: InsertAuditLog): Promise<AuditLog> {
    const [created] = await db.insert(auditLogs).values(log).returning();
    return created;
  }

  async getAuditLogs(params: { search?: string; userEmail?: string; startDate?: string; endDate?: string }): Promise<AuditLog[]> {
    const conditions: any[] = [];

    if (params.search && params.search.trim()) {
      const q = `%${params.search.trim()}%`;
      conditions.push(or(ilike(auditLogs.action, q), ilike(auditLogs.userEmail, q)));
    }

    if (params.userEmail) {
      conditions.push(eq(auditLogs.userEmail, params.userEmail));
    }

    if (params.startDate) {
      conditions.push(sql`${auditLogs.timestamp} >= ${params.startDate}::timestamp`);
    }

    if (params.endDate) {
      const endWithTime = params.endDate + "T23:59:59";
      conditions.push(sql`${auditLogs.timestamp} <= ${endWithTime}::timestamp`);
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    let query = db.select().from(auditLogs);
    if (whereClause) {
      query = query.where(whereClause) as any;
    }
    return (query as any).orderBy(desc(auditLogs.timestamp));
  }

  async getAuditLogUsers(): Promise<string[]> {
    const rows = await db.selectDistinct({ val: auditLogs.userEmail }).from(auditLogs);
    return rows.map(r => r.val).sort();
  }

  async clearAuditLogs(): Promise<void> {
    await db.delete(auditLogs);
  }

  async getEmailRules(): Promise<EmailNotificationRule[]> {
    return db.select().from(emailNotificationRules);
  }

  async getEmailRulesByTrigger(trigger: string): Promise<EmailNotificationRule[]> {
    return db.select().from(emailNotificationRules)
      .where(and(eq(emailNotificationRules.trigger, trigger), eq(emailNotificationRules.enabled, true)));
  }

  async createEmailRule(rule: InsertEmailNotificationRule): Promise<EmailNotificationRule> {
    const [created] = await db.insert(emailNotificationRules).values(rule).returning();
    return created;
  }

  async updateEmailRule(id: number, rule: Partial<InsertEmailNotificationRule>): Promise<EmailNotificationRule | undefined> {
    const [updated] = await db.update(emailNotificationRules).set(rule).where(eq(emailNotificationRules.id, id)).returning();
    return updated;
  }

  async deleteEmailRule(id: number): Promise<void> {
    await db.delete(emailNotificationRules).where(eq(emailNotificationRules.id, id));
  }

  async getEmailRuleCount(): Promise<number> {
    const result = await db.select().from(emailNotificationRules);
    return result.length;
  }

  async createGuestFeedback(feedback: InsertGuestFeedback): Promise<GuestFeedback> {
    const [created] = await db.insert(guestFeedback).values(feedback).returning();
    return created;
  }

  async getGuestFeedback(): Promise<GuestFeedback[]> {
    return db.select().from(guestFeedback).orderBy(desc(guestFeedback.id));
  }

  async getGuestFeedbackByCabin(cabinId: string): Promise<GuestFeedback[]> {
    return db.select().from(guestFeedback)
      .where(eq(guestFeedback.cabinId, cabinId))
      .orderBy(desc(guestFeedback.id));
  }
}

export const storage = new DatabaseStorage();
