import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { attendanceRecords, employees, leaveRequests, loanAccounts, organizations } from "../../shared/schema";
import { getDashboardOverview } from "../dashboard-overview";
import { getLoansSummary } from "../loans-summary";
import { householdDb as db, householdPool as pool } from "../household-db";

const enabled = process.env.RUN_DATABASE_TESTS === "true" && process.env.NODE_ENV !== "production";
describe.skipIf(!enabled)("Dashboard development database overview", () => {
  const tenants = [`dashboard-${randomUUID()}`, `other-dashboard-${randomUUID()}`];
  const ids = [randomUUID(), randomUUID()];
  beforeAll(async () => {
    for (let i = 0; i < tenants.length; i++) {
      await db.insert(organizations).values({ id: tenants[i], name: "Dashboard test fixture", slug: tenants[i] });
      await db.insert(employees).values({ id: ids[i], tenantId: tenants[i], name: i ? "Other organisation" : "Own organisation", jobRole: "Cook", grossMonthlySalary: 1000, joinDate: "01/10/2026" });
      await db.insert(leaveRequests).values({ tenantId: tenants[i], employeeId: ids[i], year: 2026, startDate: "01/10/2026", endDate: "10/10/2026", daysCount: 10, leaveType: "annual", status: "approved" });
      await db.insert(loanAccounts).values({ tenantId: tenants[i], employeeId: ids[i], openingBalanceDate: "01/10/2026", currentBalance: i ? 999 : 123.45 });
      await db.insert(attendanceRecords).values({ tenantId: tenants[i], employeeId: ids[i], clockType: "clock_in", approvalStatus: "approved", timestamp: new Date("2026-10-06T18:30:00Z"), photoUrl: "/test-fixture" });
    }
  });
  afterAll(async () => {
    for (const table of [attendanceRecords, leaveRequests, loanAccounts, employees]) {
      await db.delete(table).where(inArray(table.tenantId, tenants));
    }
    await db.delete(organizations).where(inArray(organizations.id, tenants));
    await pool.end();
  });
  it("reads real persisted staff, leave, attendance and debt without crossing organisations", async () => {
    const result = await getDashboardOverview(tenants[0], "2026-10-07");
    expect(result.staff.total).toBe(1);
    expect(result.staff.onLeave[0].name).toBe("Own organisation");
    expect(result.attendance.clockedInEmployees).toBe(1);
    expect(result.loans.outstandingTotal).toBe("123.45");
    expect(JSON.stringify(result)).not.toContain("Other organisation");
    expect((await getDashboardOverview(tenants[1], "2026-10-07")).loans.outstandingTotal).toBe("999.00");
  });
  it("itemises only this organisation's loan accounts with saved opening and deduction amounts", async () => {
    const result = await getLoansSummary(tenants[0]);
    expect(result.accountCount).toBe(1);
    expect(result.outstandingTotal).toBe("123.45");
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].name).toBe("Own organisation");
    expect(result.rows[0].jobRole).toBe("Cook");
    expect(result.rows[0].account).toMatchObject({ openingBalance: "0.00", monthlyDeduction: "0.00", currentBalance: "123.45" });
    expect(JSON.stringify(result)).not.toContain("Other organisation");
  });
});
