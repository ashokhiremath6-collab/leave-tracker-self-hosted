// Date utilities for Asia/Kolkata timezone and DD/MM/YYYY format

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

export function formatDateForInput(dateStr: string): string {
  // Convert DD/MM/YYYY to YYYY-MM-DD for HTML date input
  const date = parseDate(dateStr);
  if (!date) return '';
  
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');
  
  return `${year}-${month}-${day}`;
}

export function formatInputDate(inputDate: string): string {
  // Convert YYYY-MM-DD to DD/MM/YYYY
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