import { parse } from "date-fns";

export const ANNUAL_LEAVE_ENTITLEMENT = 30;

const SETTLED_FISCAL_YEAR_CLOSING_BALANCES: Readonly<Record<string, number>> = {
  // Approved reset: Devendra Thakur's FY 2025-26 closing leave balance and excess leave set to 0
  "default-org-id:abc03707-af81-44dc-b365-0c75b4084b0c:2025": 0,
};

export function getSettledFiscalYearClosingBalance(
  tenantId: string,
  employeeId: string,
  fiscalYear: number,
): number | undefined {
  return SETTLED_FISCAL_YEAR_CLOSING_BALANCES[`${tenantId}:${employeeId}:${fiscalYear}`];
}

/**
 * Get the fiscal year for a given date
 * Fiscal year starts on April 1st
 * e.g., April 2025 - March 2026 = FY 2025
 * @param date - Date object or date string
 * @returns Fiscal year start year (e.g., 2025 for FY 2025-26)
 */
export function getFiscalYear(date: Date | string): number {
  const d = typeof date === 'string' ? new Date(date) : date;
  const month = d.getMonth(); // 0-indexed (0 = January, 3 = April)
  const year = d.getFullYear();
  
  // If month is January (0), February (1), or March (2), it belongs to previous fiscal year
  if (month < 3) {
    return year - 1;
  }
  return year;
}

/**
 * Get fiscal year from a date string in DD/MM/YYYY format
 */
export function getFiscalYearFromDateString(dateString: string): number {
  const parsed = parse(dateString, 'dd/MM/yyyy', new Date());
  return getFiscalYear(parsed);
}

/**
 * Get the date range for a fiscal year
 * @param fiscalYear - The fiscal year start (e.g., 2025 for FY 2025-26)
 * @returns Object with start and end dates
 */
export function getFiscalYearRange(fiscalYear: number): { start: Date; end: Date } {
  return {
    start: new Date(fiscalYear, 3, 1), // April 1st
    end: new Date(fiscalYear + 1, 2, 31) // March 31st next year
  };
}

/**
 * Format fiscal year for display
 * @param fiscalYear - The fiscal year start (e.g., 2025)
 * @returns Formatted string like "FY 2025-26"
 */
export function formatFiscalYear(fiscalYear: number): string {
  const endYearShort = (fiscalYear + 1).toString().slice(-2);
  return `FY ${fiscalYear}-${endYearShort}`;
}

/**
 * Get current fiscal year
 */
export function getCurrentFiscalYear(): number {
  return getFiscalYear(new Date());
}

/**
 * Calculate leave days excluding Sundays
 * @param startDate - Start date in DD/MM/YYYY format
 * @param endDate - End date in DD/MM/YYYY format
 * @returns Number of working days (excluding Sundays)
 */
export function calculateLeaveDays(startDate: string, endDate: string): number {
  const start = parse(startDate, 'dd/MM/yyyy', new Date());
  const end = parse(endDate, 'dd/MM/yyyy', new Date());
  
  // Ensure startDate is before endDate
  const startTime = Math.min(start.getTime(), end.getTime());
  const endTime = Math.max(start.getTime(), end.getTime());
  
  let workingDays = 0;
  const currentDate = new Date(startTime);
  const endDateNormalized = new Date(endTime);
  
  // Loop through each day from start to end (inclusive)
  while (currentDate <= endDateNormalized) {
    // If it's not a Sunday (getDay() === 0), count it as a working day
    if (currentDate.getDay() !== 0) {
      workingDays++;
    }
    // Move to next day
    currentDate.setDate(currentDate.getDate() + 1);
  }
  
  return workingDays;
}

/**
 * Calculate salary deduction for excess leave
 * @param monthlySalary - Employee's gross monthly salary
 * @param excessDays - Number of excess leave days
 * @returns Deduction amount in INR
 */
export function calculateSalaryDeduction(monthlySalary: number, excessDays: number): number {
  const dailySalary = monthlySalary / 26; // 26 working days per month
  return excessDays * dailySalary;
}

/**
 * Calculate leave balance and deductions
 * @param approvedLeaveDays - Total approved leave days (excluding Sundays)
 * @param monthlySalary - Employee's gross monthly salary
 * @returns Leave balance calculations
 */
export function calculateLeaveBalance(approvedLeaveDays: number, monthlySalary: number) {
  const allowableLeave = 30; // Fixed at 30 days
  const remainingLeave = Math.max(0, allowableLeave - approvedLeaveDays);
  const excessLeave = Math.max(0, approvedLeaveDays - allowableLeave);
  const dailySalary = monthlySalary / 26;
  const deductionAmount = calculateSalaryDeduction(monthlySalary, excessLeave);
  
  return {
    allowableLeave,
    usedLeave: approvedLeaveDays,
    remainingLeave,
    excessLeave,
    deductionAmount,
    dailySalary,
  };
}