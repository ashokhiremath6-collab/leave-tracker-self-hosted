import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "../lib/queryClient";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Trash2, Clock, DollarSign, Users, ChevronLeft, ChevronRight, History, RefreshCw } from "lucide-react";

interface Employee {
  id: string;
  name: string;
  email: string;
  overtimeRate?: number;
  grossMonthlySalary?: number;
  overtimeEligible?: boolean;
}

interface OvertimeEntry {
  id: string;
  employeeId: string;
  date: string;
  startTime: string;
  endTime: string;
  hoursWorked: number;
  amount: number;
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

export default function Overtime() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("");
  const [formData, setFormData] = useState({
    date: "",
    endTime: "",
  });

  const now = new Date();
  const [viewMonth, setViewMonth] = useState(now.getMonth() + 1);
  const [viewYear, setViewYear] = useState(now.getFullYear());

  const isCurrentMonth = viewMonth === (now.getMonth() + 1) && viewYear === now.getFullYear();

  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

  const { data: employees = [], isLoading: employeesLoading, error: employeesError } = useQuery<Employee[]>({
    queryKey: ["/api/employees"],
    enabled: isAdmin,
  });

  const { data: myEmployee, isLoading: myEmployeeLoading } = useQuery<Employee>({
    queryKey: ["/api/me/employee"],
    enabled: !isAdmin,
  });

  const activeEmployeeId = isAdmin
    ? (selectedEmployeeId || "")
    : (myEmployee?.id || "");
  const activeEmployee = isAdmin
    ? employees.find((emp) => emp.id === activeEmployeeId)
    : myEmployee;

  const { data: overtimeEntries = [], isLoading: entriesLoading } = useQuery<OvertimeEntry[]>({
    queryKey: activeEmployeeId ? [`/api/overtime?employeeId=${activeEmployeeId}`] : ["/api/overtime"],
    enabled: !!activeEmployeeId,
  });

  const createEntry = useMutation({
    mutationFn: (data: any) => apiRequest("/api/overtime", {
      method: "POST",
      body: JSON.stringify(data),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ 
        predicate: (query) => {
          const queryKey = query.queryKey[0];
          return typeof queryKey === 'string' && queryKey.startsWith('/api/overtime');
        }
      });
      setFormData({ date: "", endTime: "" });
      toast({ title: "Overtime logged successfully" });
    },
    onError: (error: any) => {
      const msg = error?.message || "Failed to log overtime";
      toast({ title: "Error", description: msg, variant: "destructive" });
    },
  });

  const deleteEntry = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/overtime/${id}`, {
      method: "DELETE",
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ 
        predicate: (query) => {
          const queryKey = query.queryKey[0];
          return typeof queryKey === 'string' && queryKey.startsWith('/api/overtime');
        }
      });
      toast({ title: "Overtime entry deleted" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to delete overtime entry", variant: "destructive" });
    },
  });

  const backfillMutation = useMutation({
    mutationFn: () => apiRequest("/api/overtime/backfill", {
      method: "POST",
      body: JSON.stringify({ since: "2026-02-01" }),
    }),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ 
        predicate: (query) => {
          const queryKey = query.queryKey[0];
          return typeof queryKey === 'string' && queryKey.startsWith('/api/overtime');
        }
      });
      if (data.created === 0) {
        toast({ title: "No new entries found", description: `All ${data.total} clock-outs were already imported or under 6:00 PM.` });
      } else {
        toast({ title: `Imported ${data.created} overtime entries`, description: `${data.skipped} clock-outs were before 6:00 PM or already existed.` });
      }
    },
    onError: () => {
      toast({ title: "Import failed", description: "Could not import overtime from attendance records.", variant: "destructive" });
    },
  });

  const recalculateMutation = useMutation({
    mutationFn: (empId: string) => apiRequest("/api/overtime/recalculate", {
      method: "POST",
      body: JSON.stringify({ employeeId: empId }),
    }),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({
        predicate: (query) => {
          const queryKey = query.queryKey[0];
          return typeof queryKey === 'string' && queryKey.startsWith('/api/overtime');
        }
      });
      toast({ title: "OT Recalculated", description: `Processed ${data.processed} clock-outs. OT entries have been recalculated.` });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to recalculate overtime.", variant: "destructive" });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEmployeeId) return;

    const [year, month, day] = formData.date.split('-');
    const formattedDate = `${day}/${month}/${year}`;

    createEntry.mutate({
      employeeId: activeEmployeeId,
      date: formattedDate,
      startTime: "18:00",
      endTime: formData.endTime,
    });
  };

  const handleDelete = (id: string) => {
    if (confirm("Are you sure you want to delete this overtime entry?")) {
      deleteEntry.mutate(id);
    }
  };

  // Employees can only see their overtime from Feb 2026 onwards; admins see all
  const EMPLOYEE_VISIBLE_FROM = { year: 2026, month: 2 };

  const monthEntries = overtimeEntries.filter((entry) => {
    try {
      const parts = entry.date.split('/');
      const entryMonth = parseInt(parts[1]);
      const entryYear = parseInt(parts[2]);
      // Non-admins: hide entries before Feb 2026
      if (!isAdmin) {
        if (entryYear < EMPLOYEE_VISIBLE_FROM.year) return false;
        if (entryYear === EMPLOYEE_VISIBLE_FROM.year && entryMonth < EMPLOYEE_VISIBLE_FROM.month) return false;
      }
      return entryMonth === viewMonth && entryYear === viewYear;
    } catch {
      return false;
    }
  }).sort((a, b) => {
    const [da, ma] = a.date.split('/').map(Number);
    const [db, mb] = b.date.split('/').map(Number);
    return da - db || ma - mb;
  });

  const totalHours = monthEntries.reduce((sum, entry) => sum + (entry.hoursWorked || 0), 0);
  const totalAmount = monthEntries.reduce((sum, entry) => sum + (entry.amount || 0), 0);

  const hourlyRate = activeEmployee ? (activeEmployee.grossMonthlySalary || 0) / 200 : 0;

  const goToPrevMonth = () => {
    // Non-admins cannot navigate before February 2026
    const atEmployeeLimit = !isAdmin && viewYear === 2026 && viewMonth === 2;
    if (atEmployeeLimit) return;
    if (viewMonth === 1) { setViewMonth(12); setViewYear(viewYear - 1); }
    else { setViewMonth(viewMonth - 1); }
  };

  const goToNextMonth = () => {
    if (isCurrentMonth) return;
    if (viewMonth === 12) { setViewMonth(1); setViewYear(viewYear + 1); }
    else { setViewMonth(viewMonth + 1); }
  };

  if (employeesLoading || myEmployeeLoading) {
    return (
      <div className="space-y-6">
        <h1 className="border-l-4 border-purple-700 pl-4 text-3xl font-bold text-gray-900">Overtime</h1>
        <div className="flex justify-center items-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
        </div>
      </div>
    );
  }

  if (employeesError) {
    return (
      <div className="space-y-6">
        <h1 className="border-l-4 border-purple-700 pl-4 text-3xl font-bold text-gray-900">Overtime</h1>
        <div className="text-center py-12">
          <p className="text-red-600">Failed to load employees. Please try refreshing the page.</p>
        </div>
      </div>
    );
  }

  if (!isAdmin && !myEmployee) {
    return (
      <div className="space-y-6">
        <h1 className="border-l-4 border-purple-700 pl-4 text-3xl font-bold text-gray-900">Overtime</h1>
        <div className="text-center py-12">
          <p className="text-gray-600">You need an employee profile to track overtime.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="border-l-4 border-purple-700 pl-4 text-3xl font-bold text-gray-900">Overtime</h1>
      {isAdmin && (
        <div className="bg-white shadow rounded-lg p-6 space-y-4">
          <div>
            <label htmlFor="employeeSelect" className="block text-sm font-medium text-gray-700 mb-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4" />
                <span>Select Employee</span>
              </div>
            </label>
            <select
              id="employeeSelect"
              value={activeEmployeeId}
              onChange={(e) => setSelectedEmployeeId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
            >
              <option value="">Select an employee...</option>
              {employees.filter(emp => emp.overtimeEligible).map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.name}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between border-t pt-4">
            <div>
              <p className="text-sm font-medium text-gray-700">Import Overtime from Attendance</p>
              <p className="text-xs text-gray-500 mt-0.5">Scans all clock-outs after 6:00 PM since 1 Feb 2026 and creates overtime entries automatically.</p>
            </div>
            <button
              onClick={() => {
                if (confirm("This will scan all approved clock-outs after 6:00 PM since 1st Feb 2026 and create overtime entries. Continue?")) {
                  backfillMutation.mutate();
                }
              }}
              disabled={backfillMutation.isPending}
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-400 text-white rounded-lg text-sm font-medium transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`h-4 w-4 ${backfillMutation.isPending ? 'animate-spin' : ''}`} />
              {backfillMutation.isPending ? "Importing..." : "Import from Attendance"}
            </button>
          </div>
          {selectedEmployeeId && (
            <div className="flex items-center justify-between border-t pt-4">
              <div>
                <p className="text-sm font-medium text-gray-700">Recalculate OT for Selected Employee</p>
                <p className="text-xs text-gray-500 mt-0.5">Deletes and re-creates all OT entries for this employee based on their attendance records (fixes Sundays, date changes, etc.).</p>
              </div>
              <button
                onClick={() => {
                  if (confirm(`This will delete and fully recalculate all overtime entries for ${activeEmployee?.name}. Continue?`)) {
                    recalculateMutation.mutate(selectedEmployeeId);
                  }
                }}
                disabled={recalculateMutation.isPending}
                className="flex items-center gap-2 px-4 py-2 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white rounded-lg text-sm font-medium transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`h-4 w-4 ${recalculateMutation.isPending ? 'animate-spin' : ''}`} />
                {recalculateMutation.isPending ? "Recalculating..." : "Recalculate OT"}
              </button>
            </div>
          )}
        </div>
      )}

      {activeEmployee && (
        <>
          <div className="bg-gradient-to-r from-purple-600 to-indigo-600 rounded-lg shadow-lg p-6 text-white">
            <div className="flex items-center justify-between mb-4">
              <div className="bg-white/20 px-3 py-1 rounded-full">
                <p className="text-sm font-medium">{activeEmployee.name}</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-white/10 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <DollarSign className="h-5 w-5" />
                  <span className="text-sm font-medium">Monthly Salary</span>
                </div>
                <p className="text-2xl font-bold">₹{(activeEmployee.grossMonthlySalary || 0).toLocaleString('en-IN')}</p>
              </div>
              <div className="bg-white/10 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <DollarSign className="h-5 w-5" />
                  <span className="text-sm font-medium">Hourly Rate (÷200)</span>
                </div>
                <p className="text-2xl font-bold">₹{hourlyRate.toFixed(2)}/hr</p>
              </div>
              <div className="bg-white/10 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Clock className="h-5 w-5" />
                  <span className="text-sm font-medium">{MONTH_NAMES[viewMonth - 1]} Hours</span>
                </div>
                <p className="text-2xl font-bold">{totalHours.toFixed(2)}</p>
              </div>
              <div className="bg-white/10 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <DollarSign className="h-5 w-5" />
                  <span className="text-sm font-medium">{MONTH_NAMES[viewMonth - 1]} Amount</span>
                </div>
                <p className="text-2xl font-bold">₹{totalAmount.toFixed(2)}</p>
              </div>
            </div>
          </div>

          {/* Month Navigator */}
          <div className="bg-white shadow rounded-lg p-4">
            <div className="flex items-center justify-between">
              <button
                onClick={goToPrevMonth}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2">
                {!isCurrentMonth && <History className="h-4 w-4 text-amber-500" />}
                <h2 className="text-lg font-semibold text-gray-900">
                  {MONTH_NAMES[viewMonth - 1]} {viewYear}
                </h2>
                {!isCurrentMonth && (
                  <button
                    onClick={() => { setViewMonth(now.getMonth() + 1); setViewYear(now.getFullYear()); }}
                    className="ml-2 text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded hover:bg-purple-200"
                  >
                    Current Month
                  </button>
                )}
              </div>
              <button
                onClick={goToNextMonth}
                disabled={isCurrentMonth}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Add Entry Form - current month, admins or own record */}
          {isCurrentMonth && (isAdmin || activeEmployeeId === myEmployee?.id) && (
            <div className="bg-white shadow rounded-lg p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Log Overtime</h2>
              <p className="text-sm text-gray-500 mb-4">Overtime starts after 6:00 PM. Enter the date and clock-out time.</p>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="date" className="block text-sm font-medium text-gray-700 mb-1">Date</label>
                    <input
                      type="date"
                      id="date"
                      value={formData.date}
                      onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label htmlFor="endTime" className="block text-sm font-medium text-gray-700 mb-1">Clock Out Time</label>
                    <input
                      type="time"
                      id="endTime"
                      value={formData.endTime}
                      onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                      required
                      min="18:31"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    />
                  </div>
                </div>
                {formData.endTime && (
                  <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
                    <p className="text-sm text-purple-800">
                      Overtime: 18:00 → {formData.endTime} = {(() => {
                        const [eh, em] = formData.endTime.split(':').map(Number);
                        const endMin = eh * 60 + em;
                        const startMin = 18 * 60;
                        const diff = Math.max(0, endMin - startMin);
                        const hrs = diff / 60;
                        return `${hrs.toFixed(2)} hrs × ₹${hourlyRate.toFixed(2)} = ₹${(hrs * hourlyRate).toFixed(2)}`;
                      })()}
                    </p>
                  </div>
                )}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={createEntry.isPending}
                    className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-400 text-white rounded-lg transition-colors"
                  >
                    {createEntry.isPending ? "Adding..." : "Add Overtime"}
                  </button>
                </div>
                {createEntry.error && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                    <p className="text-red-700 text-sm">Failed to add overtime entry. Please try again.</p>
                  </div>
                )}
              </form>
            </div>
          )}

          {/* Daily Log */}
          <div className="bg-white shadow rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">
                {isCurrentMonth ? "Daily Log" : `${MONTH_NAMES[viewMonth - 1]} ${viewYear} — History`}
              </h2>
              <span className="text-sm text-gray-500">{monthEntries.length} entries</span>
            </div>
            
            {entriesLoading ? (
              <div className="p-6">
                <div className="animate-pulse space-y-3">
                  {[1, 2, 3].map(i => (
                    <div key={i} className="h-16 bg-gray-200 rounded"></div>
                  ))}
                </div>
              </div>
            ) : monthEntries.length === 0 ? (
              <div className="p-6 text-center text-gray-500">
                <p className="font-medium">No overtime entries for {MONTH_NAMES[viewMonth - 1]} {viewYear}.</p>
                {!isAdmin && <p className="text-sm mt-1">Entries are recorded automatically when you clock out after 6:00 PM.</p>}
              </div>
            ) : (
              <>
                {/* Table header */}
                <div className="hidden md:grid grid-cols-12 gap-2 px-6 py-2 bg-gray-50 border-b text-xs font-medium text-gray-500 uppercase">
                  <div className="col-span-2">Date</div>
                  <div className="col-span-3">Time</div>
                  <div className="col-span-2 text-right">Hours</div>
                  <div className="col-span-2 text-right">Rate</div>
                  <div className="col-span-2 text-right">Amount</div>
                  <div className="col-span-1"></div>
                </div>
                <div className="divide-y divide-gray-200">
                  {monthEntries.map((entry) => (
                    <div key={entry.id} className="md:grid md:grid-cols-12 md:gap-2 md:items-center p-4 hover:bg-gray-50 transition-colors">
                      <div className="col-span-2 font-medium text-gray-900">{entry.date}</div>
                      <div className="col-span-3 text-sm text-gray-600">{entry.startTime} → {entry.endTime}</div>
                      <div className="col-span-2 text-right font-semibold text-gray-900">{entry.hoursWorked.toFixed(2)}</div>
                      <div className="col-span-2 text-right text-sm text-gray-500">₹{hourlyRate.toFixed(2)}</div>
                      <div className="col-span-2 text-right font-semibold text-green-600">₹{entry.amount.toFixed(2)}</div>
                      <div className="col-span-1 text-right">
                        {isAdmin && (
                          <button
                            onClick={() => handleDelete(entry.id)}
                            disabled={deleteEntry.isPending}
                            className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors disabled:opacity-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                {/* Month Total */}
                <div className="px-6 py-3 bg-gray-50 border-t flex justify-between items-center">
                  <span className="font-semibold text-gray-700">Month Total</span>
                  <div className="flex items-center gap-6">
                    <span className="text-sm text-gray-600">{totalHours.toFixed(2)} hrs</span>
                    <span className="font-bold text-green-700 text-lg">₹{totalAmount.toFixed(2)}</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {!activeEmployee && isAdmin && (
        <div className="text-center py-12">
          <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <p className="text-gray-600">Select an employee to manage their overtime</p>
        </div>
      )}
    </div>
  );
}
