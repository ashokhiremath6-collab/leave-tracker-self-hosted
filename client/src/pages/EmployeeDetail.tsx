import { useState, useContext, createContext } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRoute, Link, useLocation } from "wouter";
import { apiRequest } from "../lib/queryClient";
import type { Employee } from "@shared/schema";

// Tenant context helper
interface TenantContextType {
  tenantSlug: string;
  tenantPath: (path: string) => string;
}

const TenantContext = createContext<TenantContextType | null>(null);

function useTenant() {
  const context = useContext(TenantContext);
  if (!context) {
    // Fallback - extract tenant from current URL
    const [location] = useLocation();
    const tenantMatch = location.match(/^\/t\/([^\/]+)/);
    const tenantSlug = tenantMatch ? tenantMatch[1] : 'hiremath-organization';
    
    const tenantPath = (path: string) => {
      const cleanPath = path.startsWith('/') ? path : `/${path}`;
      return `/t/${tenantSlug}${cleanPath}`;
    };
    
    return { tenantSlug, tenantPath };
  }
  return context;
}

export default function EmployeeDetail() {
  const [match, params] = useRoute("/t/:slug/employees/:id");
  const { tenantPath } = useTenant();
  const [isAddingLeave, setIsAddingLeave] = useState(false);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  
  const [leaveForm, setLeaveForm] = useState({
    startDate: "",
    endDate: "",
    leaveType: "annual",
    reason: "",
  });

  const { data: employee, isLoading: employeeLoading } = useQuery<Employee>({
    queryKey: [`/api/employees/${params?.id}`],
    enabled: !!params?.id,
  });

  const { data: workLocations } = useQuery({
    queryKey: ["/api/work-locations"]
  });

  const { data: assignedLocations } = useQuery<any[]>({
    queryKey: [`/api/employees/${params?.id}/work-locations`],
    enabled: !!params?.id,
  });

  // Helper to get work location name — junction table takes priority
  const getWorkLocationName = (): string => {
    if (assignedLocations && assignedLocations.length > 0) {
      return assignedLocations.map((l: any) => l.name).join(', ');
    }
    if (employee?.workLocationId && workLocations) {
      const loc = (workLocations as any[]).find((l: any) => l.id === employee.workLocationId);
      if (loc) return loc.name;
    }
    return employee?.customLocationName || 'Dolphin Building (Default)';
  };

  const { data: leaveBalance, isLoading: balanceLoading } = useQuery({
    queryKey: [`/api/employees/${params?.id}/leave-balance`, selectedYear],
    enabled: !!params?.id,
  });

  const { data: leaveRequests } = useQuery({
    queryKey: [`/api/employees/${params?.id}/leave-requests`, selectedYear],
    enabled: !!params?.id,
  });

  const queryClient = useQueryClient();

  const createLeaveRequest = useMutation({
    mutationFn: (data: any) => apiRequest("/api/leave-requests", {
      method: "POST",
      body: JSON.stringify(data),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${params?.id}/leave-requests`, selectedYear] });
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${params?.id}/leave-balance`, selectedYear] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setIsAddingLeave(false);
      setLeaveForm({ startDate: "", endDate: "", leaveType: "annual", reason: "" });
    },
  });

  const handleLeaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate dates
    const start = new Date(leaveForm.startDate);
    const end = new Date(leaveForm.endDate);
    
    if (end < start) {
      alert('End date must be after or equal to start date');
      return;
    }
    
    // Convert date format from YYYY-MM-DD to DD/MM/YYYY
    const formatDate = (dateStr: string) => {
      const date = new Date(dateStr);
      return date.toLocaleDateString('en-GB');
    };

    // Calculate days count
    const diffTime = Math.abs(end.getTime() - start.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

    const submitData = {
      employeeId: params?.id,
      startDate: formatDate(leaveForm.startDate),
      endDate: formatDate(leaveForm.endDate),
      daysCount: diffDays,
      year: selectedYear,
      leaveType: leaveForm.leaveType,
      reason: leaveForm.reason,
    };

    createLeaveRequest.mutate(submitData);
  };

  if (employeeLoading || balanceLoading) {
    return (
      <div className="animate-pulse">
        <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <div className="bg-white p-6 rounded-lg shadow">
              <div className="h-6 bg-gray-200 rounded w-1/3 mb-4"></div>
              <div className="space-y-3">
                <div className="h-4 bg-gray-200 rounded w-1/2"></div>
                <div className="h-4 bg-gray-200 rounded w-2/3"></div>
                <div className="h-4 bg-gray-200 rounded w-1/4"></div>
              </div>
            </div>
          </div>
          <div>
            <div className="bg-white p-6 rounded-lg shadow">
              <div className="h-6 bg-gray-200 rounded w-1/2 mb-4"></div>
              <div className="space-y-3">
                <div className="h-4 bg-gray-200 rounded"></div>
                <div className="h-4 bg-gray-200 rounded"></div>
                <div className="h-4 bg-gray-200 rounded"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="text-center py-12">
        <div className="text-gray-500 text-lg mb-4">Employee not found</div>
        <Link href={tenantPath("/employees")} className="text-blue-600 hover:text-blue-700">← Back to Employees</Link>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900" data-testid="text-page-title">{employee.name}</h1>
          <p className="mt-1 text-gray-600">Employee Details & Leave Management</p>
        </div>
        <Link
          href={tenantPath("/employees")}
          className="text-gray-600 hover:text-gray-800"
          data-testid="link-back-to-employees"
        >
          ← Back to Employees
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Employee Details & Leave Management */}
        <div className="lg:col-span-2 space-y-6">
          {/* Employee Info */}
          <div className="bg-white p-6 rounded-lg shadow">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Employee Information</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-gray-500">Name</label>
                <p className="text-gray-900">{employee.name}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">Email</label>
                <p className="text-gray-900">{employee.email || "No email — admin-managed (no app access)"}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">Role / work description</label>
                <p className="text-gray-900">{employee.jobRole || "—"}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">Mobile</label>
                {employee.mobileNumber
                  ? <p className="text-gray-900">{employee.mobileNumber}</p>
                  : <p className="text-gray-400 italic text-sm">Not set</p>
                }
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">Join Date</label>
                <p className="text-gray-900">{employee.joinDate}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">Monthly Salary</label>
                <p className="text-gray-900">₹{employee.grossMonthlySalary?.toLocaleString('en-IN')}</p>
              </div>
              {leaveBalance && (
                <div>
                  <label className="text-sm font-medium text-gray-500">Daily Salary</label>
                  <p className="text-gray-900">₹{leaveBalance.dailySalary?.toFixed(2)}</p>
                </div>
              )}
              <div>
                <label className="text-sm font-medium text-gray-500">Status</label>
                <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                  employee.active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                }`}>
                  {employee.active ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">Work Location</label>
                <p className="text-gray-900">
                  {getWorkLocationName()}
                </p>
              </div>
            </div>
          </div>

          {/* Leave Request Form */}
          <div className="bg-white p-6 rounded-lg shadow">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold text-gray-900">Request Leave</h2>
              {!isAddingLeave && (
                <button
                  onClick={() => setIsAddingLeave(true)}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors"
                  data-testid="button-add-leave"
                >
                  Add Leave Request
                </button>
              )}
            </div>

            {isAddingLeave ? (
              <form onSubmit={handleLeaveSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="leaveType" className="block text-sm font-medium text-gray-700 mb-1">
                      Leave Type
                    </label>
                    <select
                      id="leaveType"
                      value={leaveForm.leaveType}
                      onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      data-testid="select-leave-type"
                    >
                      <option value="annual">Annual Leave</option>
                      <option value="sick">Sick Leave</option>
                      <option value="casual">Casual Leave</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="startDate" className="block text-sm font-medium text-gray-700 mb-1">
                      Start Date
                    </label>
                    <input
                      type="date"
                      id="startDate"
                      value={leaveForm.startDate}
                      onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      data-testid="input-start-date"
                    />
                  </div>

                  <div>
                    <label htmlFor="endDate" className="block text-sm font-medium text-gray-700 mb-1">
                      End Date
                    </label>
                    <input
                      type="date"
                      id="endDate"
                      value={leaveForm.endDate}
                      onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      data-testid="input-end-date"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="reason" className="block text-sm font-medium text-gray-700 mb-1">
                    Reason (Optional)
                  </label>
                  <textarea
                    id="reason"
                    value={leaveForm.reason}
                    onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Enter reason for leave"
                    data-testid="input-reason"
                  />
                </div>

                <div className="flex space-x-4">
                  <button
                    type="submit"
                    disabled={createLeaveRequest.isPending}
                    className="bg-green-600 hover:bg-green-700 disabled:bg-green-400 text-white px-4 py-2 rounded-lg transition-colors"
                    data-testid="button-submit-leave"
                  >
                    {createLeaveRequest.isPending ? "Submitting..." : "Submit Request"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAddingLeave(false)}
                    className="bg-gray-300 hover:bg-gray-400 text-gray-700 px-4 py-2 rounded-lg transition-colors"
                    data-testid="button-cancel-leave"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <p className="text-gray-600">Click "Add Leave Request" to request time off for this employee.</p>
            )}
          </div>

          {/* Leave History */}
          <div className="bg-white p-6 rounded-lg shadow">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold text-gray-900">Leave History</h2>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                data-testid="select-year"
              >
                <option value={new Date().getFullYear()}>{new Date().getFullYear()}</option>
                <option value={new Date().getFullYear() - 1}>{new Date().getFullYear() - 1}</option>
                <option value={new Date().getFullYear() + 1}>{new Date().getFullYear() + 1}</option>
              </select>
            </div>

            {leaveRequests && leaveRequests.length > 0 ? (
              <div className="space-y-3">
                {leaveRequests.map((request: any) => (
                  <div key={request.id} className="p-4 border border-gray-200 rounded-lg" data-testid={`card-leave-${request.id}`}>
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <div className="flex items-center space-x-3 mb-2">
                          <span className="font-medium text-gray-900 capitalize">{request.leaveType} Leave</span>
                          <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                            request.status === "approved" ? "bg-green-100 text-green-800" :
                            request.status === "rejected" ? "bg-red-100 text-red-800" :
                            "bg-yellow-100 text-yellow-800"
                          }`}>
                            {request.status.charAt(0).toUpperCase() + request.status.slice(1)}
                          </span>
                        </div>
                        <div className="text-sm text-gray-600">
                          <span>{request.startDate} to {request.endDate}</span>
                          <span className="ml-4">{request.daysCount} days</span>
                        </div>
                        {request.reason && (
                          <p className="text-sm text-gray-600 mt-1">{request.reason}</p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-600 text-center py-4">No leave records for {selectedYear}</p>
            )}
          </div>
        </div>

        {/* Leave Balance Summary */}
        <div>
          <div className="bg-white p-6 rounded-lg shadow sticky top-4">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Leave Balance ({selectedYear})</h2>
            
            {leaveBalance && (
              <div className="space-y-4">
                <div className="text-center p-4 bg-blue-50 rounded-lg" data-testid="card-allowable-leave">
                  <div className="text-2xl font-bold text-blue-600">{leaveBalance.allowableLeave}</div>
                  <div className="text-sm text-blue-700">Allowable Days</div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="text-center p-3 bg-green-50 rounded-lg" data-testid="card-used-leave">
                    <div className="text-xl font-bold text-green-600">{leaveBalance.usedLeave}</div>
                    <div className="text-xs text-green-700">Used Days</div>
                  </div>
                  
                  <div className="text-center p-3 bg-yellow-50 rounded-lg" data-testid="card-remaining-leave">
                    <div className="text-xl font-bold text-yellow-600">{leaveBalance.remainingLeave}</div>
                    <div className="text-xs text-yellow-700">Remaining</div>
                  </div>
                </div>

                {leaveBalance.excessLeave > 0 && (
                  <div className="border-t pt-4">
                    <div className="text-center p-4 bg-red-50 rounded-lg" data-testid="card-excess-leave">
                      <div className="text-xl font-bold text-red-600">{leaveBalance.excessLeave}</div>
                      <div className="text-sm text-red-700">Excess Days</div>
                    </div>
                    
                    <div className="mt-3 p-3 bg-red-100 rounded-lg">
                      <div className="text-sm font-medium text-red-800">Deduction Amount</div>
                      <div className="text-lg font-bold text-red-900">
                        ₹{leaveBalance.deductionAmount?.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </div>
                      <div className="text-xs text-red-700 mt-1">
                        {leaveBalance.excessLeave} excess days × ₹{leaveBalance.dailySalary?.toFixed(2)} per day
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}