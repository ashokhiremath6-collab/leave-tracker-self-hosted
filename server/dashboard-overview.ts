import { and, eq, gte, lt } from "drizzle-orm";
import { householdDb as db } from "./household-db";
import { attendanceRecords, employees, leaveRequests, loanAccounts } from "@shared/schema";
import { indiaToday } from "@shared/household-expenses";
import { dashboardOverview } from "@shared/dashboard";

export async function getDashboardOverview(tenantId: string, today = indiaToday()) {
  const start = new Date(`${today}T00:00:00+05:30`);
  const end = new Date(start.getTime() + 86400000);
  const [staff, leaves, attendance, accounts] = await Promise.all([
    db.select({ id: employees.id, name: employees.name, jobRole: employees.jobRole, active: employees.active })
      .from(employees).where(eq(employees.tenantId, tenantId)),
    db.select().from(leaveRequests).where(eq(leaveRequests.tenantId, tenantId)),
    db.select({ employeeId: attendanceRecords.employeeId, clockType: attendanceRecords.clockType, approvalStatus: attendanceRecords.approvalStatus, timestamp: attendanceRecords.timestamp })
      .from(attendanceRecords).where(and(eq(attendanceRecords.tenantId, tenantId), gte(attendanceRecords.timestamp, start), lt(attendanceRecords.timestamp, end))),
    db.select({ employeeId: loanAccounts.employeeId, currentBalance: loanAccounts.currentBalance })
      .from(loanAccounts).where(eq(loanAccounts.tenantId, tenantId)),
  ]);
  return dashboardOverview(today, staff, leaves, attendance, accounts);
}
