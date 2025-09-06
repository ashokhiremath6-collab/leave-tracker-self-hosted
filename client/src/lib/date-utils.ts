// Date utilities for Asia/Kolkata timezone and DD-MMM-YYYY format

export function parseDate(dateStr: string): Date | null {
  try {
    // Parse DD-MMM-YYYY format
    const parts = dateStr.split('-');
    if (parts.length !== 3) return null;
    
    const day = parseInt(parts[0], 10);
    const monthStr = parts[1];
    const year = parseInt(parts[2], 10);
    
    const monthMap: { [key: string]: number } = {
      'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5,
      'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11
    };
    
    const month = monthMap[monthStr];
    if (month === undefined) return null;
    
    const date = new Date(year, month, day);
    return date;
  } catch {
    return null;
  }
}

export function formatDate(date: Date): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  
  const day = date.getDate().toString().padStart(2, '0');
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  
  return `${day}-${month}-${year}`;
}

export function formatDateForInput(dateStr: string): string {
  // Convert DD-MMM-YYYY to YYYY-MM-DD for HTML date input
  const date = parseDate(dateStr);
  if (!date) return '';
  
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');
  
  return `${year}-${month}-${day}`;
}

export function formatInputDate(inputDate: string): string {
  // Convert YYYY-MM-DD to DD-MMM-YYYY
  try {
    const date = new Date(inputDate);
    return formatDate(date);
  } catch {
    return '';
  }
}

export function getCurrentDate(): string {
  const now = new Date();
  // Adjust for Asia/Kolkata timezone
  const indiaTime = new Date(now.getTime() + (5.5 * 60 * 60 * 1000));
  return formatDate(indiaTime);
}

export function isDateInRange(checkDate: string, startDate: string, endDate: string): boolean {
  const check = parseDate(checkDate);
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  
  if (!check || !start || !end) return false;
  
  return check >= start && check <= end;
}
