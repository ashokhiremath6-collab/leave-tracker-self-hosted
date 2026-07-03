import { useState, useMemo, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "../lib/queryClient";
import { useAuth } from "../hooks/useAuth";
import { Clock, MapPin, Loader2, Trash2, Edit, LogIn, LogOut, X, History, Calendar, Check, XCircle, AlertCircle, Navigation } from "lucide-react";
import { Link } from "wouter";
import { useTenant } from "../contexts/TenantContext";

interface AttendanceRecord {
  id: string;
  tenantId: string;
  employeeId: string;
  clockType: 'clock_in' | 'clock_out' | 'weekly_off';
  photoUrl: string;
  latitude: number | null;
  longitude: number | null;
  timestamp: string;
  notes: string | null;
  approvalStatus: 'approved' | 'pending' | 'rejected';
  dolphinDetected: boolean;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
}

interface Employee {
  id: string;
  name: string;
  email: string;
  weeklyOffEntitled?: boolean;
  attendanceRequired?: boolean;
}

interface AbsenceRecord {
  id: string;
  tenantId: string;
  employeeId: string;
  date: string;
  absenceType: 'with_intimation' | 'without_intimation';
  notes: string | null;
  markedBy: string | null;
  createdAt: string;
}

interface LeaveRecord {
  id: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  actualEndDate: string | null;
  daysCount: number;
  reason: string | null;
}

// Dolphin building coordinates (default fallback)
const DOLPHIN_LAT = 18.903319;
const DOLPHIN_LNG = 72.817428;
const OFFICE_RADIUS_METERS = 150;

interface WorkLocation {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000; // Earth's radius in meters
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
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

function getCurrentMonthName(): string {
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return months[new Date().getMonth()];
}

function getCurrentYear(): number {
  return new Date().getFullYear();
}

function isCurrentMonth(isoString: string): boolean {
  const date = new Date(isoString);
  const now = new Date();
  return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
}

export default function Attendance() {
  const { user } = useAuth();
  const { tenantPath } = useTenant();
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  const isSuperAdmin = user?.role === 'super_admin';
  
  const [clockType, setClockType] = useState<'clock_in' | 'clock_out'>('clock_in');
  const [notes, setNotes] = useState("");
  const [showClearMonthDialog, setShowClearMonthDialog] = useState(false);
  const [clearYear, setClearYear] = useState(new Date().getFullYear());
  const [clearMonth, setClearMonth] = useState(new Date().getMonth() + 1);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [isCapturingLocation, setIsCapturingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [editNotes, setEditNotes] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [addingRecord, setAddingRecord] = useState<{ employeeId: string; clockType: 'clock_in' | 'clock_out'; baseDate: string } | null>(null);
  const [addDate, setAddDate] = useState("");
  const [addTime, setAddTime] = useState("");
  const [viewMonth, setViewMonth] = useState(new Date().getMonth());
  const [viewYear, setViewYear] = useState(new Date().getFullYear());
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("all");
  const [recordForEmployeeId, setRecordForEmployeeId] = useState<string>("");
  const [absenceModal, setAbsenceModal] = useState<{ employeeId: string; date: string; day: number } | null>(null);
  const [absenceType, setAbsenceType] = useState<'with_intimation' | 'without_intimation'>('with_intimation');
  const [absenceNotes, setAbsenceNotes] = useState("");
  const [submissionBanner, setSubmissionBanner] = useState<{ type: 'approved' | 'pending'; clockType: string } | null>(null);
  const [adminTime, setAdminTime] = useState<string>(() => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  });
  const [adminDate, setAdminDate] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  
  // Fetch location on page load
  const fetchLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation not supported');
      return;
    }
    
    setIsCapturingLocation(true);
    setLocationError(null);
    
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude);
        setLongitude(position.coords.longitude);
        setIsCapturingLocation(false);
      },
      (error) => {
        console.log('Location error:', error.message);
        setLocationError(error.message);
        setIsCapturingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  useEffect(() => {
    fetchLocation();
  }, []);

  const { data: myRecords = [], isLoading: myRecordsLoading } = useQuery<AttendanceRecord[]>({
    queryKey: ['/api/attendance/my'],
    enabled: !isAdmin,
    refetchInterval: 30000,
    staleTime: 10000,
  });

  const { data: allRecords = [], isLoading: allRecordsLoading } = useQuery<AttendanceRecord[]>({
    queryKey: ['/api/attendance'],
    enabled: isAdmin,
    refetchInterval: 30000,
    staleTime: 10000,
  });

  const { data: employees = [] } = useQuery<Employee[]>({
    queryKey: ['/api/employees'],
    enabled: isAdmin,
  });

  const { data: absenceRecords = [] } = useQuery<AbsenceRecord[]>({
    queryKey: ['/api/absence-records'],
    enabled: isAdmin,
  });

  // Get current employee info for non-admin users to check weeklyOffEntitled
  const { data: currentEmployee } = useQuery<Employee>({
    queryKey: ['/api/employees/me'],
    enabled: !isAdmin,
  });

  // Fetch current employee's assigned work locations
  const { data: assignedWorkLocations = [] } = useQuery<WorkLocation[]>({
    queryKey: [`/api/employees/${currentEmployee?.id}/work-locations`],
    enabled: !isAdmin && !!currentEmployee?.id,
  });

  // Find the nearest assigned location (falls back to Dolphin Building)
  const nearestLocationResult = useMemo(() => {
    if (!latitude || !longitude) return null;
    const locations: Array<{ name: string; lat: number; lng: number }> =
      assignedWorkLocations.length > 0
        ? assignedWorkLocations.map(l => ({ name: l.name, lat: l.latitude, lng: l.longitude }))
        : [{ name: 'Dolphin Building', lat: DOLPHIN_LAT, lng: DOLPHIN_LNG }];

    let nearest = { name: locations[0].name, distance: Infinity };
    for (const loc of locations) {
      const d = calculateDistance(latitude, longitude, loc.lat, loc.lng);
      if (d < nearest.distance) nearest = { name: loc.name, distance: d };
    }
    return nearest;
  }, [latitude, longitude, assignedWorkLocations]);

  const isAtDolphin = (nearestLocationResult?.distance ?? Infinity) <= OFFICE_RADIUS_METERS;
  const distanceFromDolphin = nearestLocationResult ? Math.round(nearestLocationResult.distance) : null;
  const nearestOfficeName = nearestLocationResult?.name ?? 'Dolphin Building';

  const records = isAdmin ? allRecords : myRecords;
  const isLoading = isAdmin ? allRecordsLoading : myRecordsLoading;

  const leaveEmployeeId = isAdmin ? (selectedEmployeeId !== "all" ? selectedEmployeeId : "") : (currentEmployee?.id || "");
  const { data: leaveRecords = [] } = useQuery<LeaveRecord[]>({
    queryKey: ['/api/employees', leaveEmployeeId, 'leave-requests'],
    queryFn: () => fetch(`/api/employees/${leaveEmployeeId}/leave-requests`).then(r => r.json()),
    enabled: !!leaveEmployeeId,
  });

  const { data: allLeaveRecords = [] } = useQuery<LeaveRecord[]>({
    queryKey: ['/api/leave-requests'],
    enabled: isAdmin && selectedEmployeeId === "all",
  });

  // Determine if current employee is entitled to weekly off
  const isWeeklyOffEntitled = useMemo(() => {
    if (isAdmin) {
      // For admins, check the selected employee
      if (selectedEmployeeId === "all") return false;
      const selectedEmployee = employees.find(e => e.id === selectedEmployeeId);
      return selectedEmployee?.weeklyOffEntitled ?? false;
    }
    // For regular employees, check their own record
    return currentEmployee?.weeklyOffEntitled ?? false;
  }, [isAdmin, selectedEmployeeId, employees, currentEmployee]);

  // Filter by selected employee (admin only)
  const employeeFilteredRecords = useMemo(() => {
    if (!isAdmin || selectedEmployeeId === "all") {
      return records;
    }
    return records.filter(record => record.employeeId === selectedEmployeeId);
  }, [records, isAdmin, selectedEmployeeId]);

  // Filter to viewed month only and show only approved records in the grid
  const currentMonthRecords = useMemo(() => {
    return employeeFilteredRecords.filter(record => {
      const date = new Date(record.timestamp);
      return date.getMonth() === viewMonth && date.getFullYear() === viewYear && record.approvalStatus === 'approved';
    });
  }, [employeeFilteredRecords, viewMonth, viewYear]);

  const allLeaveDatesMap = useMemo(() => {
    const map = new Map<string, Set<number>>();
    
    for (const lr of allLeaveRecords) {
      const [sd, sm, sy] = lr.startDate.split('/').map(Number);
      const endDateStr = lr.actualEndDate || lr.endDate;
      const [ed, em, ey] = endDateStr.split('/').map(Number);
      const start = new Date(sy, sm - 1, sd);
      const end = new Date(ey, em - 1, ed);
      
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        if (d.getMonth() === viewMonth && d.getFullYear() === viewYear) {
          if (!map.has(lr.employeeId)) {
            map.set(lr.employeeId, new Set());
          }
          map.get(lr.employeeId)!.add(d.getDate());
        }
      }
    }
    return map;
  }, [allLeaveRecords, viewMonth, viewYear]);

  const leaveDatesSet = useMemo(() => {
    const set = new Set<number>();
    
    for (const lr of leaveRecords) {
      const [sd, sm, sy] = lr.startDate.split('/').map(Number);
      const endDateStr = lr.actualEndDate || lr.endDate;
      const [ed, em, ey] = endDateStr.split('/').map(Number);
      const start = new Date(sy, sm - 1, sd);
      const end = new Date(ey, em - 1, ed);
      
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        if (d.getMonth() === viewMonth && d.getFullYear() === viewYear) {
          set.add(d.getDate());
        }
      }
    }
    return set;
  }, [leaveRecords, viewMonth, viewYear]);

  // Generate monthly calendar for viewed month
  const monthlyCalendar = useMemo(() => {
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    
    // Track days with clock_in/clock_out (actual attendance) — use IST offset consistently
    const IST_MS = 5.5 * 60 * 60 * 1000;
    const presentDatesSet = new Set(currentMonthRecords
      .filter(r => r.clockType === 'clock_in' || r.clockType === 'clock_out')
      .map(r => new Date(new Date(r.timestamp).getTime() + IST_MS).getUTCDate())
    );
    
    // Track days with weekly_off marked — use IST offset consistently
    const weeklyOffDatesSet = new Set(currentMonthRecords
      .filter(r => r.clockType === 'weekly_off')
      .map(r => new Date(new Date(r.timestamp).getTime() + IST_MS).getUTCDate())
    );
    
    const days: { date: number; dayName: string; fullDate: string; status: 'present' | 'absent' | 'holiday' | 'future' | 'leave'; isSunday: boolean }[] = [];
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(viewYear, viewMonth, day);
      date.setHours(0, 0, 0, 0);
      const dayOfWeek = date.getDay();
      const isSunday = dayOfWeek === 0;
      const isPresent = presentDatesSet.has(day);
      const isWeeklyOff = weeklyOffDatesSet.has(day);
      const isOnLeave = leaveDatesSet.has(day);
      const isFuture = date > today;
      
      let status: 'present' | 'absent' | 'holiday' | 'future' | 'leave';
      if (isPresent && !isWeeklyOff) {
        // Clocked in on this day (even Sundays count as present if they actually worked)
        status = 'present';
      } else if (isSunday || isWeeklyOff) {
        // Sundays are always holidays — no weekly_off record required
        status = 'holiday';
      } else if (isOnLeave) {
        status = 'leave';
      } else if (isFuture) {
        status = 'future';
      } else {
        status = 'absent';
      }
      
      days.push({
        date: day,
        dayName: dayNames[dayOfWeek],
        fullDate: `${String(day).padStart(2, '0')}-${months[viewMonth]}-${viewYear}`,
        status,
        isSunday,
      });
    }
    
    return days;
  }, [currentMonthRecords, leaveDatesSet, viewMonth, viewYear]);

  // Calculate monthly summary
  const monthlySummary = useMemo(() => {
    const clockIns = currentMonthRecords.filter(r => r.clockType === 'clock_in').length;
    const clockOuts = currentMonthRecords.filter(r => r.clockType === 'clock_out').length;
    const weeklyOffs = currentMonthRecords.filter(r => r.clockType === 'weekly_off').length;
    
    const uniqueDays = new Set(
      currentMonthRecords.map(r => formatDate(r.timestamp))
    ).size;
    
    const totalDays = monthlyCalendar.length;
    const weeklyHolidays = monthlyCalendar.filter(d => d.isSunday).length;
    const workingDays = totalDays - weeklyHolidays;
    const daysPresent = monthlyCalendar.filter(d => d.status === 'present').length;
    const daysAbsent = monthlyCalendar.filter(d => d.status === 'absent').length;
    const daysOnLeave = monthlyCalendar.filter(d => d.status === 'leave').length;
    
    return { 
      clockIns, 
      clockOuts, 
      weeklyOffs,
      daysPresent: uniqueDays,
      totalDays,
      workingDays,
      weeklyHolidays,
      presentDays: daysPresent,
      absentDays: daysAbsent,
      daysOnLeave,
    };
  }, [currentMonthRecords, monthlyCalendar]);

  // Handle weekly off submission (no GPS required)
  const handleWeeklyOff = () => {
    if (createRecordMutation.isPending) return;
    
    createRecordMutation.mutate({
      clockType: 'weekly_off',
      photoUrl: "",
      notes: notes || "Weekly Off",
      employeeId: isAdmin ? selectedEmployeeId : undefined,
    });
  };

  const createRecordMutation = useMutation({
    mutationFn: async (data: { clockType: string; photoUrl: string; latitude?: number; longitude?: number; notes?: string; employeeId?: string }) => {
      return apiRequest('/api/attendance', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    onSuccess: async (_, variables) => {
      // Force refetch all attendance queries immediately to update the display
      await Promise.all([
        queryClient.refetchQueries({ queryKey: ['/api/attendance'] }),
        queryClient.refetchQueries({ queryKey: ['/api/attendance/my'] }),
        queryClient.refetchQueries({ queryKey: ['/api/attendance/pending'] }),
      ]);
      const ct = variables.clockType;
      resetForm(ct);
      setRecordForEmployeeId("");
      setSubmissionBanner({ type: isAtDolphin ? 'approved' : 'pending', clockType: ct });
      // Auto-dismiss after 30 seconds
      setTimeout(() => setSubmissionBanner(null), 30000);
    },
    onError: (error: Error) => {
      console.error('Failed to create attendance:', error);
      alert(`Failed to record attendance: ${error.message}`);
    },
  });

  const adminAddMutation = useMutation({
    mutationFn: async (data: { clockType: string; employeeId: string; customTimestamp: string }) => {
      return apiRequest('/api/attendance', {
        method: 'POST',
        body: JSON.stringify({ ...data, photoUrl: "", approvalStatus: 'approved' }),
      });
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.refetchQueries({ queryKey: ['/api/attendance'] }),
        queryClient.refetchQueries({ queryKey: ['/api/attendance/my'] }),
      ]);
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
      return apiRequest(`/api/attendance/${id}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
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

  const deleteRecordMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest(`/api/attendance/${id}`, { method: 'DELETE' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/attendance'] });
      queryClient.invalidateQueries({ queryKey: ['/api/attendance/my'] });
      setDeleteConfirmId(null);
    },
  });

  const clearMonthMutation = useMutation({
    mutationFn: async ({ year, month }: { year: number; month: number }) => {
      return apiRequest(`/api/attendance/clear-month/${year}/${month}`, { method: 'DELETE' });
    },
    onSuccess: async (data: any) => {
      await queryClient.refetchQueries({ queryKey: ['/api/attendance'] });
      await queryClient.refetchQueries({ queryKey: ['/api/attendance/my'] });
      setShowClearMonthDialog(false);
      alert(`Successfully deleted ${data.deletedCount} attendance records for ${clearMonth}/${clearYear}`);
    },
    onError: (error: Error) => {
      alert(`Failed to clear attendance: ${error.message}`);
    },
  });

  // Query for pending attendance records (admin only)
  const { data: pendingRecords = [] } = useQuery<AttendanceRecord[]>({
    queryKey: ['/api/attendance/pending'],
    enabled: isAdmin,
  });

  const approveRecordMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest(`/api/attendance/${id}/approve`, { method: 'POST' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/attendance'] });
      queryClient.invalidateQueries({ queryKey: ['/api/attendance/pending'] });
    },
  });

  const rejectRecordMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest(`/api/attendance/${id}/reject`, { method: 'POST' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/attendance'] });
      queryClient.invalidateQueries({ queryKey: ['/api/attendance/pending'] });
    },
  });

  const createAbsenceMutation = useMutation({
    mutationFn: async (data: { employeeId: string; date: string; absenceType: 'with_intimation' | 'without_intimation'; notes?: string }) => {
      return apiRequest('/api/absence-records', { 
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/absence-records'] });
      queryClient.invalidateQueries({ queryKey: ['/api/dashboard/stats'] });
      setAbsenceModal(null);
      setAbsenceNotes("");
      setAbsenceType('with_intimation');
    },
  });

  const deleteAbsenceMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest(`/api/absence-records/${id}`, { method: 'DELETE' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/absence-records'] });
      queryClient.invalidateQueries({ queryKey: ['/api/dashboard/stats'] });
    },
  });

  const resetForm = (submittedType?: string) => {
    // After clock_in succeeds, pre-select clock_out so user is ready for end of day
    // After clock_out or weekly_off, go back to clock_in for the next day
    setClockType(submittedType === 'clock_in' ? 'clock_out' : 'clock_in');
    setNotes("");
  };

  const getEmployeeName = (employeeId: string): string => {
    const emp = employees.find(e => e.id === employeeId);
    return emp ? emp.name : "Unknown";
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (isAdmin && selectedEmployeeId === "all") {
      alert("Please select an employee from the filter dropdown to record attendance for");
      return;
    }
    
    // Build the custom timestamp when admin sets a specific date + time
    let customTimestamp: string | undefined;
    if (isAdmin && selectedEmployeeId !== "all" && adminDate && adminTime) {
      // Parse as IST (UTC+5:30): build a UTC date from the IST date+time inputs
      const [h, m] = adminTime.split(':').map(Number);
      const [year, month, day] = adminDate.split('-').map(Number);
      // IST offset is 5h 30m = 330 minutes ahead of UTC
      const istMs = Date.UTC(year, month - 1, day, h, m, 0, 0);
      const utcMs = istMs - 330 * 60 * 1000;
      customTimestamp = new Date(utcMs).toISOString();
    }

    createRecordMutation.mutate({
      clockType,
      photoUrl: "",
      latitude: latitude || undefined,
      longitude: longitude || undefined,
      notes: notes || undefined,
      employeeId: isAdmin ? selectedEmployeeId : undefined,
      customTimestamp,
    } as any);
  };

  const groupRecordsByDate = (records: AttendanceRecord[]) => {
    const groups: { [key: string]: AttendanceRecord[] } = {};
    records.forEach(record => {
      const dateKey = formatDate(record.timestamp);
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

  const groupedRecords = groupRecordsByDate(currentMonthRecords);

  const ALL_MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const viewMonthName = ALL_MONTH_NAMES[viewMonth];
  const isViewingCurrentMonth = viewMonth === new Date().getMonth() && viewYear === new Date().getFullYear();

  const navigateMonth = (dir: 'prev' | 'next') => {
    if (dir === 'next' && isViewingCurrentMonth) return;
    if (dir === 'prev') {
      if (viewMonth === 0) { setViewMonth(11); setViewYear(viewYear - 1); }
      else setViewMonth(viewMonth - 1);
    } else {
      if (viewMonth === 11) { setViewMonth(0); setViewYear(viewYear + 1); }
      else setViewMonth(viewMonth + 1);
    }
  };

  // Pending records for current employee (non-admin) — used to show approval-pending notice
  const myPendingRecords = !isAdmin ? myRecords.filter(r => r.approvalStatus === 'pending') : [];

  return (
    <div className="space-y-6 px-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Clock className="h-8 w-8 text-blue-600" />
          <h1 className="text-2xl font-bold text-gray-900">Attendance</h1>
        </div>
        <Link
          href={tenantPath("/attendance/history")}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
        >
          <History className="h-4 w-4" />
          View History
        </Link>
      </div>

      {/* Pending Approval Notice — visible only to the employee when they have pending records */}
      {!isAdmin && myPendingRecords.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold text-amber-800">
                {myPendingRecords.length === 1
                  ? 'Your attendance is pending admin approval'
                  : `${myPendingRecords.length} attendance records are pending admin approval`}
              </p>
              <p className="text-sm text-amber-700 mt-1">
                You were outside the office location when you marked attendance. The admin will review and approve it shortly. No action is needed from you.
              </p>
              <ul className="mt-2 space-y-1">
                {myPendingRecords.map(r => (
                  <li key={r.id} className="text-sm text-amber-800 flex items-center gap-2">
                    <span className="font-medium">
                      {r.clockType === 'clock_in' ? '🟢 Clock In' : r.clockType === 'clock_out' ? '🔴 Clock Out' : 'Weekly Off'}
                    </span>
                    <span>— {formatTime(r.timestamp)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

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
            {employees.filter(e => e.active !== false).map((emp) => (
              <option key={emp.id} value={emp.id}>{emp.name}</option>
            ))}
          </select>
        </div>
      )}

      {/* Monthly Summary - Show detailed view for employees and when admin selects specific employee */}
      {!isAdmin || (isAdmin && selectedEmployeeId !== "all") ? (
        <>
          {/* Employee Summary Cards */}
          <div className="bg-gray-100 rounded-lg p-6">
            <h3 className="text-sm font-medium text-gray-600 mb-3">
              {viewMonthName} {viewYear} Summary {isAdmin && selectedEmployeeId !== "all" ? `- ${employees.find(e => e.id === selectedEmployeeId)?.name}` : ''}
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div className="bg-white rounded-lg p-4 text-center shadow-sm">
                <div className="text-2xl font-bold text-gray-900">{monthlySummary.workingDays}</div>
                <div className="text-sm text-gray-500">Working Days</div>
              </div>
              <div className="bg-white rounded-lg p-4 text-center shadow-sm">
                <div className="text-2xl font-bold text-green-600">{monthlySummary.presentDays}</div>
                <div className="text-sm text-gray-500">Days Attended</div>
              </div>
              <div className="bg-white rounded-lg p-4 text-center shadow-sm">
                <div className="text-2xl font-bold text-yellow-600">{monthlySummary.daysOnLeave}</div>
                <div className="text-sm text-gray-500">On Leave</div>
              </div>
              <div className="bg-white rounded-lg p-4 text-center shadow-sm">
                <div className="text-2xl font-bold text-red-600">{monthlySummary.absentDays}</div>
                <div className="text-sm text-gray-500">Days Absent</div>
              </div>
              <div className="bg-white rounded-lg p-4 text-center shadow-sm">
                <div className="text-2xl font-bold text-blue-600">{monthlySummary.weeklyHolidays}</div>
                <div className="text-sm text-gray-500">Weekly Holidays</div>
              </div>
            </div>
          </div>

          {/* Monthly Calendar Table */}
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="px-6 py-4 border-b flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">
                {viewMonthName} {viewYear} - Daily Breakdown
              </h3>
              <div className="flex items-center gap-2">
                <button onClick={() => navigateMonth('prev')} className="p-1.5 rounded hover:bg-gray-100 text-gray-600">&#8249;</button>
                <span className="text-sm font-medium text-gray-700 min-w-[100px] text-center">{viewMonthName} {viewYear}</span>
                <button onClick={() => navigateMonth('next')} disabled={isViewingCurrentMonth} className="p-1.5 rounded hover:bg-gray-100 text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed">&#8250;</button>
              </div>
            </div>
            <div className="overflow-x-auto max-h-96">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50 sticky top-0">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Day</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Clock In</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Clock Out</th>
                    {isAdmin && <th className="px-3 py-3"></th>}
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {monthlyCalendar.map((day, index) => {
                    const dayRecords = currentMonthRecords.filter(r => {
                      const d = new Date(new Date(r.timestamp).getTime() + 5.5 * 60 * 60 * 1000);
                      return d.getUTCDate() === day.date;
                    });
                    const clockInRec = dayRecords.find(r => r.clockType === 'clock_in');
                    const clockOutRec = dayRecords.find(r => r.clockType === 'clock_out');
                    const showAddOut = isAdmin && !!clockInRec && !clockOutRec && day.status !== 'future';
                    const showAddIn = isAdmin && !!clockOutRec && !clockInRec && day.status !== 'future';
                    const empId = (clockInRec || clockOutRec)?.employeeId || (selectedEmployeeId !== "all" ? selectedEmployeeId : "");
                    return (
                      <tr key={index} className={`hover:bg-gray-50 ${day.isSunday ? 'bg-blue-50' : ''}`}>
                        <td className="px-6 py-3 whitespace-nowrap text-sm font-medium text-gray-900">{day.fullDate}</td>
                        <td className="px-6 py-3 whitespace-nowrap text-sm text-gray-700">{day.dayName}</td>
                        <td className="px-6 py-3 whitespace-nowrap text-sm">
                          {day.status === 'present' ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">Present</span>
                          ) : day.status === 'leave' ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">On Leave</span>
                          ) : day.status === 'holiday' ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800">Weekly Off</span>
                          ) : day.status === 'future' ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-500">—</span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">Absent</span>
                          )}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-sm">
                          {clockInRec ? (
                            <span className="flex items-center gap-1 text-green-700">
                              {formatTime(clockInRec.timestamp)}
                              {isAdmin && (
                                <button
                                  onClick={() => {
                                    setEditingRecord(clockInRec);
                                    setEditNotes(clockInRec.notes || "");
                                    const IST = new Date(new Date(clockInRec.timestamp).getTime() + 5.5 * 60 * 60 * 1000);
                                    setEditDate(IST.toISOString().split('T')[0]);
                                    setEditTime(`${String(IST.getUTCHours()).padStart(2,'0')}:${String(IST.getUTCMinutes()).padStart(2,'0')}`);
                                  }}
                                  className="p-0.5 text-gray-300 hover:text-blue-600 rounded"
                                  title="Edit clock in"
                                >
                                  <Edit className="h-3 w-3" />
                                </button>
                              )}
                            </span>
                          ) : showAddIn ? (
                            <button
                              onClick={() => { setAddingRecord({ employeeId: empId, clockType: 'clock_in', baseDate: day.fullDate }); setAddDate(`${viewYear}-${String(viewMonth+1).padStart(2,'0')}-${String(day.date).padStart(2,'0')}`); setAddTime(""); }}
                              className="flex items-center gap-1 text-xs px-2 py-0.5 bg-green-50 text-green-700 border border-green-200 rounded hover:bg-green-100"
                            >+ Clock In</button>
                          ) : <span className="text-gray-300">—</span>}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-sm">
                          {clockOutRec ? (
                            <span className="flex items-center gap-1 text-red-700">
                              {formatTime(clockOutRec.timestamp)}
                              {isAdmin && (
                                <button
                                  onClick={() => {
                                    setEditingRecord(clockOutRec);
                                    setEditNotes(clockOutRec.notes || "");
                                    const IST = new Date(new Date(clockOutRec.timestamp).getTime() + 5.5 * 60 * 60 * 1000);
                                    setEditDate(IST.toISOString().split('T')[0]);
                                    setEditTime(`${String(IST.getUTCHours()).padStart(2,'0')}:${String(IST.getUTCMinutes()).padStart(2,'0')}`);
                                  }}
                                  className="p-0.5 text-gray-300 hover:text-blue-600 rounded"
                                  title="Edit clock out"
                                >
                                  <Edit className="h-3 w-3" />
                                </button>
                              )}
                            </span>
                          ) : showAddOut ? (
                            <button
                              onClick={() => { setAddingRecord({ employeeId: empId, clockType: 'clock_out', baseDate: day.fullDate }); setAddDate(`${viewYear}-${String(viewMonth+1).padStart(2,'0')}-${String(day.date).padStart(2,'0')}`); setAddTime(""); }}
                              className="flex items-center gap-1 text-xs px-2 py-0.5 bg-red-50 text-red-700 border border-red-200 rounded hover:bg-red-100"
                            >+ Clock Out</button>
                          ) : <span className="text-gray-300">—</span>}
                        </td>
                        {isAdmin && <td className="px-2 py-2 w-6" />}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-gradient-to-r from-blue-500 to-blue-600 rounded-lg shadow p-4 text-white">
          <div className="flex items-center gap-2 mb-2">
            <Calendar className="h-4 w-4" />
            <h2 className="text-base font-semibold">
              {viewMonthName} {viewYear} Summary
            </h2>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <div className="bg-white/20 rounded-lg p-2 text-center">
              <div className="text-xl font-bold">{monthlySummary.daysPresent}</div>
              <div className="text-xs opacity-90">Days Present</div>
            </div>
            <div className="bg-white/20 rounded-lg p-2 text-center">
              <div className="text-xl font-bold">{monthlySummary.clockIns}</div>
              <div className="text-xs opacity-90">Clock Ins</div>
            </div>
            <div className="bg-white/20 rounded-lg p-2 text-center">
              <div className="text-xl font-bold">{monthlySummary.clockOuts}</div>
              <div className="text-xs opacity-90">Clock Outs</div>
            </div>
            <div className="bg-white/20 rounded-lg p-2 text-center">
              <div className="text-xl font-bold">{monthlySummary.weeklyOffs}</div>
              <div className="text-xs opacity-90">Weekly Offs</div>
            </div>
          </div>
          <p className="text-xs mt-2 opacity-75">Select an employee to see detailed breakdown</p>
        </div>
      )}

      {/* Pending Approvals Section (Admin only - always show) */}
      {isAdmin && (
        <div className={`border rounded-lg shadow p-6 ${pendingRecords.length > 0 ? 'bg-yellow-50 border-yellow-200' : 'bg-gray-50 border-gray-200'}`}>
          <h2 className={`text-lg font-semibold mb-4 flex items-center gap-2 ${pendingRecords.length > 0 ? 'text-yellow-800' : 'text-gray-600'}`}>
            <AlertCircle className="h-5 w-5" />
            Pending Approvals ({pendingRecords.length})
          </h2>
          {pendingRecords.length === 0 ? (
            <p className="text-gray-500 text-center py-4">No attendance records pending approval</p>
          ) : (
            <div className="space-y-3">
              {pendingRecords.map((record) => (
                <div key={record.id} className="bg-white border rounded-lg p-4 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-lg bg-gray-100 flex items-center justify-center">
                      <MapPin className="h-5 w-5 text-gray-400" />
                    </div>
                    <div>
                      <div className="font-medium">{getEmployeeName(record.employeeId)}</div>
                      <div className="flex items-center gap-2 text-sm">
                        {record.clockType === 'clock_in' ? (
                          <span className="text-green-600">Clock In</span>
                        ) : record.clockType === 'clock_out' ? (
                          <span className="text-red-600">Clock Out</span>
                        ) : (
                          <span className="text-purple-600">Weekly Off</span>
                        )}
                        <span className="text-gray-500">at {formatTime(record.timestamp)}</span>
                      </div>
                      <div className="text-xs text-gray-400">{formatDate(record.timestamp)}</div>
                      {record.latitude && record.longitude && (
                        <div className="text-xs text-orange-600 mt-1">
                          GPS: {record.latitude.toFixed(5)}, {record.longitude.toFixed(5)}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => approveRecordMutation.mutate(record.id)}
                      disabled={approveRecordMutation.isPending}
                      className="px-3 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700 flex items-center gap-1 disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" />
                      Approve
                    </button>
                    <button
                      onClick={() => rejectRecordMutation.mutate(record.id)}
                      disabled={rejectRecordMutation.isPending}
                      className="px-3 py-1.5 bg-red-600 text-white rounded-lg hover:bg-red-700 flex items-center gap-1 disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" />
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Sunday Weekly Off Reminder */}
      {isAdmin && (() => {
        const today = new Date();
        if (today.getDay() !== 0) return null;
        const todayDate = today.getDate();
        const todayMonth = today.getMonth();
        const todayYear = today.getFullYear();
        const woEntitled = employees.filter(e => e.weeklyOffEntitled && e.attendanceRequired);
        if (woEntitled.length === 0) return null;
        const todayRecords = (records as AttendanceRecord[]).filter(r => {
          const rd = new Date(r.timestamp);
          return r.approvalStatus === 'approved' && 
                 rd.getDate() === todayDate && rd.getMonth() === todayMonth && rd.getFullYear() === todayYear;
        });
        const clockedIn = woEntitled.filter(emp => 
          todayRecords.some(r => r.employeeId === emp.id && r.clockType === 'clock_in')
        );
        const notClockedIn = woEntitled.filter(emp => 
          !todayRecords.some(r => r.employeeId === emp.id && r.clockType === 'clock_in')
        );
        const hasWOMarked = notClockedIn.filter(emp =>
          todayRecords.some(r => r.employeeId === emp.id && r.clockType === 'weekly_off')
        );
        const needsWOMarking = notClockedIn.filter(emp =>
          !todayRecords.some(r => r.employeeId === emp.id && r.clockType === 'weekly_off')
        );
        if (clockedIn.length === 0 || needsWOMarking.length === 0) return null;
        return (
          <div className="bg-amber-50 border border-amber-300 rounded-lg p-4 mb-4 flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-semibold text-amber-800">Sunday Weekly Off Reminder</p>
              <p className="text-amber-700 text-sm mt-1">
                {clockedIn.map(e => e.name).join(', ')} {clockedIn.length === 1 ? 'has' : 'have'} clocked in today. 
                Please mark weekly off for: <strong>{needsWOMarking.map(e => e.name).join(', ')}</strong>
              </p>
            </div>
          </div>
        );
      })()}

      {/* Current Month Attendance Records */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">
            {isAdmin 
              ? selectedEmployeeId === "all" 
                ? `All Attendance - ${viewMonthName} ${viewYear}` 
                : `${employees.find(e => e.id === selectedEmployeeId)?.name || 'Employee'} - ${viewMonthName} ${viewYear}`
              : `My Attendance - ${viewMonthName} ${viewYear}`}
          </h2>
          <div className="flex items-center gap-2">
            <button onClick={() => navigateMonth('prev')} className="p-1.5 rounded hover:bg-gray-100 text-gray-600 border border-gray-200">&#8249;</button>
            <span className="text-sm font-medium text-gray-700 min-w-[100px] text-center">{viewMonthName} {viewYear}</span>
            <button onClick={() => navigateMonth('next')} disabled={isViewingCurrentMonth} className="p-1.5 rounded hover:bg-gray-100 text-gray-600 border border-gray-200 disabled:opacity-30 disabled:cursor-not-allowed">&#8250;</button>
          </div>
        </div>
        
        {/* Spreadsheet-style table for All Employees view */}
        {isAdmin && selectedEmployeeId === "all" ? (
          <div className="overflow-x-auto">
            <table className="text-sm border-collapse table-fixed">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border border-gray-300 px-2 py-1 text-center font-semibold w-12">Date</th>
                  {employees.filter(e => e.attendanceRequired && e.active !== false).map((emp) => (
                    <th key={emp.id} colSpan={2} className="border border-gray-300 px-2 py-1 text-center font-semibold w-28">
                      {emp.name.split(' ')[0]}
                    </th>
                  ))}
                </tr>
                <tr className="bg-gray-50">
                  <th className="border border-gray-300 px-2 py-1 w-12"></th>
                  {employees.filter(e => e.attendanceRequired && e.active !== false).flatMap((emp) => [
                    <th key={`${emp.id}-in`} className="border border-gray-300 px-1 py-1 text-center text-xs font-medium text-gray-600 w-14">In</th>,
                    <th key={`${emp.id}-out`} className="border border-gray-300 px-1 py-1 text-center text-xs font-medium text-gray-600 w-14">Out</th>
                  ])}
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const year = viewYear;
                  const month = viewMonth;
                  const daysInMonth = new Date(year, month + 1, 0).getDate();
                  const attendanceEmployees = employees.filter(e => e.attendanceRequired && e.active !== false);
                  const monthNames3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                  
                  return Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
                    const dateStr = `${String(day).padStart(2, '0')}-${monthNames3[month]}-${year}`;
                    
                    return (
                      <tr key={day} className={day % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                        <td className="border border-gray-300 px-2 py-1 font-medium text-center w-12">{day}</td>
                        {attendanceEmployees.map((emp) => {
                          const dayRecords = records.filter(r => {
                            const recordDate = new Date(r.timestamp);
                            const isSameDay = r.employeeId === emp.id && 
                                   r.approvalStatus === 'approved' &&
                                   recordDate.getDate() === day && 
                                   recordDate.getMonth() === month && 
                                   recordDate.getFullYear() === year;
                            const nextDay = new Date(year, month, day + 1);
                            const isEarlyNextDay = r.employeeId === emp.id && 
                                   r.approvalStatus === 'approved' &&
                                   r.clockType === 'clock_out' &&
                                   recordDate.getDate() === nextDay.getDate() && 
                                   recordDate.getMonth() === nextDay.getMonth() && 
                                   recordDate.getFullYear() === nextDay.getFullYear() &&
                                   recordDate.getHours() < 6;
                            return isSameDay || isEarlyNextDay;
                          });
                          
                          const clockIn = dayRecords.find(r => r.clockType === 'clock_in');
                          const clockOut = dayRecords.find(r => r.clockType === 'clock_out');
                          const weeklyOff = dayRecords.find(r => r.clockType === 'weekly_off');
                          
                          // Check for absence record
                          const dateForAbsence = `${String(day).padStart(2, '0')}/${String(month + 1).padStart(2, '0')}/${year}`;
                          const absence = absenceRecords.find(a => a.employeeId === emp.id && a.date === dateForAbsence);
                          
                          const isOnLeave = allLeaveDatesMap.get(emp.id)?.has(day) ?? false;
                          
                          if (weeklyOff) {
                            return (
                              <td key={`${emp.id}-${day}-wo`} colSpan={2} className="border border-gray-300 px-1 py-1 text-center bg-purple-100 text-purple-700 font-medium w-28">
                                WO
                              </td>
                            );
                          }
                          
                          // Show absence if marked
                          if (absence) {
                            return (
                              <td 
                                key={`${emp.id}-${day}-absence`} 
                                colSpan={2} 
                                className={`border border-gray-300 px-1 py-1 text-center font-medium w-28 cursor-pointer ${
                                  absence.absenceType === 'without_intimation' 
                                    ? 'bg-red-200 text-red-800' 
                                    : 'bg-orange-100 text-orange-700'
                                }`}
                                title={`Click to remove. ${absence.absenceType === 'without_intimation' ? 'Absent Without Intimation (2x penalty)' : 'Absent With Intimation'}`}
                                onClick={() => {
                                  if (confirm(`Remove ${absence.absenceType === 'without_intimation' ? 'Absent Without Intimation' : 'Absent With Intimation'} for ${emp.name} on ${dateForAbsence}?`)) {
                                    deleteAbsenceMutation.mutate(absence.id);
                                  }
                                }}
                              >
                                {absence.absenceType === 'without_intimation' ? 'AWOI' : 'AWI'}
                              </td>
                            );
                          }
                          
                          if (isOnLeave && !clockIn && !clockOut) {
                            return (
                              <td key={`${emp.id}-${day}-leave`} colSpan={2} className="border border-gray-300 px-1 py-1 text-center bg-yellow-100 text-yellow-800 font-medium w-28">
                                Leave
                              </td>
                            );
                          }
                          
                          // If no clock in/out records, show clickable cells for marking absence
                          const hasNoRecords = !clockIn && !clockOut;
                          
                          return [
                            <td 
                              key={`${emp.id}-${day}-in`} 
                              className={`border border-gray-300 px-1 py-1 text-center text-xs w-14 ${clockIn ? 'text-green-700' : 'text-gray-400'} ${hasNoRecords ? 'cursor-pointer hover:bg-gray-100' : ''}`}
                              onClick={() => {
                                if (hasNoRecords) {
                                  setAbsenceModal({ employeeId: emp.id, date: dateForAbsence, day });
                                }
                              }}
                            >
                              {clockIn ? formatTime(clockIn.timestamp) : '-'}
                            </td>,
                            <td 
                              key={`${emp.id}-${day}-out`} 
                              className={`border border-gray-300 px-1 py-1 text-center text-xs w-14 ${clockOut ? 'text-red-700' : 'text-gray-400'} ${hasNoRecords ? 'cursor-pointer hover:bg-gray-100' : ''}`}
                              onClick={() => {
                                if (hasNoRecords) {
                                  setAbsenceModal({ employeeId: emp.id, date: dateForAbsence, day });
                                }
                              }}
                            >
                              {clockOut ? formatTime(clockOut.timestamp) : '-'}
                            </td>
                          ];
                        })}
                      </tr>
                    );
                  });
                })()}
              </tbody>
            </table>
          </div>
        ) : (
          /* Original card-style view for single employee */
          Object.keys(groupedRecords).length === 0 ? (
            <p className="text-gray-500 text-center py-4">No attendance records this month</p>
          ) : (
            <div className="space-y-4">
              {Object.entries(groupedRecords)
                .sort(([a], [b]) => new Date(b.split('-').reverse().join('-')).getTime() - new Date(a.split('-').reverse().join('-')).getTime())
                .map(([date, dayRecords]) => (
                  <div key={date} className="border rounded-lg overflow-hidden">
                    <div className="bg-gray-50 px-4 py-2 font-medium text-sm text-gray-700">{date}</div>
                    <div className="divide-y">
                      {dayRecords.map((record) => (
                        <div key={record.id} className="px-4 py-3 flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className={`p-2 rounded-full ${
                              record.clockType === 'clock_in' ? 'bg-green-100' : 
                              record.clockType === 'clock_out' ? 'bg-red-100' : 'bg-purple-100'
                            }`}>
                              {record.clockType === 'clock_in' ? (
                                <LogIn className="h-4 w-4 text-green-600" />
                              ) : record.clockType === 'clock_out' ? (
                                <LogOut className="h-4 w-4 text-red-600" />
                              ) : (
                                <Calendar className="h-4 w-4 text-purple-600" />
                              )}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-medium">
                                  {record.clockType === 'clock_in' ? 'Clock In' : 
                                   record.clockType === 'clock_out' ? 'Clock Out' : 'Weekly Off'}
                                </span>
                                <span className="text-gray-500 text-sm">{formatTime(record.timestamp)}</span>
                                {record.approvalStatus === 'pending' && (
                                  <span className="px-2 py-0.5 text-xs bg-yellow-100 text-yellow-800 rounded-full">Pending</span>
                                )}
                                {record.dolphinDetected && record.clockType !== 'weekly_off' && (
                                  <span className="px-2 py-0.5 text-xs bg-blue-100 text-blue-800 rounded-full flex items-center gap-1">
                                    <MapPin className="h-3 w-3" /> At Office
                                  </span>
                                )}
                              </div>
                              {record.notes && (
                                <div className="text-sm text-gray-500">{record.notes}</div>
                              )}
                              {isAdmin && (
                                <div className="text-xs text-gray-700 font-medium">{getEmployeeName(record.employeeId)}</div>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => {
                                setEditingRecord(record);
                                setEditNotes(record.notes || "");
                                // Pre-fill date+time in IST from the record's UTC timestamp
                                const IST = new Date(new Date(record.timestamp).getTime() + 5.5 * 60 * 60 * 1000);
                                setEditDate(IST.toISOString().split('T')[0]);
                                setEditTime(`${String(IST.getUTCHours()).padStart(2,'0')}:${String(IST.getUTCMinutes()).padStart(2,'0')}`);
                              }}
                              className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                            {isAdmin && (
                              <button
                                onClick={() => setDeleteConfirmId(record.id)}
                                className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          )
        )}
      </div>

      {/* Post-submission banner — shown immediately after clocking in/out */}
      {!isAdmin && submissionBanner && (
        <div className={`rounded-xl p-5 border-2 ${
          submissionBanner.type === 'approved'
            ? 'bg-green-50 border-green-400'
            : 'bg-amber-50 border-amber-400'
        }`}>
          <div className="flex items-start gap-3">
            <span className="text-3xl">{submissionBanner.type === 'approved' ? '✅' : '⏳'}</span>
            <div className="flex-1">
              {submissionBanner.type === 'approved' ? (
                <>
                  <p className="font-bold text-green-800 text-base">
                    {submissionBanner.clockType === 'clock_in' ? 'Clock In' : 'Clock Out'} recorded successfully
                  </p>
                  <p className="text-green-700 text-sm mt-1">You were detected at your office — attendance is auto-approved.</p>
                </>
              ) : (
                <>
                  <p className="font-bold text-amber-800 text-base">
                    {submissionBanner.clockType === 'clock_in' ? 'Clock In' : 'Clock Out'} sent for admin approval
                  </p>
                  <p className="text-amber-700 text-sm mt-1">
                    Your attendance was recorded but needs admin approval because your location could not be verified at the office. Please wait — you will appear in today's record once approved.
                  </p>
                </>
              )}
            </div>
            <button onClick={() => setSubmissionBanner(null)} className="text-gray-400 hover:text-gray-600 text-xl font-bold leading-none">×</button>
          </div>
        </div>
      )}

      {/* Today's Shift Status Card — employee view only */}
      {!isAdmin && (() => {
        // Use a 30-hour window so post-midnight clock-outs are always visible
        const thirtyHoursAgo = Date.now() - 30 * 60 * 60 * 1000;
        const shiftRecords = myRecords.filter(r => new Date(r.timestamp).getTime() >= thirtyHoursAgo);
        // Find the most recent clock-in, then only accept a clock-out that came AFTER it
        const clockIn  = shiftRecords.find(r => r.clockType === 'clock_in');
        const clockInTime = clockIn ? new Date(clockIn.timestamp).getTime() : 0;
        const clockOut = shiftRecords.find(r => r.clockType === 'clock_out' && new Date(r.timestamp).getTime() > clockInTime);
        const pendingIn  = shiftRecords.find(r => r.clockType === 'clock_in'  && r.approvalStatus === 'pending');
        const pendingOut = shiftRecords.find(r => r.clockType === 'clock_out' && r.approvalStatus === 'pending' && new Date(r.timestamp).getTime() > clockInTime);

        const bothDone = clockIn && clockOut;
        const onlyIn   = clockIn && !clockOut;
        const neitherYet = !clockIn && !clockOut;

        if (neitherYet) return null; // Nothing to show yet — don't clutter the screen

        return (
          <div className={`rounded-lg shadow p-4 border ${
            bothDone ? 'bg-green-50 border-green-200' :
            onlyIn   ? 'bg-blue-50  border-blue-200'  :
                       'bg-gray-50  border-gray-200'
          }`}>
            <h2 className={`text-sm font-semibold mb-2 flex items-center gap-2 ${
              bothDone ? 'text-green-800' : onlyIn ? 'text-blue-800' : 'text-gray-700'
            }`}>
              <Clock className="h-4 w-4" />
              Today's Shift Status
            </h2>
            <div className="flex flex-col gap-1.5">
              {clockIn ? (
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-2 text-sm">
                    <LogIn className="h-4 w-4 text-green-600" />
                    <span className="font-medium text-green-800">Clocked in</span>
                    <span className="text-gray-600">at {formatTime(clockIn.timestamp)}</span>
                  </div>
                  {pendingIn && (
                    <div className="ml-6 flex items-center gap-1.5 text-amber-700 bg-amber-100 border border-amber-300 rounded-lg px-2 py-1 text-xs font-semibold">
                      ⏳ Waiting for admin approval — not yet confirmed
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-sm text-gray-400">
                  <LogIn className="h-4 w-4" />
                  <span>Not clocked in</span>
                </div>
              )}
              {clockOut ? (
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-2 text-sm">
                    <LogOut className="h-4 w-4 text-red-600" />
                    <span className="font-medium text-red-800">Clocked out</span>
                    <span className="text-gray-600">at {formatTime(clockOut.timestamp)}</span>
                    {new Date(clockOut.timestamp).getHours() < 6 && (
                      <span className="text-xs text-gray-400">(after midnight — counted as yesterday's shift)</span>
                    )}
                  </div>
                  {pendingOut && (
                    <div className="ml-6 flex items-center gap-1.5 text-amber-700 bg-amber-100 border border-amber-300 rounded-lg px-2 py-1 text-xs font-semibold">
                      ⏳ Waiting for admin approval — not yet confirmed
                    </div>
                  )}
                </div>
              ) : clockIn ? (
                <div className="flex items-center gap-2 text-sm text-gray-400">
                  <LogOut className="h-4 w-4" />
                  <span>Not clocked out yet</span>
                </div>
              ) : null}
            </div>
            {bothDone && !pendingIn && !pendingOut && (
              <p className="text-xs text-green-700 mt-2">✓ Your attendance for today is fully registered.</p>
            )}
            {(pendingIn || pendingOut) && (
              <p className="text-xs text-amber-700 mt-2 font-medium">⏳ Your attendance is saved and waiting for admin to approve it.</p>
            )}
          </div>
        );
      })()}

      {/* GPS-Based Attendance Form */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Navigation className="h-5 w-5 text-blue-600" />
          Mark Attendance
        </h2>

        {/* Admin: Employee selector inside the form */}
        {isAdmin && (
          <div className="mb-4 space-y-1">
            <label className="block text-sm font-medium text-gray-700">Record for Employee</label>
            <select
              value={selectedEmployeeId}
              onChange={e => setSelectedEmployeeId(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="all">— Select an employee —</option>
              {employees.filter(e => e.active !== false).map(emp => (
                <option key={emp.id} value={emp.id}>{emp.name}</option>
              ))}
            </select>
          </div>
        )}
        
        {/* Location Status */}
        <div className={`mb-4 p-4 rounded-lg ${
          isCapturingLocation ? 'bg-blue-50 border border-blue-200' :
          locationError ? 'bg-red-50 border border-red-200' :
          isAtDolphin ? 'bg-green-50 border border-green-200' :
          'bg-yellow-50 border border-yellow-200'
        }`}>
          <div className="flex items-center gap-3">
            <MapPin className={`h-6 w-6 ${
              isCapturingLocation ? 'text-blue-500 animate-pulse' :
              locationError ? 'text-red-500' :
              isAtDolphin ? 'text-green-500' :
              'text-yellow-500'
            }`} />
            <div className="flex-1">
              {isCapturingLocation ? (
                <div className="text-blue-700">
                  <span className="font-medium">Getting your location...</span>
                  <p className="text-sm">Please wait while we verify your position</p>
                </div>
              ) : locationError ? (
                <div className="text-red-700">
                  <span className="font-medium">Location Error</span>
                  <p className="text-sm">{locationError}</p>
                  <button 
                    onClick={fetchLocation}
                    className="text-sm underline mt-1"
                  >
                    Try again
                  </button>
                </div>
              ) : isAtDolphin ? (
                <div className="text-green-700">
                  <span className="font-medium">At {nearestOfficeName} ✓</span>
                  <p className="text-sm">You are {distanceFromDolphin}m away - attendance will be auto-approved</p>
                </div>
              ) : (
                <div className="text-yellow-700">
                  <span className="font-medium">Off-site Location</span>
                  <p className="text-sm">You are {distanceFromDolphin}m from {nearestOfficeName} - requires admin approval</p>
                </div>
              )}
            </div>
            {!isCapturingLocation && (
              <button
                onClick={fetchLocation}
                className="p-2 hover:bg-white/50 rounded-lg"
                title="Refresh location"
              >
                <Navigation className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => setClockType('clock_in')}
              className={`flex-1 py-3 px-4 rounded-lg font-medium flex items-center justify-center gap-2 ${
                clockType === 'clock_in'
                  ? 'bg-green-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <LogIn className="h-5 w-5" />
              Clock In
            </button>
            <button
              type="button"
              onClick={() => setClockType('clock_out')}
              className={`flex-1 py-3 px-4 rounded-lg font-medium flex items-center justify-center gap-2 ${
                clockType === 'clock_out'
                  ? 'bg-red-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <LogOut className="h-5 w-5" />
              Clock Out
            </button>
          </div>

          {/* Without location note */}
          {!isCapturingLocation && (!latitude || !longitude || locationError) && (
            <div className="bg-amber-100 border border-amber-400 rounded-lg p-3 text-sm text-amber-900">
              <p className="font-semibold">⚠️ GPS not detected</p>
              <p className="mt-1">Your location could not be read. If you are inside the building, tap <strong>Retry GPS</strong> first — it only takes a few seconds and will auto-approve your attendance.</p>
              <button
                type="button"
                onClick={fetchLocation}
                className="mt-2 px-3 py-1.5 bg-amber-600 text-white rounded-lg text-sm font-medium hover:bg-amber-700 flex items-center gap-1"
              >
                <Navigation className="h-4 w-4" />
                Retry GPS
              </button>
            </div>
          )}

          {/* Admin message - use filter dropdown above */}
          {isAdmin && selectedEmployeeId === "all" && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-sm text-yellow-800">
              Select an employee from the "Filter by Employee" dropdown above to record attendance for them.
            </div>
          )}
          {isAdmin && selectedEmployeeId !== "all" && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 space-y-2">
              <p className="text-sm text-blue-800">
                Recording attendance for: <span className="font-semibold">{employees.find(e => e.id === selectedEmployeeId)?.name}</span>
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <label className="text-sm text-blue-800 font-medium whitespace-nowrap">Date:</label>
                  <input
                    type="date"
                    value={adminDate}
                    max={new Date().toISOString().split('T')[0]}
                    onChange={e => setAdminDate(e.target.value)}
                    className="border border-blue-300 rounded-md px-2 py-1 text-sm bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-400"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm text-blue-800 font-medium whitespace-nowrap">Time:</label>
                  <input
                    type="time"
                    value={adminTime}
                    onChange={e => setAdminTime(e.target.value)}
                    className="border border-blue-300 rounded-md px-2 py-1 text-sm bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-400"
                  />
                </div>
                <span className="text-xs text-blue-600 font-medium">Will be auto-approved</span>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label htmlFor="notes" className="block text-sm font-medium text-gray-700">
              Notes (optional)
            </label>
            <input
              type="text"
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add any notes..."
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {(() => {
            const noGps = !isCapturingLocation && (!latitude || !longitude);
            // Only block Clock In when GPS is missing — Clock Out is always allowed
            // (employee already proved presence at Clock In; GPS failure shouldn't trap them)
            const blockForNoGps = noGps && clockType === 'clock_in';
            const buttonColor = blockForNoGps
              ? 'bg-amber-500 hover:bg-amber-600 text-white disabled:bg-amber-300'
              : noGps
                ? 'bg-amber-500 hover:bg-amber-600 text-white disabled:bg-amber-300'
                : clockType === 'clock_in'
                  ? 'bg-green-600 hover:bg-green-700 text-white disabled:bg-green-300'
                  : 'bg-red-600 hover:bg-red-700 text-white disabled:bg-red-300';
            return (
              <button
                type="submit"
                disabled={createRecordMutation.isPending || isCapturingLocation || blockForNoGps || (isAdmin && selectedEmployeeId === "all")}
                className={`w-full py-4 px-4 rounded-lg font-medium flex items-center justify-center gap-2 text-lg ${buttonColor}`}
              >
                {createRecordMutation.isPending ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Recording...
                  </>
                ) : isCapturingLocation ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Getting Location...
                  </>
                ) : blockForNoGps ? (
                  <>
                    <Navigation className="h-5 w-5" />
                    Tap "Retry GPS" above first
                  </>
                ) : noGps ? (
                  <>
                    <LogOut className="h-5 w-5" />
                    Clock Out (needs approval)
                  </>
                ) : (
                  <>
                    {clockType === 'clock_in' ? <LogIn className="h-5 w-5" /> : <LogOut className="h-5 w-5" />}
                    {clockType === 'clock_in' ? 'Clock In' : 'Clock Out'}
                  </>
                )}
              </button>
            );
          })()}
        </form>

        {/* Weekly Off Button - only for entitled employees */}
        {isWeeklyOffEntitled && (
          <div className="mt-4 pt-4 border-t border-gray-200">
            <p className="text-sm text-gray-600 mb-3">Taking a weekly day off? Mark it here (no location needed):</p>
            <button
              type="button"
              onClick={handleWeeklyOff}
              disabled={createRecordMutation.isPending || (isAdmin && selectedEmployeeId === "all")}
              className="w-full py-3 px-4 rounded-lg font-medium flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 text-white disabled:bg-purple-300"
            >
              {createRecordMutation.isPending ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Recording...
                </>
              ) : (
                <>
                  <Calendar className="h-5 w-5" />
                  Mark Weekly Off
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Edit Notes Modal */}
      {editingRecord && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setEditingRecord(null)}>
          <div className="bg-white rounded-lg p-6 max-w-md w-full" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-semibold mb-1">Edit Attendance Record</h3>
            <p className="text-sm text-gray-500 mb-4">
              {editingRecord.clockType === 'clock_in' ? '🟢 Clock In' : editingRecord.clockType === 'clock_out' ? '🔴 Clock Out' : 'Weekly Off'}
              {' — '}{employees.find(e => e.id === editingRecord.employeeId)?.name || 'Employee'}
            </p>

            {/* Date + Time (admin only) */}
            {isAdmin && (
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
                  ⚠️ Changing the date/time will also update any linked overtime records.
                </p>
              </div>
            )}

            <div className="mb-4">
              <label className="block text-xs font-medium text-gray-600 mb-1">Notes (optional)</label>
              <input
                type="text"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Add notes..."
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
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
                  // Build IST→UTC timestamp if admin changed date/time
                  let timestamp: string | undefined;
                  if (isAdmin && editDate && editTime) {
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

      {/* Add Clock In/Out Modal (admin only) */}
      {addingRecord && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setAddingRecord(null)}>
          <div className="bg-white rounded-lg p-6 max-w-md w-full" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-semibold mb-1">
              Add {addingRecord.clockType === 'clock_out' ? 'Clock Out' : 'Clock In'}
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              {employees.find(e => e.id === addingRecord.employeeId)?.name || 'Employee'} — {addingRecord.baseDate}
            </p>
            <div className="flex items-center gap-3 mb-4">
              <div className="flex-1">
                <label className="block text-xs font-medium text-gray-600 mb-1">Date (IST)</label>
                <input
                  type="date"
                  value={addDate}
                  max={new Date().toISOString().split('T')[0]}
                  onChange={e => setAddDate(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex-1">
                <label className="block text-xs font-medium text-gray-600 mb-1">Time (IST)</label>
                <input
                  type="time"
                  value={addTime}
                  onChange={e => setAddTime(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => { setAddingRecord(null); setAddDate(""); setAddTime(""); }}
                className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (!addDate || !addTime) return;
                  const [h, m] = addTime.split(':').map(Number);
                  const [yr, mo, dy] = addDate.split('-').map(Number);
                  const istMs = Date.UTC(yr, mo - 1, dy, h, m, 0, 0);
                  const customTimestamp = new Date(istMs - 330 * 60 * 1000).toISOString();
                  adminAddMutation.mutate({ clockType: addingRecord.clockType, employeeId: addingRecord.employeeId, customTimestamp });
                }}
                disabled={!addDate || !addTime || adminAddMutation.isPending}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-blue-300"
              >
                {adminAddMutation.isPending ? 'Saving...' : 'Add Record'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Attendance Data (Super Admin only) */}
      {isSuperAdmin && (
        <div className="bg-red-50 border border-red-200 rounded-lg shadow p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-red-800">Clear Attendance Data</h2>
              <p className="text-sm text-red-600">Delete all attendance records for a specific month (experimental data cleanup)</p>
            </div>
            <button
              onClick={() => setShowClearMonthDialog(true)}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 flex items-center gap-2"
            >
              <Trash2 className="h-4 w-4" />
              Clear Month
            </button>
          </div>
        </div>
      )}

      {/* Clear Month Confirmation Dialog */}
      {showClearMonthDialog && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowClearMonthDialog(false)}>
          <div className="bg-white rounded-lg p-6 max-w-md w-full" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-semibold mb-4 text-red-800">Clear Attendance Data</h3>
            <p className="text-sm text-gray-600 mb-4">This will permanently delete all attendance records for the selected month. This action cannot be undone.</p>
            
            <div className="flex gap-4 mb-6">
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 mb-1">Month</label>
                <select
                  value={clearMonth}
                  onChange={(e) => setClearMonth(parseInt(e.target.value))}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500"
                >
                  <option value={1}>January</option>
                  <option value={2}>February</option>
                  <option value={3}>March</option>
                  <option value={4}>April</option>
                  <option value={5}>May</option>
                  <option value={6}>June</option>
                  <option value={7}>July</option>
                  <option value={8}>August</option>
                  <option value={9}>September</option>
                  <option value={10}>October</option>
                  <option value={11}>November</option>
                  <option value={12}>December</option>
                </select>
              </div>
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 mb-1">Year</label>
                <select
                  value={clearYear}
                  onChange={(e) => setClearYear(parseInt(e.target.value))}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500"
                >
                  <option value={2025}>2025</option>
                  <option value={2026}>2026</option>
                  <option value={2027}>2027</option>
                </select>
              </div>
            </div>
            
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowClearMonthDialog(false)}
                className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={() => clearMonthMutation.mutate({ year: clearYear, month: clearMonth })}
                disabled={clearMonthMutation.isPending}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 flex items-center gap-2"
              >
                {clearMonthMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    Delete All Records
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setDeleteConfirmId(null)}>
          <div className="bg-white rounded-lg p-6 max-w-md w-full" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-semibold mb-2">Delete Attendance Record?</h3>
            <p className="text-gray-600 mb-4">This action cannot be undone.</p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={() => deleteRecordMutation.mutate(deleteConfirmId)}
                disabled={deleteRecordMutation.isPending}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:bg-red-300"
              >
                {deleteRecordMutation.isPending ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mark Absence Modal */}
      {absenceModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setAbsenceModal(null)}>
          <div className="bg-white rounded-lg p-6 max-w-md w-full" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-semibold mb-2">Mark Absence</h3>
            <p className="text-gray-600 mb-4">
              Mark <strong>{employees.find(e => e.id === absenceModal.employeeId)?.name}</strong> as absent on <strong>{absenceModal.date}</strong>
            </p>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Absence Type</label>
                <div className="space-y-2">
                  <label className="flex items-center gap-3 p-3 border rounded-lg cursor-pointer hover:bg-gray-50">
                    <input
                      type="radio"
                      name="absenceType"
                      value="with_intimation"
                      checked={absenceType === 'with_intimation'}
                      onChange={() => setAbsenceType('with_intimation')}
                      className="w-4 h-4"
                    />
                    <div>
                      <span className="font-medium text-orange-700">Absent With Intimation (AWI)</span>
                      <p className="text-xs text-gray-500">Employee informed about the absence in advance</p>
                    </div>
                  </label>
                  <label className="flex items-center gap-3 p-3 border border-red-200 rounded-lg cursor-pointer hover:bg-red-50 bg-red-50/50">
                    <input
                      type="radio"
                      name="absenceType"
                      value="without_intimation"
                      checked={absenceType === 'without_intimation'}
                      onChange={() => setAbsenceType('without_intimation')}
                      className="w-4 h-4"
                    />
                    <div>
                      <span className="font-medium text-red-700">Absent Without Intimation (AWOI)</span>
                      <p className="text-xs text-red-600 font-medium">2x penalty applied - days count as double in leave deduction</p>
                    </div>
                  </label>
                </div>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes (optional)</label>
                <textarea
                  value={absenceNotes}
                  onChange={(e) => setAbsenceNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  rows={2}
                  placeholder="Add any notes..."
                />
              </div>
            </div>
            
            <div className="flex justify-end gap-2 mt-6">
              <button
                onClick={() => {
                  setAbsenceModal(null);
                  setAbsenceNotes("");
                  setAbsenceType('with_intimation');
                }}
                className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  createAbsenceMutation.mutate({
                    employeeId: absenceModal.employeeId,
                    date: absenceModal.date,
                    absenceType: absenceType,
                    notes: absenceNotes || undefined,
                  });
                }}
                disabled={createAbsenceMutation.isPending}
                className={`px-4 py-2 text-white rounded-lg disabled:opacity-50 ${
                  absenceType === 'without_intimation' 
                    ? 'bg-red-600 hover:bg-red-700' 
                    : 'bg-orange-600 hover:bg-orange-700'
                }`}
              >
                {createAbsenceMutation.isPending ? 'Saving...' : 'Mark as Absent'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
