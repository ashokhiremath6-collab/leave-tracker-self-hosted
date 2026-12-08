import { describe, expect, it, vi } from "vitest";
import { DatabaseStorage } from "../storage";

const TENANT_ID = "default-org-id";
const DEVENDRA_ID = "abc03707-af81-44dc-b365-0c75b4084b0c";
const OTHER_EMPLOYEE_ID = "other-employee-id";

function makeLeaveFixture(employeeId: string) {
  return [
    {
      id: "l1",
      tenantId: TENANT_ID,
      employeeId,
      year: 2025,
      startDate: "10/09/2025",
      endDate: "14/09/2025",
      daysCount: 4,
      leaveType: "sick",
      status: "approved",
      overstayPenaltyDays: 0,
      intimationPenaltyDays: 0,
    },
    {
      id: "l2",
      tenantId: TENANT_ID,
      employeeId,
      year: 2025,
      startDate: "16/10/2025",
      endDate: "17/12/2025",
      daysCount: 54,
      leaveType: "annual",
      status: "approved",
      overstayPenaltyDays: 0,
      intimationPenaltyDays: 0,
    },
    {
      id: "l3",
      tenantId: TENANT_ID,
      employeeId,
      year: 2025,
      startDate: "02/02/2026",
      endDate: "02/02/2026",
      daysCount: 1,
      leaveType: "annual",
      status: "approved",
      overstayPenaltyDays: 0,
      intimationPenaltyDays: 0,
    },
    {
      id: "l4",
      tenantId: TENANT_ID,
      employeeId,
      year: 2025,
      startDate: "19/02/2026",
      endDate: "20/02/2026",
      daysCount: 2,
      leaveType: "annual",
      status: "approved",
      overstayPenaltyDays: 0,
      intimationPenaltyDays: 0,
    },
    {
      id: "l5",
      tenantId: TENANT_ID,
      employeeId,
      year: 2026,
      startDate: "05/11/2026",
      endDate: "05/12/2026",
      daysCount: 27,
      leaveType: "annual",
      status: "approved",
      overstayPenaltyDays: 0,
      intimationPenaltyDays: 0,
    },
  ];
}

function makeAbsenceFixture(employeeId: string) {
  return [
    {
      id: "a1",
      tenantId: TENANT_ID,
      employeeId,
      date: "02/02/2026",
      absenceType: "without_intimation",
    },
  ];
}

function createMockedStorage(employeeId: string) {
  const storage = new DatabaseStorage();
  vi.spyOn(storage, "getEmployee").mockResolvedValue({
    id: employeeId,
    tenantId: TENANT_ID,
    name: employeeId === DEVENDRA_ID ? "Devendra Thakur" : "Other Employee",
    grossMonthlySalary: 32000,
    joinDate: "2000-01-01",
    active: true,
  } as any);
  vi.spyOn(storage, "getLeaveRequestsByEmployee").mockResolvedValue(
    makeLeaveFixture(employeeId) as any,
  );
  vi.spyOn(storage, "getAbsenceRecordsByEmployee").mockResolvedValue(
    makeAbsenceFixture(employeeId) as any,
  );
  return storage;
}

describe("FY 2025-26 leave balance reset for Devendra Thakur", () => {
  it("sets Devendra Thakur's FY 2025-26 remaining balance, excess leave, and deduction to 0 while preserving history", async () => {
    const storage = createMockedStorage(DEVENDRA_ID);
    const fy2025 = await storage.getEmployeeLeaveBalance(DEVENDRA_ID, TENANT_ID, 2025);

    expect(fy2025.fiscalYear).toBe(2025);
    expect(fy2025.usedLeave).toBe(63);
    expect(fy2025.remainingLeave).toBe(0);
    expect(fy2025.excessLeave).toBe(0);
    expect(fy2025.deductionAmount).toBe(0);
  });

  it("carries 0 forward from FY 2025-26 into FY 2026-27 for Devendra Thakur", async () => {
    const storage = createMockedStorage(DEVENDRA_ID);
    const fy2026 = await storage.getEmployeeLeaveBalance(DEVENDRA_ID, TENANT_ID, 2026);

    expect(fy2026.fiscalYear).toBe(2026);
    expect(fy2026.carryForward).toBe(0);
    expect(fy2026.allowableLeave).toBe(30);
    expect(fy2026.usedLeave).toBe(27);
    expect(fy2026.remainingLeave).toBe(3);
    expect(fy2026.excessLeave).toBe(0);
    expect(fy2026.deductionAmount).toBe(0);
  });

  it("does not alter leave balance calculations for other employees", async () => {
    const storage = createMockedStorage(OTHER_EMPLOYEE_ID);
    const fy2025 = await storage.getEmployeeLeaveBalance(OTHER_EMPLOYEE_ID, TENANT_ID, 2025);
    const fy2026 = await storage.getEmployeeLeaveBalance(OTHER_EMPLOYEE_ID, TENANT_ID, 2026);

    expect(fy2025.remainingLeave).toBe(-33);
    expect(fy2025.excessLeave).toBe(33);
    expect(fy2026.carryForward).toBe(-33);
    expect(fy2026.allowableLeave).toBe(-3);
    expect(fy2026.remainingLeave).toBe(-30);
    expect(fy2026.excessLeave).toBe(30);
  });
});
