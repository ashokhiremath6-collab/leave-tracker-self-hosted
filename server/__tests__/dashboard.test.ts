import { describe, expect, it } from "vitest";
import { dashboardOverview } from "../../shared/dashboard";

const staff = [
  { id: "a", name: "Nanny fixture", jobRole: "Nanny 1", active: true },
  { id: "b", name: "Cook fixture", jobRole: "Cook", active: true },
  { id: "c", name: "Former staff", jobRole: null, active: false },
];
const leave = { id: "leave", employeeId: "a", startDate: "01/10/2026", endDate: "10/10/2026", leaveType: "annual", status: "approved" };
describe("Combined dashboard calculations", () => {
  it("counts active approved leave once per employee and uses actual leave dates", () => {
    const result = dashboardOverview("2026-10-07", staff, [
      leave, { ...leave, id: "duplicate" }, { ...leave, id: "inactive", employeeId: "c" },
      { ...leave, id: "pending", employeeId: "b", status: "pending" },
      { ...leave, id: "rejected", employeeId: "b", status: "rejected" },
      { ...leave, id: "returned", employeeId: "b", actualEndDate: "06/10/2026" },
    ], [], []);
    expect(result.staff.total).toBe(3);
    expect(result.staff.active).toBe(2);
    expect(result.staff.onLeave).toHaveLength(1);
    expect(result.staff.onLeave[0].jobRole).toBe("Nanny 1");
    expect(result.staff.recentLeave).toHaveLength(5);
  });
  it("counts unique approved clock-ins within the India calendar day, not absence", () => {
    const record = { employeeId: "a", clockType: "clock_in", approvalStatus: "approved", timestamp: new Date("2026-10-06T18:30:00Z") };
    const result = dashboardOverview("2026-10-07", staff, [], [
      record, record, { ...record, clockType: "clock_out" },
      { ...record, employeeId: "b", approvalStatus: "pending" },
      { ...record, employeeId: "c" }, { ...record, timestamp: new Date("2026-10-07T18:30:00Z") },
    ], []);
    expect(result.attendance).toEqual({ clockedInEmployees: 1, pendingRecords: 1, recordCount: 4 });
  });
  it("sums positive debt including former staff, without offsetting another employee's credit", () => {
    const result = dashboardOverview("2026-10-07", staff, [], [], [
      { employeeId: "a", currentBalance: 100.10 }, { employeeId: "c", currentBalance: 20.20 },
      { employeeId: "b", currentBalance: -100 },
    ]);
    expect(result.loans.outstandingTotal).toBe("120.30");
    expect(result.loans.accountsWithBalance).toBe(2);
    expect(result.loans.topBalances[0].balance).toBe("100.10");
    expect(result.loans.topBalances[1].name).toBe("Former staff");
  });
  it("distinguishes empty data from invalid financial data", () => {
    expect(dashboardOverview("2026-10-07", [], [], [], []).loans.outstandingTotal).toBe("0.00");
    expect(() => dashboardOverview("2026-10-07", staff, [], [], [{ employeeId: "a", currentBalance: NaN }])).toThrow("Invalid outstanding");
  });
});
