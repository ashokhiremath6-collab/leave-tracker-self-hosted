import { useState, useRef, useMemo, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "../lib/queryClient";
import { useAuth } from "../hooks/useAuth";
import { Clock, MapPin, Camera, Loader2, Trash2, Edit, LogIn, LogOut, X, History, Calendar, Check, XCircle, AlertCircle } from "lucide-react";
import { useUpload } from "../hooks/use-upload";
import { Link } from "wouter";
import { useTenant } from "../contexts/TenantContext";
import heic2any from "heic2any";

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
  
  const [clockType, setClockType] = useState<'clock_in' | 'clock_out'>('clock_in');
  const [notes, setNotes] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [isCapturingLocation, setIsCapturingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [viewingPhoto, setViewingPhoto] = useState<{ url: string; latitude: number | null; longitude: number | null; timestamp: string } | null>(null);
  const [convertedPhotoUrl, setConvertedPhotoUrl] = useState<string | null>(null);
  const [isConvertingPhoto, setIsConvertingPhoto] = useState(false);
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [editNotes, setEditNotes] = useState("");
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("all");
  const [recordForEmployeeId, setRecordForEmployeeId] = useState<string>(""); // Admin: which employee to record for
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [debugLog, setDebugLog] = useState<string[]>([]);
  
  const addDebug = (msg: string) => {
    setDebugLog(prev => [...prev.slice(-9), `${new Date().toLocaleTimeString()}: ${msg}`]);
  };
  
  // Android camera bug workaround: Poll for files when page becomes visible again
  const processFileRef = useRef<(file: File) => Promise<void>>();
  
  useEffect(() => {
    const fileInput = fileInputRef.current;
    if (!fileInput) return;
    
    // Store the file processing function for use in event handlers
    processFileRef.current = async (file: File) => {
      addDebug(`Processing: ${file.name}, ${file.size} bytes`);
      setLocationError(null);
      
      if (!latitude || !longitude) {
        addDebug("Getting location...");
        if (navigator.geolocation) {
          setIsCapturingLocation(true);
          navigator.geolocation.getCurrentPosition(
            (position) => {
              setLatitude(position.coords.latitude);
              setLongitude(position.coords.longitude);
              setIsCapturingLocation(false);
              addDebug("Location captured");
            },
            (error) => {
              setLocationError('Location not available');
              setIsCapturingLocation(false);
              addDebug(`Location error: ${error.message}`);
            },
            { enableHighAccuracy: true, timeout: 10000 }
          );
        }
      }
      
      try {
        addDebug("Converting to JPEG...");
        const jpegFile = await convertToJpeg(file);
        addDebug(`Converted: ${jpegFile.size} bytes`);
        
        const reader = new FileReader();
        reader.onload = (loadEvent) => {
          const dataUrl = loadEvent.target?.result as string;
          addDebug(`Preview: ${dataUrl ? dataUrl.length + ' chars' : 'null'}`);
          setPhotoPreview(dataUrl);
        };
        reader.readAsDataURL(jpegFile);
        
        addDebug("Uploading...");
        await uploadFile(jpegFile);
        addDebug("Upload complete");
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      } catch (error) {
        addDebug(`Error: ${error instanceof Error ? error.message : 'Unknown'}`);
      }
    };
    
    // Input event handler (different from change event)
    const handleInputEvent = (e: Event) => {
      addDebug("input event fired");
      const input = e.target as HTMLInputElement;
      if (input.files && input.files.length > 0) {
        processFileRef.current?.(input.files[0]);
      }
    };
    
    // Visibility change handler - poll for files when returning from camera
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        addDebug("Page visible - checking files");
        setTimeout(() => {
          if (fileInputRef.current?.files && fileInputRef.current.files.length > 0) {
            addDebug(`Found file: ${fileInputRef.current.files[0].name}`);
            processFileRef.current?.(fileInputRef.current.files[0]);
          }
        }, 500);
      }
    };
    
    // Focus handler - another way to detect return from camera
    const handleFocus = () => {
      addDebug("Window focused - checking files");
      setTimeout(() => {
        if (fileInputRef.current?.files && fileInputRef.current.files.length > 0) {
          addDebug(`Found file on focus: ${fileInputRef.current.files[0].name}`);
          processFileRef.current?.(fileInputRef.current.files[0]);
        }
      }, 500);
    };
    
    fileInput.addEventListener('input', handleInputEvent);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    
    return () => {
      fileInput.removeEventListener('input', handleInputEvent);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [latitude, longitude, uploadFile]);
  
  // Pre-fetch location on page load so it's ready instantly when user takes a photo
  useEffect(() => {
    if (navigator.geolocation) {
      setIsCapturingLocation(true);
      navigator.geolocation.getCurrentPosition(
        (position) => {
          console.log('Pre-fetched location:', position.coords.latitude, position.coords.longitude);
          setLatitude(position.coords.latitude);
          setLongitude(position.coords.longitude);
          setIsCapturingLocation(false);
        },
        (error) => {
          console.log('Could not pre-fetch location:', error.message);
          setLocationError('Location not available');
          setIsCapturingLocation(false);
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    }
  }, []);
  
  const { uploadFile, isUploading } = useUpload({
    onSuccess: (response) => {
      addDebug(`photoUrl set: ${response.objectPath.substring(0, 30)}...`);
      setPhotoUrl(response.objectPath);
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

  // Filter to current month only and exclude rejected records
  const currentMonthRecords = useMemo(() => {
    return employeeFilteredRecords.filter(record => 
      isCurrentMonth(record.timestamp) && record.approvalStatus !== 'rejected'
    );
  }, [employeeFilteredRecords]);

  // Generate monthly calendar for current month
  const monthlyCalendar = useMemo(() => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    
    const presentDatesSet = new Set(currentMonthRecords.map(r => {
      const date = new Date(r.timestamp);
      return date.getDate();
    }));
    
    const days: { date: number; dayName: string; fullDate: string; status: 'present' | 'absent' | 'holiday'; isSunday: boolean }[] = [];
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(currentYear, currentMonth, day);
      const dayOfWeek = date.getDay();
      const isSunday = dayOfWeek === 0;
      const isPresent = presentDatesSet.has(day);
      
      let status: 'present' | 'absent' | 'holiday';
      if (isSunday) {
        status = 'holiday';
      } else if (isPresent) {
        status = 'present';
      } else {
        status = 'absent';
      }
      
      days.push({
        date: day,
        dayName: dayNames[dayOfWeek],
        fullDate: `${String(day).padStart(2, '0')}-${months[currentMonth]}-${currentYear}`,
        status,
        isSunday,
      });
    }
    
    return days;
  }, [currentMonthRecords]);

  // Calculate monthly summary
  const monthlySummary = useMemo(() => {
    const clockIns = currentMonthRecords.filter(r => r.clockType === 'clock_in').length;
    const clockOuts = currentMonthRecords.filter(r => r.clockType === 'clock_out').length;
    
    // Count unique days with any attendance record
    const uniqueDays = new Set(
      currentMonthRecords.map(r => formatDate(r.timestamp))
    ).size;
    
    // Calculate working days, holidays, present, absent
    const totalDays = monthlyCalendar.length;
    const weeklyHolidays = monthlyCalendar.filter(d => d.isSunday).length;
    const workingDays = totalDays - weeklyHolidays;
    const daysPresent = monthlyCalendar.filter(d => d.status === 'present').length;
    const daysAbsent = monthlyCalendar.filter(d => d.status === 'absent').length;
    
    return { 
      clockIns, 
      clockOuts, 
      daysPresent: uniqueDays,
      totalDays,
      workingDays,
      weeklyHolidays,
      presentDays: daysPresent,
      absentDays: daysAbsent,
    };
  }, [currentMonthRecords, monthlyCalendar]);

  const createRecordMutation = useMutation({
    mutationFn: async (data: { clockType: string; photoUrl: string; latitude?: number; longitude?: number; notes?: string; employeeId?: string }) => {
      addDebug(`Saving: ${data.clockType}`);
      const response = await apiRequest('/api/attendance', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      addDebug(`Saved! ID: ${response?.id || 'unknown'}`);
      return response;
    },
    onSuccess: (data) => {
      addDebug(`Success! Refreshing...`);
      queryClient.invalidateQueries({ queryKey: ['/api/attendance'] });
      queryClient.invalidateQueries({ queryKey: ['/api/attendance/my'] });
      queryClient.invalidateQueries({ queryKey: ['/api/attendance/pending'] });
      resetForm();
      setRecordForEmployeeId("");
      alert("Attendance recorded successfully!");
    },
    onError: (error: Error) => {
      addDebug(`Save error: ${error.message}`);
      console.error('Failed to create attendance:', error);
      alert(`Failed to record attendance: ${error.message}`);
    },
  });

  const updateRecordMutation = useMutation({
    mutationFn: async ({ id, notes }: { id: string; notes: string }) => {
      return apiRequest(`/api/attendance/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ notes }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/attendance'] });
      queryClient.invalidateQueries({ queryKey: ['/api/attendance/my'] });
      setEditingRecord(null);
      setEditNotes("");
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

  const resetForm = () => {
    setClockType('clock_in');
    setNotes("");
    setPhotoUrl(null);
    setPhotoPreview(null);
    setLatitude(null);
    setLongitude(null);
    setLocationError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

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

  const convertToJpeg = (file: File): Promise<File> => {
    return new Promise((resolve, reject) => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSize = 1920;
        let width = img.width;
        let height = img.height;
        
        if (width > maxSize || height > maxSize) {
          if (width > height) {
            height = (height / width) * maxSize;
            width = maxSize;
          } else {
            width = (width / height) * maxSize;
            height = maxSize;
          }
        }
        
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Failed to get canvas context'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        
        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error('Failed to convert image'));
            return;
          }
          const jpegFile = new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), {
            type: 'image/jpeg',
            lastModified: file.lastModified,
          });
          resolve(jpegFile);
        }, 'image/jpeg', 0.85);
      };
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = URL.createObjectURL(file);
    });
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    addDebug("onChange triggered");
    const file = e.target.files?.[0];
    if (!file) {
      addDebug("ERROR: No file in event");
      return;
    }
    
    addDebug(`File: ${file.name}, ${file.type}, ${file.size} bytes`);
    setLocationError(null);
    
    // If we don't have location yet, try to get it now
    if (!latitude || !longitude) {
      addDebug("Getting location...");
      if (navigator.geolocation) {
        setIsCapturingLocation(true);
        navigator.geolocation.getCurrentPosition(
          (position) => {
            setLatitude(position.coords.latitude);
            setLongitude(position.coords.longitude);
            setIsCapturingLocation(false);
            addDebug("Location captured");
          },
          (error) => {
            setLocationError('Location not available');
            setIsCapturingLocation(false);
            addDebug(`Location error: ${error.message}`);
          },
          { enableHighAccuracy: true, timeout: 10000 }
        );
      }
    }
    
    // Convert to JPEG and upload
    try {
      addDebug("Converting to JPEG...");
      const jpegFile = await convertToJpeg(file);
      addDebug(`Converted: ${jpegFile.size} bytes`);
      
      const reader = new FileReader();
      reader.onload = (loadEvent) => {
        const dataUrl = loadEvent.target?.result as string;
        addDebug(`Preview: ${dataUrl ? dataUrl.length + ' chars' : 'null'}`);
        setPhotoPreview(dataUrl);
      };
      reader.readAsDataURL(jpegFile);
      
      addDebug("Uploading...");
      await uploadFile(jpegFile);
      addDebug("Upload complete");
      // Reset file input so it can be used again
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (error) {
      addDebug(`Error: ${error instanceof Error ? error.message : 'Unknown'}`);
      // Fallback: try uploading original file
      const reader = new FileReader();
      reader.onload = (loadEvent) => {
        setPhotoPreview(loadEvent.target?.result as string);
      };
      reader.readAsDataURL(file);
      await uploadFile(file);
      // Reset file input so it can be used again
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoUrl) {
      alert("Please take or upload a photo");
      return;
    }
    if (isAdmin && selectedEmployeeId === "all") {
      alert("Please select an employee from the filter dropdown to record attendance for");
      return;
    }
    console.log('Submitting attendance with coordinates:', { latitude, longitude });
    createRecordMutation.mutate({
      clockType,
      photoUrl,
      latitude: latitude || undefined,
      longitude: longitude || undefined,
      notes: notes || undefined,
      employeeId: isAdmin ? selectedEmployeeId : undefined,
    });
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

      {/* Monthly Summary - Show detailed view when employee is selected */}
      {isAdmin && selectedEmployeeId !== "all" ? (
        <>
          {/* Employee Summary Cards */}
          <div className="bg-gray-100 rounded-lg p-6">
            <h3 className="text-sm font-medium text-gray-600 mb-3">
              {getCurrentMonthName()} {getCurrentYear()} Summary - {employees.find(e => e.id === selectedEmployeeId)?.name}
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
                {getCurrentMonthName()} {getCurrentYear()} - Daily Breakdown
              </h3>
            </div>
            <div className="overflow-x-auto max-h-96">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50 sticky top-0">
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
        </>
      ) : (
        <div className="bg-gradient-to-r from-blue-500 to-blue-600 rounded-lg shadow p-6 text-white">
          <div className="flex items-center gap-2 mb-4">
            <Calendar className="h-5 w-5" />
            <h2 className="text-lg font-semibold">
              {getCurrentMonthName()} {getCurrentYear()} Summary
            </h2>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-white/20 rounded-lg p-4 text-center">
              <div className="text-3xl font-bold">{monthlySummary.daysPresent}</div>
              <div className="text-sm opacity-90">Days Present</div>
            </div>
            <div className="bg-white/20 rounded-lg p-4 text-center">
              <div className="text-3xl font-bold">{monthlySummary.clockIns}</div>
              <div className="text-sm opacity-90">Clock Ins</div>
            </div>
            <div className="bg-white/20 rounded-lg p-4 text-center">
              <div className="text-3xl font-bold">{monthlySummary.clockOuts}</div>
              <div className="text-sm opacity-90">Clock Outs</div>
            </div>
          </div>
          <p className="text-xs mt-4 opacity-75">Select an employee to see detailed breakdown</p>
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
                    <button
                      onClick={() => handleViewPhoto(record.photoUrl, record.latitude, record.longitude, record.timestamp)}
                      className="h-12 w-12 rounded-lg bg-gray-100 flex items-center justify-center hover:bg-gray-200 overflow-hidden"
                    >
                      <Camera className="h-5 w-5 text-gray-400" />
                    </button>
                    <div>
                      <div className="font-medium">{getEmployeeName(record.employeeId)}</div>
                      <div className="flex items-center gap-2 text-sm">
                        {record.clockType === 'clock_in' ? (
                          <span className="text-green-600">Clock In</span>
                        ) : (
                          <span className="text-red-600">Clock Out</span>
                        )}
                        <span className="text-gray-500">at {formatTime(record.timestamp)}</span>
                      </div>
                      <div className="text-xs text-gray-400">{formatDate(record.timestamp)}</div>
                      {!record.dolphinDetected && (
                        <div className="text-xs text-orange-600 mt-1">Location not within Dolphin building area</div>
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

      {/* Current Month Attendance Records */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-4">
          {isAdmin 
            ? selectedEmployeeId === "all" 
              ? `All Attendance - ${getCurrentMonthName()}` 
              : `${employees.find(e => e.id === selectedEmployeeId)?.name || 'Employee'} - ${getCurrentMonthName()}`
            : `My Attendance - ${getCurrentMonthName()}`}
        </h2>
        
        {Object.keys(groupedRecords).length === 0 ? (
          <p className="text-gray-500 text-center py-8">No attendance records this month</p>
        ) : (
          <div className="space-y-6">
            {Object.entries(groupedRecords).map(([date, dateRecords]) => (
              <div key={date} className="border rounded-lg overflow-hidden">
                <div className="bg-gray-50 px-4 py-2 font-medium text-gray-700">
                  {date}
                </div>
                <div className="divide-y">
                  {dateRecords.map((record) => (
                    <div key={record.id} className="px-4 py-3 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <button
                          onClick={() => handleViewPhoto(record.photoUrl, record.latitude, record.longitude, record.timestamp)}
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
                            {record.approvalStatus === 'approved' ? (
                              <span className="flex items-center gap-1 text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                                <Check className="h-3 w-3" />
                                {record.dolphinDetected ? 'Location Verified' : 'Approved'}
                              </span>
                            ) : record.approvalStatus === 'pending' ? (
                              <span className="flex items-center gap-1 text-xs bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full">
                                <AlertCircle className="h-3 w-3" />
                                Pending Approval
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full">
                                <XCircle className="h-3 w-3" />
                                Rejected
                              </span>
                            )}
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
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setEditingRecord(record);
                              setEditNotes(record.notes || "");
                            }}
                            className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded"
                            title="Edit notes"
                          >
                            <Edit className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => setDeleteConfirmId(record.id)}
                            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Clock In/Out Form - Moved to bottom */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          {clockType === 'clock_in' ? <LogIn className="h-5 w-5 text-green-600" /> : <LogOut className="h-5 w-5 text-red-600" />}
          Record Attendance
        </h2>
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

          {/* Admin message - use filter dropdown above */}
          {isAdmin && selectedEmployeeId === "all" && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-sm text-yellow-800">
              Select an employee from the "Filter by Employee" dropdown above to record attendance for them.
            </div>
          )}
          {isAdmin && selectedEmployeeId !== "all" && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-800">
              Recording attendance for: <span className="font-semibold">{employees.find(e => e.id === selectedEmployeeId)?.name}</span>
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Photo (required)
            </label>
            <div className="flex items-center gap-4 flex-wrap">
              <label 
                className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-md shadow-sm hover:bg-gray-50 cursor-pointer"
                onClick={() => {
                  addDebug("Label clicked - resetting input");
                  if (fileInputRef.current) {
                    fileInputRef.current.value = "";
                  }
                }}
              >
                <Camera className="h-4 w-4" />
                <span>{isUploading ? "Uploading..." : photoUrl ? "Change Photo" : "Take Photo"}</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    addDebug("onChange fired");
                    handlePhotoChange(e);
                  }}
                  style={{ 
                    position: 'absolute',
                    width: '100%',
                    height: '100%',
                    top: 0,
                    left: 0,
                    opacity: 0,
                    cursor: 'pointer'
                  }}
                />
              </label>
              {photoPreview && (
                <div className="relative">
                  <img 
                    src={photoPreview} 
                    alt="Preview" 
                    className="h-12 w-12 object-cover rounded border"
                  />
                  {photoUrl && (
                    <span className="absolute -top-1 -right-1 bg-green-500 text-white text-xs rounded-full px-1">✓</span>
                  )}
                </div>
              )}
              {isCapturingLocation && (
                <span className="text-xs text-gray-500 animate-pulse">📍 Getting location...</span>
              )}
              {!isCapturingLocation && latitude && longitude && (
                <span className="text-xs text-green-600">📍 Location captured</span>
              )}
              {!isCapturingLocation && locationError && (
                <span className="text-xs text-gray-400">📍 No location</span>
              )}
            </div>
          </div>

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

          <button
            type="submit"
            disabled={!photoUrl || createRecordMutation.isPending || isUploading || (isAdmin && selectedEmployeeId === "all")}
            className={`w-full py-3 px-4 rounded-lg font-medium flex items-center justify-center gap-2 ${
              clockType === 'clock_in'
                ? 'bg-green-600 hover:bg-green-700 text-white disabled:bg-green-300'
                : 'bg-red-600 hover:bg-red-700 text-white disabled:bg-red-300'
            }`}
          >
            {createRecordMutation.isPending ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Recording...
              </>
            ) : (
              <>
                {clockType === 'clock_in' ? <LogIn className="h-5 w-5" /> : <LogOut className="h-5 w-5" />}
                Record {clockType === 'clock_in' ? 'Clock In' : 'Clock Out'}
              </>
            )}
          </button>
        </form>
        
        {/* Debug Log Panel */}
        {debugLog.length > 0 && (
          <div className="mt-4 p-3 bg-gray-100 rounded-lg text-xs font-mono">
            <div className="font-bold mb-1 text-gray-600">Debug Log:</div>
            {debugLog.map((msg, i) => (
              <div key={i} className="text-gray-700">{msg}</div>
            ))}
            <button 
              type="button"
              onClick={() => setDebugLog([])}
              className="mt-2 text-blue-600 underline"
            >
              Clear log
            </button>
          </div>
        )}
      </div>

      {/* Photo Viewer Modal */}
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

      {/* Edit Notes Modal */}
      {editingRecord && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setEditingRecord(null)}>
          <div className="bg-white rounded-lg p-6 max-w-md w-full" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-semibold mb-4">Edit Notes</h3>
            <input
              type="text"
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              placeholder="Add notes..."
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 mb-4"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setEditingRecord(null)}
                className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={() => updateRecordMutation.mutate({ id: editingRecord.id, notes: editNotes })}
                disabled={updateRecordMutation.isPending}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-blue-300"
              >
                {updateRecordMutation.isPending ? 'Saving...' : 'Save'}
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
    </div>
  );
}
