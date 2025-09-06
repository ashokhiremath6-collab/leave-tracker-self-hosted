import { parseDate } from './date-utils';

export function calculateLeaveDays(startDate: Date, endDate: Date): number {
  // Inclusive counting: start date to end date inclusive
  const diffTime = Math.abs(endDate.getTime() - startDate.getTime());
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
  return diffDays;
}

export function calculateLeaveDaysFromStrings(startDateStr: string, endDateStr: string): number {
  const startDate = parseDate(startDateStr);
  const endDate = parseDate(endDateStr);
  
  if (!startDate || !endDate) return 0;
  
  return calculateLeaveDays(startDate, endDate);
}

export function calculateLeaveStats(leaveRecords: Array<{ daysCount: number }>) {
  const totalDays = leaveRecords.reduce((sum, record) => sum + record.daysCount, 0);
  const excessDays = Math.max(0, totalDays - 30);
  const isWithinLimit = totalDays <= 30;
  
  return {
    totalDays,
    excessDays,
    isWithinLimit,
    remainingDays: Math.max(0, 30 - totalDays),
  };
}

export function calculateSalaryDeduction(grossMonthlySalary: number, excessDays: number): number {
  if (excessDays <= 0) return 0;
  // Calculate daily salary based on 26 working days per month
  const dailySalary = grossMonthlySalary / 26;
  return dailySalary * excessDays;
}
