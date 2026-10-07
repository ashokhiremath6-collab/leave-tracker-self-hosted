import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@shared/schema";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");

// Same database as the rest of the app. The HTTP connector used by legacy
// storage loses empty rows/RETURNING results on this database gateway; the
// standard PostgreSQL protocol preserves both for household CRUD.
export const householdPool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
});
householdPool.on("error", error => console.error("Household database connection error:", error.message));
export const householdDb = drizzle(householdPool, { schema });
