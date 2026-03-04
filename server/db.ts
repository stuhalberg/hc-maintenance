import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@shared/schema";

const connectionString = process.env.DATABASE_URL_OVERRIDE || process.env.DATABASE_URL;
const dbUrl = connectionString || "";
const dbHost = dbUrl.replace(/^.*@/, "").replace(/\/.*$/, "").replace(/\?.*$/, "");
const dbName = dbUrl.replace(/^.*\//, "").replace(/\?.*$/, "");
console.log(`[db] Connecting to database: ${dbName} on ${dbHost}`);

const pool = new Pool({
  connectionString,
});

export const db = drizzle(pool, { schema });
