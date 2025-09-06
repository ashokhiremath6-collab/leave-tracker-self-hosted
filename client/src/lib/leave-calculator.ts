import { parseDate } from './date-utils';

export function calculateLeaveDays(startDate: Date, endDate: Date): number {
  // Ensure startDate is before endDate
  const start = new Date(Math.min(startDate.getTime(), endDate.getTime()));
  const end = new Date(Math.max(startDate.getTime(), endDate.getTime()));
  
  let workingDays = 0;
  const currentDate = new Date(start);
  
  // Loop through each day from start to end (inclusive)
  while (currentDate <= end) {
    // If it's not a Sunday (getDay() === 0), count it as a working day
    if (currentDate.getDay() !== 0) {
      workingDays++;
    }
    // Move to next day
    currentDate.setDate(currentDate.getDate() + 1);
  }
  
  return workingDays;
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
