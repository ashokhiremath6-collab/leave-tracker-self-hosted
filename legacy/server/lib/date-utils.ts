// Server-side date utilities
export function parseDate(dateStr: string): Date | null {
  try {
    // Parse DD/MM/YYYY format
    const parts = dateStr.split('/');
    if (parts.length !== 3) return null;
    
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1; // Month is 0-based in JavaScript Date
    const year = parseInt(parts[2], 10);
    
    // Validate ranges
    if (day < 1 || day > 31 || month < 0 || month > 11 || year < 1900 || year > 2100) {
      return null;
    }
    
    const date = new Date(year, month, day);
    return date;
  } catch {
    return null;
  }
}

export function formatDate(date: Date): string {
  const day = date.getDate().toString().padStart(2, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const year = date.getFullYear();
  
  return `${day}/${month}/${year}`;
}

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