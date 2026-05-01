import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "../hooks/useAuth";
import { Clock, MapPin, Camera, Loader2, LogIn, LogOut, X, ArrowLeft, ChevronLeft, ChevronRight, Edit } from "lucide-react";
import { Link } from "wouter";
import { useTenant } from "../contexts/TenantContext";
import heic2any from "heic2any";
import { apiRequest, queryClient } from "../lib/queryClient";

interface AttendanceRecord {
  id: string;
  tenantId: string;
  employeeId: string;
  clockType: 'clock_in' | 'clock_out';
  photoUrl: string;
  latitude: number | null;
  longitude: number | null;
  timestamp: string;
  notes: string | null;
  createdAt: string;
}

interface Employee {
  id: string;
  name: string;
  email: string;
}

function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  const day = String(date.getDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}-${month}-${year} ${hours}:${minutes}`;
}

function formatDate(isoString: string): string {
  const date = new Date(isoString);
  const day = String(date.getDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

function formatTime(isoString: string): string {
  const date = new Date(isoString);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

function getMonthYear(isoString: string): { month: number; year: number } {
  const date = new Date(isoString);
  return { month: date.getMonth(), year: date.getFullYear() };
}

function getMonthName(month: number): string {
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return months[month];
}

export default function AttendanceHistory() {
  const { user } = useAuth();
  const { tenantPath } = useTenant();
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  
  const [selectedMonth, setSelectedMonth] = useState(currentMonth === 0 ? 11 : currentMonth - 1);
  const [selectedYear, setSelectedYear] = useState(currentMonth === 0 ? currentYear - 1 : currentYear);
  
  const [viewingPhoto, setViewingPhoto] = useState<{ url: string; latitude: number | null; longitude: number | null; timestamp: string } | null>(null);
  const [convertedPhotoUrl, setConvertedPhotoUrl] = useState<string | null>(null);
  const [isConvertingPhoto, setIsConvertingPhoto] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("all");
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [editNotes, setEditNotes] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");

  const [addingRecord, setAddingRecord] = useState<{ employeeId: string; clockType: 'clock_in' | 'clock_out'; baseTimestamp: string } | null>(null);
  const [addDate, setAddDate] = useState("");
  const [addTime, setAddTime] = useState("");

  const createRecordMutation = useMutation({
    mutationFn: async ({ employeeId, clockType, timestamp }: { employeeId: string; clockType: string; timestamp: string }) => {
      return apiRequest('/api/attendance', { method: 'POST', body: JSON.stringify({ employeeId, clockType, customTimestamp: timestamp }) });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/attendance'] });
      queryClient.invalidateQueries({ queryKey: ['/api/attendance/my'] });
      setAddingRecord(null);
      setAddDate("");
      setAddTime("");
    },
    onError: (error: Error) => {
      alert(`Failed to add record: ${error.message}`);
    },
  });

  const updateRecordMutation = useMutation({
    mutationFn: async ({ id, notes, timestamp }: { id: string; notes: string; timestamp?: string }) => {
      const body: Record<string, string> = { notes };
      if (timestamp) body.timestamp = timestamp;
      return apiRequest(`/api/attendance/${id}`, { method: 'PUT', body: JSON.stringify(body) });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/attendance'] });
      queryClient.invalidateQueries({ queryKey: ['/api/attendance/my'] });
      setEditingRecord(null);
      setEditNotes("");
      setEditDate("");
      setEditTime("");
    },
  });

  const { data: myRecords = [], isLoading: myRecordsLoading } = useQuery<AttendanceRecord[]>({
    queryKey: ['/api/attendance/my'],
    enabled: !isAdmin,
  });

  const { data: allRecords = [], isLoading: allRecordsLoading } = useQuery<AttendanceRecord[]>({
    queryKey: ['/api/attendance'],
    enabled: isAdmin,
  });

  const { data: employees = [] } = useQuery<Employee[]>({
    queryKey: ['/api/employees'],
    enabled: isAdmin,
  });

  const records = isAdmin ? allRecords : myRecords;
  const isLoading = isAdmin ? allRecordsLoading : myRecordsLoading;

  // Filter by selected employee (admin only)
  const employeeFilteredRecords = useMemo(() => {
    if (!isAdmin || selectedEmployeeId === "all") {
      return records;
    }
    return records.filter(record => record.employeeId === selectedEmployeeId);
  }, [records, isAdmin, selectedEmployeeId]);

  const filteredRecords = useMemo(() => {
    return employeeFilteredRecords.filter(record => {
      const date = new Date(record.timestamp);
      let { month, year } = getMonthYear(record.timestamp);
      // Cross-midnight: clock-outs before 6 AM belong to the previous work day
      if (record.clockType === 'clock_out' && date.getHours() < 6) {
        const prevDay = new Date(date.getTime() - 24 * 60 * 60 * 1000);
        month = prevDay.getMonth();
        year = prevDay.getFullYear();
      }
      return month === selectedMonth && year === selectedYear;
    });
  }, [employeeFilteredRecords, selectedMonth, selectedYear]);

  // Calculate detailed daily attendance with clock in/out times and hours worked
  const dailyAttendance = useMemo(() => {
    const dailyMap: { [date: string]: { clockIn: string | null; clockOut: string | null; clockInRecord: AttendanceRecord | null; clockOutRecord: AttendanceRecord | null } } = {};
    
    filteredRecords.forEach(record => {
      const dateKey = formatDate(record.timestamp);
      if (!dailyMap[dateKey]) {
        dailyMap[dateKey] = { clockIn: null, clockOut: null, clockInRecord: null, clockOutRecord: null };
      }
      
      if (record.clockType === 'clock_in') {
        // Use earliest clock in
        if (!dailyMap[dateKey].clockIn || record.timestamp < dailyMap[dateKey].clockInRecord!.timestamp) {
          dailyMap[dateKey].clockIn = formatTime(record.timestamp);
          dailyMap[dateKey].clockInRecord = record;
        }
      } else {
        // Use latest clock out
        if (!dailyMap[dateKey].clockOut || record.timestamp > dailyMap[dateKey].clockOutRecord!.timestamp) {
          dailyMap[dateKey].clockOut = formatTime(record.timestamp);
          dailyMap[dateKey].clockOutRecord = record;
        }
      }
    });
    
    // Convert to array and calculate hours worked
    return Object.entries(dailyMap)
      .map(([date, data]) => {
        let hoursWorked = null;
        if (data.clockInRecord && data.clockOutRecord) {
          const inTime = new Date(data.clockInRecord.timestamp);
          const outTime = new Date(data.clockOutRecord.timestamp);
          const diffMs = outTime.getTime() - inTime.getTime();
          if (diffMs > 0) {
            const hours = Math.floor(diffMs / (1000 * 60 * 60));
            const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
            hoursWorked = `${hours}h ${minutes}m`;
          }
        }
        return {
          date,
          clockIn: data.clockIn,
          clockOut: data.clockOut,
          hoursWorked,
          clockInRecord: data.clockInRecord,
          clockOutRecord: data.clockOutRecord,
        };
      })
      .sort((a, b) => {
        // Sort by date descending (most recent first)
        const dateA = a.clockInRecord?.timestamp || a.clockOutRecord?.timestamp || '';
        const dateB = b.clockInRecord?.timestamp || b.clockOutRecord?.timestamp || '';
        return dateB.localeCompare(dateA);
      });
  }, [filteredRecords]);

  // Generate all dates for the selected month with attendance status
  const monthlyCalendar = useMemo(() => {
    const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    const presentDatesSet = new Set(filteredRecords.map(r => {
      const date = new Date(r.timestamp);
      return date.getDate();
    }));
    
    const days: { date: number; dayName: string; fullDate: string; status: 'present' | 'absent' | 'holiday' | 'no_data'; isSunday: boolean }[] = [];
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    
    // Go-live date: February 1st, 2026 - before this date, show "No Data" instead of "Absent"
    const goLiveDate = new Date(2026, 1, 1); // Feb 1, 2026
    
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(selectedYear, selectedMonth, day);
      const dayOfWeek = date.getDay();
      const isSunday = dayOfWeek === 0;
      const isPresent = presentDatesSet.has(day);
      const isBeforeGoLive = date < goLiveDate;
      
      let status: 'present' | 'absent' | 'holiday' | 'no_data';
      if (isSunday) {
        status = 'holiday';
      } else if (isPresent) {
        status = 'present';
      } else if (isBeforeGoLive) {
        status = 'no_data';
      } else {
        status = 'absent';
      }
      
      days.push({
        date: day,
        dayName: dayNames[dayOfWeek],
        fullDate: `${String(day).padStart(2, '0')}-${months[selectedMonth]}-${selectedYear}`,
        status,
        isSunday,
      });
    }
    
    return days;
  }, [selectedYear, selectedMonth, filteredRecords]);

  const monthlySummary = useMemo(() => {
    const clockIns = filteredRecords.filter(r => r.clockType === 'clock_in').length;
    const clockOuts = filteredRecords.filter(r => r.clockType === 'clock_out').length;
    const uniqueDays = new Set(filteredRecords.map(r => formatDate(r.timestamp))).size;
    
    // Calculate working days, holidays, present, absent, no_data
    const totalDays = monthlyCalendar.length;
    const weeklyHolidays = monthlyCalendar.filter(d => d.isSunday).length;
    const workingDays = totalDays - weeklyHolidays;
    const daysPresent = monthlyCalendar.filter(d => d.status === 'present').length;
    const daysAbsent = monthlyCalendar.filter(d => d.status === 'absent').length;
    const daysNoData = monthlyCalendar.filter(d => d.status === 'no_data').length;
    
    return { 
      clockIns, 
      clockOuts, 
      daysPresent: uniqueDays,
      totalDays,
      workingDays,
      weeklyHolidays,
      presentDays: daysPresent,
      absentDays: daysAbsent,
      noDataDays: daysNoData,
    };
  }, [filteredRecords, monthlyCalendar]);

  const availableMonths = useMemo(() => {
    const monthsSet = new Set<string>();
    records.forEach(record => {
      const { month, year } = getMonthYear(record.timestamp);
      if (!(month === currentMonth && year === currentYear)) {
        monthsSet.add(`${year}-${month}`);
      }
    });
    return Array.from(monthsSet)
      .map(key => {
        const [year, month] = key.split('-').map(Number);
        return { month, year };
      })
      .sort((a, b) => b.year - a.year || b.month - a.month);
  }, [records, currentMonth, currentYear]);

  const getEmployeeName = (employeeId: string): string => {
    const emp = employees.find(e => e.id === employeeId);
    return emp ? emp.name : "Unknown";
  };

  const handleViewPhoto = async (url: string, lat: number | null, lng: number | null, timestamp: string) => {
    setViewingPhoto({ url, latitude: lat, longitude: lng, timestamp });
    setConvertedPhotoUrl(null);
    setIsConvertingPhoto(true);
    
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      
      if (blob.type === 'image/heic' || blob.type === 'image/heif' || url.toLowerCase().includes('.heic')) {
        const convertedBlob = await heic2any({
          blob,
          toType: 'image/jpeg',
          quality: 0.85
        });
        const resultBlob = Array.isArray(convertedBlob) ? convertedBlob[0] : convertedBlob;
        const objectUrl = URL.createObjectURL(resultBlob);
        setConvertedPhotoUrl(objectUrl);
      } else {
        const objectUrl = URL.createObjectURL(blob);
        setConvertedPhotoUrl(objectUrl);
      }
    } catch (error) {
      console.error('Error loading/converting image:', error);
      setConvertedPhotoUrl(url);
    } finally {
      setIsConvertingPhoto(false);
    }
  };

  const handleClosePhoto = () => {
    if (convertedPhotoUrl && convertedPhotoUrl.startsWith('blob:')) {
      URL.revokeObjectURL(convertedPhotoUrl);
    }
    setViewingPhoto(null);
    setConvertedPhotoUrl(null);
  };

  const navigateMonth = (direction: 'prev' | 'next') => {
    if (direction === 'prev') {
      if (selectedMonth === 0) {
        setSelectedMonth(11);
        setSelectedYear(selectedYear - 1);
      } else {
        setSelectedMonth(selectedMonth - 1);
      }
    } else {
      if (selectedMonth === 11) {
        setSelectedMonth(0);
        setSelectedYear(selectedYear + 1);
      } else {
        setSelectedMonth(selectedMonth + 1);
      }
    }
  };

  const isCurrentMonthSelected = selectedMonth === currentMonth && selectedYear === currentYear;

  const groupRecordsByDate = (records: AttendanceRecord[]) => {
    const groups: { [key: string]: AttendanceRecord[] } = {};
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    records.forEach(record => {
      let date = new Date(record.timestamp);
      // Cross-midnight: clock-outs before 6 AM IST belong to the previous work day
      if (record.clockType === 'clock_out' && date.getHours() < 6) {
        date = new Date(date.getTime() - 24 * 60 * 60 * 1000);
      }
      const dateKey = `${String(date.getDate()).padStart(2, '0')}-${months[date.getMonth()]}-${date.getFullYear()}`;
      if (!groups[dateKey]) {
        groups[dateKey] = [];
      }
      groups[dateKey].push(record);
    });
    return groups;
  };

  if (isLoading) {
    return <div className="text-center py-8">Loading...</div>;
  }

  const groupedRecords = groupRecordsByDate(filteredRecords);

  return (
    <div className="space-y-6 px-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href={tenantPath("/attendance")}
            className="p-2 hover:bg-gray-100 rounded-lg"
          >
            <ArrowLeft className="h-5 w-5 text-gray-600" />
          </Link>
          <Clock className="h-8 w-8 text-blue-600" />
          <h1 className="text-2xl font-bold text-gray-900">Attendance History</h1>
        </div>
      </div>

      {/* Employee Filter (Admin only) */}
      {isAdmin && (
        <div className="bg-white rounded-lg shadow p-4">
          <label htmlFor="employee-filter" className="block text-sm font-medium text-gray-700 mb-2">
            Filter by Employee
          </label>
          <select
            id="employee-filter"
            value={selectedEmployeeId}
            onChange={(e) => setSelectedEmployeeId(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="all">All Employees</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>{emp.name}</option>
            ))}
          </select>
        </div>
      )}

      <div className="bg-white rounded-lg shadow p-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigateMonth('prev')}
            className="p-2 hover:bg-gray-100 rounded-lg"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h2 className="text-lg font-semibold">
            {getMonthName(selectedMonth)} {selectedYear}
          </h2>
          <button
            onClick={() => navigateMonth('next')}
            disabled={isCurrentMonthSelected}
            className="p-2 hover:bg-gray-100 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>

      {isCurrentMonthSelected && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-amber-700 text-center">
          Current month data is shown on the main Attendance page.
          <Link href={tenantPath("/attendance")} className="ml-2 underline font-medium">
            Go back
          </Link>
        </div>
      )}

      {!isCurrentMonthSelected && (
        <>
          {/* Employee Summary */}
          <div className="bg-gray-100 rounded-lg p-6">
            <h3 className="text-sm font-medium text-gray-600 mb-3">
              {getMonthName(selectedMonth)} {selectedYear} Summary
              {isAdmin && selectedEmployeeId !== "all" && (
                <span className="ml-2">- {employees.find(e => e.id === selectedEmployeeId)?.name}</span>
              )}
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white rounded-lg p-4 text-center shadow-sm">
                <div className="text-2xl font-bold text-gray-900">{monthlySummary.workingDays}</div>
                <div className="text-sm text-gray-500">Working Days</div>
              </div>
              <div className="bg-white rounded-lg p-4 text-center shadow-sm">
                <div className="text-2xl font-bold text-green-600">{monthlySummary.presentDays}</div>
                <div className="text-sm text-gray-500">Days Attended</div>
              </div>
              <div className="bg-white rounded-lg p-4 text-center shadow-sm">
                <div className="text-2xl font-bold text-red-600">{monthlySummary.absentDays}</div>
                <div className="text-sm text-gray-500">Days Absent</div>
              </div>
              {monthlySummary.noDataDays > 0 && (
                <div className="bg-white rounded-lg p-4 text-center shadow-sm">
                  <div className="text-2xl font-bold text-gray-500">{monthlySummary.noDataDays}</div>
                  <div className="text-sm text-gray-500">No Data</div>
                </div>
              )}
              <div className="bg-white rounded-lg p-4 text-center shadow-sm">
                <div className="text-2xl font-bold text-blue-600">{monthlySummary.weeklyHolidays}</div>
                <div className="text-sm text-gray-500">Weekly Holidays</div>
              </div>
            </div>
          </div>

          {/* Monthly Calendar Table */}
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="px-6 py-4 border-b">
              <h3 className="text-lg font-semibold text-gray-900">
                {getMonthName(selectedMonth)} {selectedYear} - Daily Breakdown
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Day</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {monthlyCalendar.map((day, index) => (
                    <tr key={index} className={`hover:bg-gray-50 ${day.isSunday ? 'bg-blue-50' : ''}`}>
                      <td className="px-6 py-3 whitespace-nowrap text-sm font-medium text-gray-900">{day.fullDate}</td>
                      <td className="px-6 py-3 whitespace-nowrap text-sm text-gray-700">{day.dayName}</td>
                      <td className="px-6 py-3 whitespace-nowrap text-sm">
                        {day.status === 'present' ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                            Present
                          </span>
                        ) : day.status === 'holiday' ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                            Holiday
                          </span>
                        ) : day.status === 'no_data' ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
                            No Data
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                            Absent
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold mb-4">
              {isAdmin 
                ? selectedEmployeeId === "all"
                  ? `All Records - ${getMonthName(selectedMonth)} ${selectedYear}`
                  : `${employees.find(e => e.id === selectedEmployeeId)?.name || 'Employee'} - ${getMonthName(selectedMonth)} ${selectedYear}`
                : `My Records - ${getMonthName(selectedMonth)} ${selectedYear}`}
            </h2>
            
            {Object.keys(groupedRecords).length === 0 ? (
              <p className="text-gray-500 text-center py-8">No attendance records for this month</p>
            ) : (
              <div className="space-y-6">
                {Object.entries(groupedRecords).map(([date, dateRecords]) => {
                  const clockInRec = dateRecords.find(r => r.clockType === 'clock_in');
                  const clockOutRec = dateRecords.find(r => r.clockType === 'clock_out');
                  const hasClockIn = !!clockInRec;
                  const hasClockOut = !!clockOutRec;
                  const employeeIdForDate = (clockInRec || clockOutRec)?.employeeId || "";
                  const baseTs = (clockInRec || clockOutRec)?.timestamp || "";
                  const showAddOut = isAdmin && hasClockIn && !hasClockOut;
                  const showAddIn = isAdmin && hasClockOut && !hasClockIn;
                  return (
                  <div key={date} className="border rounded-lg overflow-hidden">
                    <div className="bg-gray-50 px-4 py-2 flex items-center justify-between">
                      <span className="font-medium text-gray-700">{date}</span>
                      {(showAddOut || showAddIn) && (
                        <button
                          onClick={() => {
                            const IST = new Date(new Date(baseTs).getTime() + 5.5 * 60 * 60 * 1000);
                            const computedDate = IST.toISOString().split('T')[0];
                            setAddingRecord({ employeeId: employeeIdForDate, clockType: showAddOut ? 'clock_out' : 'clock_in', baseTimestamp: baseTs });
                            setAddDate(computedDate);
                            setAddTime("");
                          }}
                          className="flex items-center gap-1 text-xs px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded hover:bg-blue-100"
                        >
                          <LogOut className="h-3 w-3" />
                          Add {showAddOut ? 'Clock Out' : 'Clock In'}
                        </button>
                      )}
                    </div>
                    <div className="divide-y">
                      {dateRecords.map((record) => (
                        <div key={record.id} className="px-4 py-3 flex items-center justify-between">
                          <div className="flex items-center gap-4">
                            <button
                              onClick={() => record.photoUrl ? handleViewPhoto(record.photoUrl, record.latitude, record.longitude, record.timestamp) : undefined}
                              className="h-12 w-12 rounded-lg bg-gray-100 flex items-center justify-center hover:bg-gray-200 overflow-hidden"
                            >
                              <Camera className="h-5 w-5 text-gray-400" />
                            </button>
                            <div>
                              <div className="flex items-center gap-2">
                                {record.clockType === 'clock_in' ? (
                                  <span className="flex items-center gap-1 text-green-600 font-medium">
                                    <LogIn className="h-4 w-4" />
                                    Clock In
                                  </span>
                                ) : (
                                  <span className="flex items-center gap-1 text-red-600 font-medium">
                                    <LogOut className="h-4 w-4" />
                                    Clock Out
                                  </span>
                                )}
                                <span className="text-gray-500">at {formatTime(record.timestamp)}</span>
                              </div>
                              {isAdmin && (
                                <div className="text-sm text-gray-500">{getEmployeeName(record.employeeId)}</div>
                              )}
                              {record.latitude && record.longitude && (
                                <div className="text-xs text-gray-400 flex items-center gap-1">
                                  <MapPin className="h-3 w-3" />
                                  {record.latitude.toFixed(6)}, {record.longitude.toFixed(6)}
                                </div>
                              )}
                              {record.notes && (
                                <div className="text-sm text-gray-600 mt-1">{record.notes}</div>
                              )}
                            </div>
                          </div>
                          {isAdmin && (
                            <button
                              onClick={() => {
                                setEditingRecord(record);
                                setEditNotes(record.notes || "");
                                const IST = new Date(new Date(record.timestamp).getTime() + 5.5 * 60 * 60 * 1000);
                                setEditDate(IST.toISOString().split('T')[0]);
                                setEditTime(`${String(IST.getUTCHours()).padStart(2,'0')}:${String(IST.getUTCMinutes()).padStart(2,'0')}`);
                              }}
                              className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                              title="Edit record"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* Add Clock In/Out Modal (admin only) */}
      {addingRecord && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setAddingRecord(null)}>
          <div className="bg-white rounded-lg p-6 max-w-sm w-full" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-semibold mb-1">
              Add {addingRecord.clockType === 'clock_out' ? 'Clock Out' : 'Clock In'}
            </h3>
            <p className="text-sm text-gray-500 mb-4">{getEmployeeName(addingRecord.employeeId)}</p>

            <div className="mb-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Date (IST)</label>
              <input
                type="date"
                value={addDate}
                onChange={e => setAddDate(e.target.value)}
                className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="mb-5">
              <label className="block text-xs font-medium text-gray-600 mb-1">Time (IST)</label>
              <input
                type="time"
                value={addTime}
                onChange={e => setAddTime(e.target.value)}
                className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                placeholder="Enter clock out time"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button onClick={() => { setAddingRecord(null); setAddDate(""); setAddTime(""); }} className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg">Cancel</button>
              <button
                onClick={() => {
                  if (!addTime || !addDate) return;
                  const dateStr = addDate;
                  const [yr, mo, dy] = dateStr.split('-').map(Number);
                  const [h, m] = addTime.split(':').map(Number);
                  const timestamp = new Date(Date.UTC(yr, mo - 1, dy, h, m, 0, 0) - 330 * 60 * 1000).toISOString();
                  createRecordMutation.mutate({ employeeId: addingRecord.employeeId, clockType: addingRecord.clockType, timestamp });
                }}
                disabled={!addTime || !addDate || createRecordMutation.isPending}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-blue-300"
              >
                {createRecordMutation.isPending ? 'Saving...' : 'Add Record'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Record Modal (admin only) */}
      {editingRecord && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setEditingRecord(null)}>
          <div className="bg-white rounded-lg p-6 max-w-md w-full" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-semibold mb-1">Edit Attendance Record</h3>
            <p className="text-sm text-gray-500 mb-4">
              {editingRecord.clockType === 'clock_in' ? '🟢 Clock In' : '🔴 Clock Out'}
              {' — '}{getEmployeeName(editingRecord.employeeId)}
            </p>

            <div className="mb-4 space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex-1">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Date (IST)</label>
                  <input
                    type="date"
                    value={editDate}
                    max={new Date().toISOString().split('T')[0]}
                    onChange={e => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Time (IST)</label>
                  <input
                    type="time"
                    value={editTime}
                    onChange={e => setEditTime(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                ⚠️ Changing the time will also recalculate any linked overtime.
              </p>
            </div>

            <div className="mb-4">
              <label className="block text-xs font-medium text-gray-600 mb-1">Notes (optional)</label>
              <input
                type="text"
                value={editNotes}
                onChange={e => setEditNotes(e.target.value)}
                placeholder="Add notes..."
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                onClick={() => { setEditingRecord(null); setEditDate(""); setEditTime(""); }}
                className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  let timestamp: string | undefined;
                  if (editDate && editTime) {
                    const [h, m] = editTime.split(':').map(Number);
                    const [yr, mo, dy] = editDate.split('-').map(Number);
                    const istMs = Date.UTC(yr, mo - 1, dy, h, m, 0, 0);
                    timestamp = new Date(istMs - 330 * 60 * 1000).toISOString();
                  }
                  updateRecordMutation.mutate({ id: editingRecord.id, notes: editNotes, timestamp });
                }}
                disabled={updateRecordMutation.isPending}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-blue-300"
              >
                {updateRecordMutation.isPending ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {viewingPhoto && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4" onClick={handleClosePhoto}>
          <div className="bg-white rounded-lg max-w-2xl max-h-[90vh] overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="p-4 border-b flex justify-between items-center">
              <div>
                <h3 className="font-semibold">Attendance Photo</h3>
                <p className="text-sm text-gray-500">{formatDateTime(viewingPhoto.timestamp)}</p>
                {viewingPhoto.latitude && viewingPhoto.longitude && (
                  <p className="text-xs text-gray-400 flex items-center gap-1 mt-1">
                    <MapPin className="h-3 w-3" />
                    {viewingPhoto.latitude.toFixed(6)}, {viewingPhoto.longitude.toFixed(6)}
                  </p>
                )}
              </div>
              <button onClick={handleClosePhoto} className="p-2 hover:bg-gray-100 rounded">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4">
              {isConvertingPhoto ? (
                <div className="flex items-center justify-center h-64">
                  <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
                </div>
              ) : convertedPhotoUrl ? (
                <img src={convertedPhotoUrl} alt="Attendance photo" className="max-w-full max-h-[60vh] mx-auto" />
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
