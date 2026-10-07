import { eq } from "drizzle-orm";
import { householdDb as db } from "./household-db";
import { employees, loanAccounts } from "@shared/schema";
import { loansSummary } from "@shared/loans-summary";

export async function getLoansSummary(tenantId: string) {
  const [staff, accounts] = await Promise.all([
    db.select({ id: employees.id, name: employees.name, jobRole: employees.jobRole, active: employees.active })
      .from(employees).where(eq(employees.tenantId, tenantId)),
    db.select().from(loanAccounts).where(eq(loanAccounts.tenantId, tenantId)),
  ]);
  return loansSummary(staff, accounts);
}
