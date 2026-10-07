import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { employees, organizations } from "../../shared/schema";

const enabled = process.env.RUN_DATABASE_TESTS === "true" && process.env.NODE_ENV !== "production";
describe.skipIf(!enabled)("Employee work roles in development storage", () => {
  const tenantId = `job-role-test-${randomUUID()}`;
  let db: typeof import("../household-db").householdDb;
  let pool: typeof import("../household-db").householdPool;
  let employeeId: string;
  beforeAll(async () => {
    const connection = await import("../household-db");
    db = connection.householdDb;
    pool = connection.householdPool;
    await db.insert(organizations).values({ id: tenantId, name: "Job role test fixture", slug: tenantId });
    const [employee] = await db.insert(employees).values({
      tenantId, name: "Temporary role fixture", email: null, mobileNumber: "9000000000",
      grossMonthlySalary: 15000, joinDate: "2026-10-01",
    }).returning();
    employeeId = employee.id;
    expect(employee.jobRole).toBeNull();
  });
  afterAll(async () => {
    if (db) {
      await db.delete(employees).where(eq(employees.tenantId, tenantId));
      await db.delete(organizations).where(eq(organizations.id, tenantId));
    }
    await pool?.end();
  });
  it("persists edits, reads them back and clears work descriptions without changing salary or tenant", async () => {
    const where = and(eq(employees.id, employeeId), eq(employees.tenantId, tenantId));
    await db.update(employees).set({ jobRole: "Nanny 1" }).where(where);
    const [first] = await db.select().from(employees).where(where);
    expect(first.jobRole).toBe("Nanny 1");
    await db.update(employees).set({ jobRole: "Bathroom cleaner" }).where(where);
    const [edited] = await db.select().from(employees).where(where);
    expect(edited.jobRole).toBe("Bathroom cleaner");
    expect(edited.grossMonthlySalary).toBe(15000);
    expect(edited.tenantId).toBe(tenantId);
    expect(await db.select().from(employees).where(and(eq(employees.id, employeeId), eq(employees.tenantId, "another-tenant")))).toEqual([]);
    await db.update(employees).set({ jobRole: null }).where(where);
    const [cleared] = await db.select().from(employees).where(where);
    expect(cleared.jobRole).toBeNull();
    expect(cleared.grossMonthlySalary).toBe(15000);
  });
});
