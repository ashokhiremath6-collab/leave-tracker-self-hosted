import { parse } from "date-fns";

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