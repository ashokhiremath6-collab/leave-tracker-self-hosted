import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../lib/queryClient";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertLeaveRequestSchema } from "@shared/schema";
import { z } from "zod";
import { format, parse } from "date-fns";
import { calculateLeaveDays } from "@shared/leave-utils";

// Simple form schema for client-side - employeeId and year handled server-side
const leaveFormSchema = z.object({
  startDate: z.string(),
  endDate: z.string(), // Sanctioned end date
  actualEndDate: z.string().optional(), // Actual return date
  daysCount: z.number(),
  actualDaysCount: z.number().optional(),
  leaveType: z.string(),
  reason: z.string(),
  intimatedInTime: z.boolean().optional().default(true),
  absenceWithoutPermission: z.boolean().optional().default(false),
});

type LeaveFormValues = z.infer<typeof leaveFormSchema>;

interface Employee {
  id: string;
  name: string;
  email: string;
  grossMonthlySalary: number;
  joinDate: string;
  active: boolean;
}

interface LeaveRequest {
  id: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  actualEndDate?: string | null;
  reason: string;
  daysCount: number;
  actualDaysCount?: number | null;
  year: number;
  leaveType: string;
  intimatedInTime?: boolean | null;
  overstayDays?: number | null;
  overstayPenaltyDays?: number | null;
  intimationPenaltyDays?: number | null;
  absenceWithoutPermission?: boolean | null;
}

interface LeaveBalance {
  allowableLeave: number;
  usedLeave: number;
  remainingLeave: number;
  excessLeave: number;
  deductionAmount: number;
  dailySalary: number;
  carryForward: number;
  fiscalYear: number;
  penaltyDays: number;
}

function formatFiscalYear(fiscalYear: number): string {
  const endYearShort = (fiscalYear + 1).toString().slice(-2);
  return `FY ${fiscalYear}-${endYearShort}`;
}

function getCurrentFiscalYear(): number {
  const now = new Date();
  const month = now.getMonth();
  const year = now.getFullYear();
  return month < 3 ? year - 1 : year;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(amount);
}

function formatDate(dateString: string): string {
  // Handle both ISO format (from database) and DD/MM/YYYY format
  if (dateString.includes('T') || dateString.includes('-')) {
    // ISO format: 2000-01-01T00:00:00.000Z or YYYY-MM-DD
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString; // fallback if invalid
    
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();
    return `${day}-${month}-${year}`;
  } else {
    // DD/MM/YYYY format
    const [day, month, year] = dateString.split('/');
    return `${day}-${month}-${year}`;
  }
}

// Use the enhanced calculation that excludes Sundays
function calculateWorkingDays(startDate: string, endDate: string): number {
  return calculateLeaveDays(startDate, endDate);
}

function EmployeeLeaveTab({ employee }: { employee: Employee }) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingLeave, setEditingLeave] = useState<LeaveRequest | null>(null);
  const [selectedFiscalYear, setSelectedFiscalYear] = useState(getCurrentFiscalYear());
  const queryClient = useQueryClient();

  const { data: leaveRequests, isLoading: leavesLoading } = useQuery({
    queryKey: [`/api/employees/${employee.id}/leave-requests`, selectedFiscalYear],
    queryFn: async () => {
      const res = await fetch(`/api/employees/${employee.id}/leave-requests?year=${selectedFiscalYear}`);
      if (!res.ok) throw new Error('Failed to fetch leave requests');
      return res.json();
    }
  });

  const { data: leaveBalance } = useQuery<LeaveBalance>({
    queryKey: [`/api/employees/${employee.id}/leave-balance`, selectedFiscalYear],
    queryFn: async () => {
      const res = await fetch(`/api/employees/${employee.id}/leave-balance?year=${selectedFiscalYear}`);
      if (!res.ok) throw new Error('Failed to fetch leave balance');
      return res.json();
    }
  });

  const { register, handleSubmit, reset, watch, setValue, formState: { errors } } = useForm<LeaveFormValues>({
    resolver: zodResolver(leaveFormSchema),
    defaultValues: {
      startDate: "",
      endDate: "",
      actualEndDate: "",
      daysCount: 1,
      actualDaysCount: undefined,
      leaveType: "annual",
      reason: "",
      intimatedInTime: true,
      absenceWithoutPermission: false,
    },
  });

  const createLeave = useMutation({
    mutationFn: (data: LeaveFormValues) => {
      const daysCount = calculateWorkingDays(data.startDate, data.endDate);
      // Calculate actual days if actual end date is provided
      const actualDaysCount = data.actualEndDate 
        ? calculateWorkingDays(data.startDate, data.actualEndDate)
        : undefined;
      
      // Use employee-scoped endpoint - employeeId comes from URL, not form data
      return apiRequest(`/api/employees/${employee.id}/leave-requests`, {
        method: "POST",
        body: JSON.stringify({
          startDate: data.startDate,
          endDate: data.endDate, // Sanctioned end date
          actualEndDate: data.actualEndDate || null, // Actual return date
          leaveType: data.leaveType,
          reason: data.reason,
          daysCount, // Sanctioned days
          actualDaysCount: actualDaysCount || null, // Actual days
          intimatedInTime: data.intimatedInTime,
          absenceWithoutPermission: data.absenceWithoutPermission,
          // employeeId and year are handled server-side
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${employee.id}/leave-requests`] });
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${employee.id}/leave-balance`] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] }); // Update dashboard stats
      setShowAddForm(false);
      reset();
      alert("Leave record added successfully");
    },
    onError: () => {
      alert("Error adding leave record");
    },
  });

  const updateLeave = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<LeaveFormValues> }) => {
      let updateData: any = { ...data };
      if (data.startDate && data.endDate) {
        const daysCount = calculateWorkingDays(data.startDate, data.endDate);
        const actualDaysCount = data.actualEndDate 
          ? calculateWorkingDays(data.startDate, data.actualEndDate)
          : undefined;
        updateData = {
          ...data,
          daysCount,
          actualDaysCount: actualDaysCount || null,
          actualEndDate: data.actualEndDate || null,
        };
      }
      return apiRequest(`/api/leave-requests/${id}`, {
        method: "PUT",
        body: JSON.stringify(updateData),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${employee.id}/leave-requests`] });
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${employee.id}/leave-balance`] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] }); // Update dashboard stats
      setEditingLeave(null);
      setShowAddForm(false);
      reset();
      alert("Leave record updated successfully");
    },
    onError: () => {
      alert("Error updating leave record");
    },
  });

  const deleteLeave = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/leave-requests/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${employee.id}/leave-requests`] });
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${employee.id}/leave-balance`] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] }); // Update dashboard stats
      alert("Leave record deleted successfully");
    },
    onError: () => {
      alert("Error deleting leave record");
    },
  });

  const onSubmit = (data: LeaveFormValues) => {
    if (editingLeave) {
      updateLeave.mutate({ id: editingLeave.id, data });
    } else {
      createLeave.mutate(data);
    }
  };

  const handleEdit = (leave: LeaveRequest) => {
    setEditingLeave(leave);
    setShowAddForm(true);
    reset({
      startDate: leave.startDate,
      endDate: leave.endDate,
      actualEndDate: leave.actualEndDate || "",
      daysCount: leave.daysCount,
      actualDaysCount: leave.actualDaysCount || undefined,
      leaveType: leave.leaveType,
      reason: leave.reason || "",
      intimatedInTime: leave.intimatedInTime ?? true,
      absenceWithoutPermission: leave.absenceWithoutPermission ?? false,
    });
  };

  const handleCancelEdit = () => {
    setEditingLeave(null);
    setShowAddForm(false);
    reset({
      startDate: "",
      endDate: "",
      actualEndDate: "",
      daysCount: 1,
      actualDaysCount: undefined,
      leaveType: "annual",
      reason: "",
      intimatedInTime: true,
      absenceWithoutPermission: false,
    });
  };


  const handleDateChange = (field: 'startDate' | 'endDate' | 'actualEndDate', value: string) => {
    if (value) {
      const formatted = format(new Date(value), 'dd/MM/yyyy');
      setValue(field, formatted);
    } else if (field === 'actualEndDate') {
      setValue(field, "");
    }
  };

  return (
    <div className="space-y-6">
      {/* Employee Info & Leave Balance - Mobile Optimized */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-6">
        <div className="bg-white rounded-lg shadow p-4 sm:p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Employee Information</h3>
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-0">
              <span className="text-sm text-gray-500">Name:</span>
              <span className="font-medium break-words">{employee.name}</span>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-0">
              <span className="text-sm text-gray-500">Email:</span>
              <span className="font-medium break-all text-sm sm:text-base">{employee.email}</span>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-0">
              <span className="text-sm text-gray-500">Monthly Salary:</span>
              <span className="font-medium">{formatCurrency(employee.grossMonthlySalary)}</span>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-0">
              <span className="text-sm text-gray-500">Join Date:</span>
              <span className="font-medium">{formatDate(employee.joinDate)}</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-4 sm:p-6">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Leave Balance & Deductions</h3>
            <select
              value={selectedFiscalYear}
              onChange={(e) => setSelectedFiscalYear(parseInt(e.target.value))}
              className="px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              data-testid="select-fiscal-year"
            >
              {[...Array(6)].map((_, i) => {
                const fy = getCurrentFiscalYear() - 2 + i;
                return (
                  <option key={fy} value={fy}>
                    {formatFiscalYear(fy)}
                  </option>
                );
              })}
            </select>
          </div>
          <div className="space-y-3">
            {leaveBalance ? (
              <>
                {leaveBalance.carryForward !== 0 && (
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-0 pb-2 border-b">
                    <span className="text-sm text-gray-500">Carry Forward:</span>
                    <span className={`font-medium ${leaveBalance.carryForward >= 0 ? 'text-blue-600' : 'text-orange-600'}`}>
                      {leaveBalance.carryForward > 0 ? '+' : ''}{leaveBalance.carryForward} days
                    </span>
                  </div>
                )}
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-0">
                  <span className="text-sm text-gray-500">Total Allowable:</span>
                  <span className="font-medium">
                    {leaveBalance.allowableLeave} days
                    {leaveBalance.carryForward !== 0 && (
                      <span className="text-xs text-gray-400 ml-1">
                        (30 {leaveBalance.carryForward >= 0 ? '+' : ''} {leaveBalance.carryForward})
                      </span>
                    )}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-0">
                  <span className="text-sm text-gray-500">Used Leave:</span>
                  <span className="font-medium">
                    {leaveBalance.usedLeave} days (excl. Sundays)
                    {leaveBalance.penaltyDays > 0 && (
                      <span className="text-red-600 text-xs ml-1">(incl. {leaveBalance.penaltyDays} penalty days)</span>
                    )}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-0">
                  <span className="text-sm text-gray-500">Remaining:</span>
                  <span className={`font-medium ${leaveBalance.remainingLeave >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {leaveBalance.remainingLeave} days
                  </span>
                </div>
                {leaveBalance.excessLeave > 0 && (
                  <>
                    <div className="border-t pt-2 mt-3">
                      <h4 className="text-sm font-semibold text-red-700 mb-2">Excess Leave Deduction</h4>
                      <div className="space-y-1">
                        <div className="flex justify-between">
                          <span className="text-sm text-gray-500">Excess Days:</span>
                          <span className="font-medium text-red-600">{leaveBalance.excessLeave} days</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-sm text-gray-500">Daily Rate:</span>
                          <span className="font-medium text-gray-700">{formatCurrency(leaveBalance.dailySalary)}/day</span>
                        </div>
                        <div className="text-xs text-gray-400 mb-2">
                          (Monthly Salary ÷ 26 working days)
                        </div>
                        <div className="flex justify-between border-t pt-2">
                          <span className="text-sm font-medium text-red-600">Total Deduction:</span>
                          <span className="font-bold text-red-600">{formatCurrency(leaveBalance.deductionAmount)}</span>
                        </div>
                      </div>
                    </div>
                  </>
                )}
                <div className="text-xs text-gray-400 mt-3 pt-2 border-t">
                  * Fiscal year: April 1 - March 31. Leave calculation excludes Sundays.
                </div>
              </>
            ) : (
              <div className="text-center text-gray-500">Loading balance...</div>
            )}
          </div>
        </div>
      </div>

      {/* Add Leave Button */}
      {!showAddForm && (
        <button 
          onClick={() => setShowAddForm(true)} 
          className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-6 rounded-lg touch-manipulation smooth-button w-full sm:w-auto"
          data-testid="button-add-leave"
        >
          + Add Leave Record
        </button>
      )}

      {/* Add/Edit Leave Form */}
      {showAddForm && (
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">
            {editingLeave ? 'Edit Leave Record' : 'Add Leave Record'}
          </h3>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {/* Absence Without Permission Toggle - Show first so it controls form layout */}
            <div className="flex items-center gap-3 p-3 bg-red-50 rounded-lg border border-red-200">
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  {...register("absenceWithoutPermission")}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-red-100 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-red-500"></div>
              </label>
              <div>
                <span className="text-sm font-medium text-red-700">Absence Without Permission</span>
                <p className="text-xs text-gray-600">Mark if employee was absent without prior approval.</p>
                <p className="text-xs text-red-600 font-medium">If checked, leave days will count as DOUBLE (2x) in deductions.</p>
              </div>
            </div>
            
            {/* Date fields - simplified when absence without permission */}
            <div className={`grid grid-cols-1 ${watch('absenceWithoutPermission') ? 'md:grid-cols-2' : 'md:grid-cols-3'} gap-4`}>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
                <input
                  type="date"
                  onChange={(e) => handleDateChange('startDate', e.target.value)}
                  value={watch('startDate') ? format(parse(watch('startDate'), 'dd/MM/yyyy', new Date()), 'yyyy-MM-dd') : ''}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  data-testid="input-start-date"
                />
                {errors.startDate && <p className="text-red-500 text-xs mt-1">{errors.startDate.message}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {watch('absenceWithoutPermission') ? 'End Date' : 'Sanctioned End Date'}
                </label>
                <input
                  type="date"
                  onChange={(e) => handleDateChange('endDate', e.target.value)}
                  value={watch('endDate') ? format(parse(watch('endDate'), 'dd/MM/yyyy', new Date()), 'yyyy-MM-dd') : ''}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  data-testid="input-end-date"
                />
                {errors.endDate && <p className="text-red-500 text-xs mt-1">{errors.endDate.message}</p>}
              </div>
              {/* Only show Actual Return Date when NOT absence without permission */}
              {!watch('absenceWithoutPermission') && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Actual Return Date <span className="text-gray-400 text-xs">(if different)</span></label>
                  <input
                    type="date"
                    onChange={(e) => handleDateChange('actualEndDate', e.target.value)}
                    value={watch('actualEndDate') ? format(parse(watch('actualEndDate'), 'dd/MM/yyyy', new Date()), 'yyyy-MM-dd') : ''}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    data-testid="input-actual-end-date"
                  />
                  <p className="text-gray-400 text-xs mt-1">Leave empty if returned on sanctioned date</p>
                </div>
              )}
            </div>
            
            {/* Intimation Toggle - Only show when NOT absence without permission */}
            {!watch('absenceWithoutPermission') && (
              <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    {...register("intimatedInTime")}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-100 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
                </label>
                <div>
                  <span className="text-sm font-medium text-gray-700">Intimated in Time</span>
                  <p className="text-xs text-gray-500">Did staff inform about arrival at least 1 day in advance?</p>
                  <p className="text-xs text-red-500">If unchecked, 3-day penalty will be applied automatically.</p>
                </div>
              </div>
            )}
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Leave Type</label>
              <select 
                {...register("leaveType")}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                data-testid="select-leave-type"
              >
                <option value="annual">Annual</option>
                <option value="sick">Sick</option>
                <option value="casual">Casual</option>
              </select>
              {errors.leaveType && <p className="text-red-500 text-xs mt-1">{errors.leaveType.message}</p>}
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Reason</label>
              <textarea
                {...register("reason")}
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Enter leave reason..."
                data-testid="textarea-reason"
              />
              {errors.reason && <p className="text-red-500 text-xs mt-1">{errors.reason.message}</p>}
            </div>
            
            <div className="flex gap-2">
              <button 
                type="submit" 
                disabled={createLeave.isPending || updateLeave.isPending}
                className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition-colors disabled:opacity-50"
                data-testid="button-save-leave"
              >
                {createLeave.isPending || updateLeave.isPending ? 'Saving...' : editingLeave ? 'Update' : 'Add'} Leave
              </button>
              <button 
                type="button" 
                onClick={handleCancelEdit}
                className="bg-gray-500 hover:bg-gray-600 text-white font-medium py-2 px-4 rounded-lg transition-colors"
                data-testid="button-cancel"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Leave Records - Mobile Optimized */}
      <div className="bg-white rounded-lg shadow p-4 sm:p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Leave Records</h3>
        <p className="text-sm text-gray-600 mb-4">All leave records for {employee.name}</p>
        
        {leavesLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="animate-pulse">
                <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
                <div className="h-3 bg-gray-200 rounded w-1/2"></div>
              </div>
            ))}
          </div>
        ) : leaveRequests && leaveRequests.length > 0 ? (
          <div className="space-y-4">
            {leaveRequests.map((leave: LeaveRequest) => {
              const hasPenalty = Boolean((leave.overstayPenaltyDays && leave.overstayPenaltyDays > 0) || 
                                 (leave.intimationPenaltyDays && leave.intimationPenaltyDays > 0));
              const totalPenaltyDays = (leave.overstayPenaltyDays || 0) + (leave.intimationPenaltyDays || 0);
              
              return (
                <div key={leave.id} className={`border rounded-lg p-3 sm:p-4 space-y-3 ${hasPenalty ? 'border-red-300 bg-red-50' : ''}`} data-testid={`card-leave-${leave.id}`}>
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3">
                    <div className="space-y-2 flex-1">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <span className="font-medium text-sm sm:text-base">
                          {formatDate(leave.startDate)} to {formatDate(leave.endDate)}
                          {leave.actualEndDate && leave.actualEndDate !== leave.endDate && (
                            <span className="text-red-600 ml-2">(Returned: {formatDate(leave.actualEndDate)})</span>
                          )}
                        </span>
                        <div className="flex flex-wrap gap-1 sm:gap-2">
                          <span className={`px-2 py-1 text-xs rounded ${leave.absenceWithoutPermission ? 'bg-red-100 text-red-800' : 'bg-gray-100 text-gray-800'}`}>
                            {leave.daysCount} {leave.absenceWithoutPermission ? 'days absent' : 'days sanctioned'}
                          </span>
                          {!leave.absenceWithoutPermission && leave.actualDaysCount && leave.actualDaysCount !== leave.daysCount && (
                            <span className="px-2 py-1 bg-orange-100 text-orange-800 text-xs rounded">{leave.actualDaysCount} days actual</span>
                          )}
                          <span className="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded">{leave.leaveType}</span>
                        </div>
                      </div>
                      <p className="text-gray-600 text-sm">{leave.reason}</p>
                      <p className="text-xs text-gray-500">{formatFiscalYear(leave.year)}</p>
                      
                      {/* Penalty Information */}
                      {hasPenalty && (
                        <div className="mt-2 p-2 bg-red-100 rounded-lg border border-red-200">
                          <p className="text-sm font-medium text-red-700">Penalties Applied:</p>
                          <div className="text-xs text-red-600 space-y-1 mt-1">
                            {leave.overstayDays && leave.overstayDays > 0 && (
                              <p>Overstay: {leave.overstayDays} days x 1.5 = <strong>{leave.overstayPenaltyDays} penalty days</strong></p>
                            )}
                            {leave.intimationPenaltyDays && leave.intimationPenaltyDays > 0 && (
                              <p>Late Intimation: <strong>{leave.intimationPenaltyDays} penalty days</strong></p>
                            )}
                            <p className="font-bold border-t border-red-300 pt-1 mt-1">Total Penalty: {totalPenaltyDays} days</p>
                          </div>
                        </div>
                      )}
                      
                      {/* Intimation Status */}
                      {leave.intimatedInTime === false && (
                        <span className="inline-flex items-center px-2 py-1 bg-red-100 text-red-700 text-xs rounded">
                          Not Intimated in Time
                        </span>
                      )}
                      
                      {/* Absence Without Permission Status */}
                      {leave.absenceWithoutPermission && (
                        <span className="inline-flex items-center px-2 py-1 bg-red-600 text-white text-xs rounded font-medium">
                          Absence Without Permission (2x days)
                        </span>
                      )}
                    </div>
                    <div className="flex gap-2 flex-shrink-0 w-full sm:w-auto">
                      <button 
                        onClick={() => handleEdit(leave)}
                        className="bg-blue-100 hover:bg-blue-200 text-blue-700 px-4 py-3 rounded text-xs font-medium flex-1 sm:flex-none touch-manipulation smooth-button min-h-[44px]"
                        data-testid={`button-edit-${leave.id}`}
                      >
                        Edit
                      </button>
                      <button 
                        onClick={() => {
                          if (confirm('Are you sure you want to delete this leave record?')) {
                            deleteLeave.mutate(leave.id);
                          }
                        }}
                        className="bg-red-100 hover:bg-red-200 text-red-700 px-4 py-3 rounded text-xs font-medium flex-1 sm:flex-none touch-manipulation smooth-button min-h-[44px]"
                        data-testid={`button-delete-${leave.id}`}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center text-gray-500 py-8">
            No leave records found for {employee.name}
          </div>
        )}
      </div>
    </div>
  );
}

export default function LeaveStatus() {
  const [activeTab, setActiveTab] = useState<string>("");
  const { data: employees, isLoading } = useQuery<Employee[]>({
    queryKey: ["/api/employees"]
  });

  // Set active tab to first employee when data loads
  if (employees && employees.length > 0 && !activeTab) {
    setActiveTab(employees[0].id);
  }

  if (isLoading) {
    return (
      <div className="animate-pulse">
        <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
        <div className="h-32 bg-gray-200 rounded"></div>
      </div>
    );
  }

  if (!employees || employees.length === 0) {
    return (
      <div className="text-center py-12">
        <h1 className="text-2xl font-bold text-gray-900 mb-4">Leave Status</h1>
        <p className="text-gray-600">No employees found. Add employees first.</p>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900" data-testid="text-page-title">Leave Status</h1>
        <p className="mt-1 text-gray-600">Manage employee leave records and track balances</p>
      </div>

      {/* Employee Tabs - Mobile Optimized */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="-mb-px flex overflow-x-auto scrollbar-hide momentum-scroll">
          <div className="flex space-x-1 sm:space-x-4 min-w-full">
            {employees.map((employee) => (
              <button
                key={employee.id}
                onClick={() => setActiveTab(employee.id)}
                className={`py-3 px-3 sm:px-4 border-b-2 font-medium text-sm whitespace-nowrap flex-shrink-0 min-w-0 touch-manipulation smooth-tab ${
                  activeTab === employee.id
                    ? 'border-blue-500 text-blue-600 bg-blue-50'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 hover:bg-gray-50'
                }`}
                data-testid={`tab-employee-${employee.id}`}
              >
                <span className="truncate max-w-[120px] sm:max-w-none">{employee.name}</span>
              </button>
            ))}
          </div>
        </nav>
      </div>

      {/* Active Employee Content */}
      {activeTab && employees.find(emp => emp.id === activeTab) && (
        <EmployeeLeaveTab employee={employees.find(emp => emp.id === activeTab)!} />
      )}
    </div>
  );
}