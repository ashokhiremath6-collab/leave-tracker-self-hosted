import { fromPaisa, legacyDate, toPaisa } from "./household-expenses";

export interface DashboardPerson {
  employeeId: string;
  name: string;
  jobRole: string | null;
}
export interface DashboardLeave extends DashboardPerson {
  id: string;
  startDate: string;
  endDate: string;
  leaveType: string;
  status: string;
}
export interface DashboardOverview {
  today: string;
  staff: { total: number; active: number; onLeave: DashboardLeave[]; recentLeave: DashboardLeave[] };
  attendance: { clockedInEmployees: number; pendingRecords: number; recordCount: number };
  loans: { outstandingTotal: string; accountsWithBalance: number; topBalances: (DashboardPerson & { balance: string })[] };
}

type Staff = { id: string; name: string; jobRole?: string | null; active: boolean };
type Leave = { id: string; employeeId: string; startDate: string; endDate: string; actualEndDate?: string | null; leaveType: string; status: string };
type Attendance = { employeeId: string; clockType: string; approvalStatus: string; timestamp: Date };
type Account = { employeeId: string; currentBalance: number };

export function dashboardOverview(today: string, employees: Staff[], leaves: Leave[], attendance: Attendance[], accounts: Account[]): DashboardOverview {
  const people = new Map(employees.map(employee => [employee.id, employee]));
  const person = (id: string): DashboardPerson => ({
    employeeId: id, name: people.get(id)?.name || "Employee details unavailable", jobRole: people.get(id)?.jobRole || null,
  });
  const dayStart = new Date(`${today}T00:00:00+05:30`);
  const dayEnd = new Date(dayStart.getTime() + 86400000);
  const todayRecords = attendance.filter(record => record.timestamp >= dayStart && record.timestamp < dayEnd && people.get(record.employeeId)?.active);
  const datedLeaves = leaves.flatMap(leave => {
    const startDate = legacyDate(leave.startDate);
    const endDate = legacyDate(leave.actualEndDate || leave.endDate);
    if (!startDate || !endDate || startDate > endDate || !people.has(leave.employeeId)) return [];
    return [{ ...person(leave.employeeId), id: leave.id, startDate, endDate, leaveType: leave.leaveType, status: leave.status }];
  }).sort((a, b) => b.startDate.localeCompare(a.startDate) || a.name.localeCompare(b.name));
  const onLeave = Array.from(new Map(datedLeaves.filter(leave =>
    leave.status === "approved" && people.get(leave.employeeId)?.active && leave.startDate <= today && leave.endDate >= today,
  ).map(leave => [leave.employeeId, leave])).values());
  const balances = accounts.map(account => {
    if (!Number.isFinite(account.currentBalance)) throw new Error("Invalid outstanding loan balance");
    const balance = account.currentBalance > 0 ? toPaisa(account.currentBalance.toFixed(2)) : BigInt(0);
    return { ...person(account.employeeId), amount: balance };
  }).filter(account => account.amount > BigInt(0)).sort((a, b) => a.amount > b.amount ? -1 : a.amount < b.amount ? 1 : a.name.localeCompare(b.name));
  return {
    today,
    staff: { total: employees.length, active: employees.filter(employee => employee.active).length, onLeave, recentLeave: datedLeaves.slice(0, 5) },
    attendance: {
      clockedInEmployees: new Set(todayRecords.filter(record => record.clockType === "clock_in" && record.approvalStatus === "approved").map(record => record.employeeId)).size,
      pendingRecords: todayRecords.filter(record => record.approvalStatus === "pending").length,
      recordCount: todayRecords.length,
    },
    loans: {
      outstandingTotal: fromPaisa(balances.reduce((total, account) => total + account.amount, BigInt(0))),
      accountsWithBalance: balances.length,
      topBalances: balances.slice(0, 5).map(({ amount, ...account }) => ({ ...account, balance: fromPaisa(amount) })),
    },
  };
}
