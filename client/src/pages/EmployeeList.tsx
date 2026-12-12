import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation, useRoute } from "wouter";
import { apiRequest } from "../lib/queryClient";
import { useAuth } from "../hooks/useAuth";
import { Edit2, Trash2, Eye, MoreVertical, UserX, UserCheck, Calendar, CalendarOff, KeyRound } from "lucide-react";
import { useContext, createContext, useState, useRef, useEffect } from "react";
import { AccessLinkModal } from "../components/AccessLinkModal";

// Import tenant context from App.tsx - we'll create a simple version here if needed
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

// Simple dropdown menu component
function DropdownMenu({ employeeId, employeeName, isActive, hasEmail, onAccessLink, onToggleActive, onDelete }: {
  employeeId: string;
  employeeName: string;
  isActive: boolean;
  hasEmail: boolean;
  onAccessLink: () => void;
  onToggleActive: () => void;
  onDelete: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={(e) => {
          e.stopPropagation();
          console.log('[DROPDOWN] Three-dot button clicked for employee:', employeeId);
          setIsOpen(!isOpen);
        }}
        className="text-gray-600 hover:text-gray-900 p-1 rounded hover:bg-gray-50"
        title="More Actions"
        data-testid={`button-more-${employeeId}`}
      >
        <MoreVertical size={16} />
      </button>
      {isOpen && (
        <div className="absolute right-0 mt-2 w-52 bg-white rounded-md shadow-lg z-10 border border-gray-200">
          <div className="py-1">
            {isActive && hasEmail && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onAccessLink();
                  setIsOpen(false);
                }}
                className="w-full text-left px-4 py-2 text-sm text-teal-900 hover:bg-teal-50 flex items-center"
                data-testid={`menu-access-link-${employeeId}`}
              >
                <KeyRound className="mr-2 h-4 w-4" />
                1-Click Access Link
              </button>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                console.log('[DROPDOWN] Toggle active clicked for employee:', employeeId, 'calling handler');
                onToggleActive();
                setIsOpen(false);
              }}
              className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 flex items-center"
              data-testid={`menu-toggle-active-${employeeId}`}
            >
              {isActive ? (
                <>
                  <UserX className="mr-2 h-4 w-4" />
                  Deactivate
                </>
              ) : (
                <>
                  <UserCheck className="mr-2 h-4 w-4" />
                  Reactivate
                </>
              )}
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                console.log('[DROPDOWN] Delete clicked for employee:', employeeId, 'calling handler');
                onDelete();
                setIsOpen(false);
              }}
              className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center"
              data-testid={`menu-delete-${employeeId}`}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Delete
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function EmployeeList() {
  const [location, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { isAdmin } = useAuth();
  const { tenantPath } = useTenant();
  const [accessLinkTarget, setAccessLinkTarget] = useState<{ employeeId: string; name: string } | null>(null);
  const { data: employees, isLoading } = useQuery({
    queryKey: ["/api/employees"]
  });
  
  const { data: workLocations } = useQuery({
    queryKey: ["/api/work-locations"]
  });

  const { data: employeeWorkLocations } = useQuery<Record<string, any[]>>({
    queryKey: ["/api/employee-work-locations"],
  });
  
  // Create lookup map for work locations
  const locationMap = new Map<string, string>();
  if (workLocations) {
    (workLocations as any[]).forEach((loc: any) => {
      locationMap.set(loc.id, loc.name);
    });
  }
  
  // Helper to get location name for an employee — junction table takes priority
  const getLocationName = (employee: any): string => {
    const assigned = employeeWorkLocations?.[employee.id];
    if (assigned && assigned.length > 0) {
      return assigned.map((l: any) => l.name).join(', ');
    }
    if (employee.workLocationId && locationMap.has(employee.workLocationId)) {
      return locationMap.get(employee.workLocationId)!;
    }
    return employee.customLocationName || 'Dolphin Building';
  };

  const toggleEmployeeActive = useMutation({
    mutationFn: (id: string) => {
      console.log('[DEBUG] Toggling employee active status for ID:', id);
      return apiRequest(`/api/employees/${id}/toggle-active`, {
        method: "PATCH",
      });
    },
    onSuccess: (data: any) => {
      console.log('[DEBUG] Toggle successful, response:', data);
      queryClient.invalidateQueries({ queryKey: ["/api/employees"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      alert(`Employee ${data.active ? 'reactivated' : 'deactivated'} successfully`);
    },
    onError: (error: any) => {
      console.error('[DEBUG] Toggle failed, error:', error);
      const errorMessage = error.message || "Failed to update employee status";
      alert(errorMessage);
    },
  });

  const toggleWeeklyOff = useMutation({
    mutationFn: (id: string) => {
      return apiRequest(`/api/employees/${id}/toggle-weekly-off`, {
        method: "PATCH",
      });
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/employees"] });
      alert(`Weekly off ${data.weeklyOffEntitled ? 'enabled' : 'disabled'} for employee`);
    },
    onError: (error: any) => {
      alert(error.message || "Failed to update weekly off status");
    },
  });

  const toggleAttendance = useMutation({
    mutationFn: (id: string) => {
      return apiRequest(`/api/employees/${id}/toggle-attendance-required`, {
        method: "PATCH",
      });
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/employees"] });
      alert(`Attendance ${data.attendanceRequired ? 'required' : 'not required'} for employee`);
    },
    onError: (error: any) => {
      alert(error.message || "Failed to update attendance status");
    },
  });

  const deleteEmployee = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/employees/${id}`, {
      method: "DELETE",
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/employees"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      alert("Employee deleted successfully");
    },
    onError: (error: any) => {
      const errorMessage = error.message || "Failed to delete employee";
      alert(errorMessage);
    },
  });

  const handleEdit = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setLocation(tenantPath(`/employees/${id}/edit`));
  };

  const handleToggleActive = (id: string, name: string, isActive: boolean) => {
    console.log('[DEBUG] handleToggleActive called', { id, name, isActive });
    const action = isActive ? "deactivate" : "reactivate";
    const confirmed = confirm(`Are you sure you want to ${action} employee "${name}"?`);
    console.log('[DEBUG] User confirmed:', confirmed);
    if (confirmed) {
      console.log('[DEBUG] Calling toggleEmployeeActive.mutate');
      toggleEmployeeActive.mutate(id);
    }
  };

  const handleDelete = (id: string, name: string) => {
    if (confirm(`Are you sure you want to permanently delete employee "${name}"? This action cannot be undone and will only work if the employee has no leave records or overtime entries.`)) {
      deleteEmployee.mutate(id);
    }
  };

  const handleView = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setLocation(tenantPath(`/employees/${id}`));
  };

  if (isLoading) {
    return (
      <div className="animate-pulse">
        <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
        <div className="space-y-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="bg-white p-6 rounded-lg shadow">
              <div className="h-6 bg-gray-200 rounded w-1/3 mb-2"></div>
              <div className="h-4 bg-gray-200 rounded w-1/2"></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900" data-testid="text-page-title">Employees</h1>
          <p className="mt-1 text-gray-600">Manage your organization's employees</p>
        </div>
        {isAdmin && (
          <a
            href={tenantPath("/employees/new")}
            className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
            data-testid="button-add-employee"
          >
            Add Employee
          </a>
        )}
      </div>

      {employees && Array.isArray(employees) && employees.length > 0 ? (
        <div className="employee-table-scroll bg-white shadow rounded-lg overflow-x-auto">
          <table className="employee-table min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Email
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Mobile
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Join Date
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Salary
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Work Location
                </th>
                {isAdmin && (
                  <>
                    <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Weekly Off
                    </th>
                    <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Attendance
                    </th>
                  </>
                )}
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {(employees as any[]).map((employee: any) => (
                <tr key={employee.id} data-testid={`row-employee-${employee.id}`} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="font-medium text-gray-900">{employee.name}</div>
                    {employee.jobRole && <div className="mt-0.5 text-xs font-medium text-gray-500">{employee.jobRole}</div>}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {employee.email
                      ? <div className="text-gray-600">{employee.email}</div>
                      : <div className="text-gray-500 text-sm">No email — admin-managed</div>
                    }
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {employee.mobileNumber
                      ? <div className="text-gray-600">{employee.mobileNumber}</div>
                      : <div className="text-gray-400 italic text-sm">Not set</div>
                    }
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-gray-600">{employee.joinDate}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-gray-600">₹{employee.grossMonthlySalary?.toLocaleString('en-IN')}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                      employee.active 
                        ? 'bg-green-100 text-green-800' 
                        : 'bg-red-100 text-red-800'
                    }`}>
                      {employee.active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-gray-600 text-sm">
                      {getLocationName(employee)}
                    </div>
                  </td>
                  {isAdmin && (
                    <>
                      <td className="px-6 py-4 whitespace-nowrap text-center">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleWeeklyOff.mutate(employee.id);
                          }}
                          disabled={toggleWeeklyOff.isPending}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 ${
                            employee.weeklyOffEntitled
                              ? 'bg-green-500'
                              : 'bg-gray-300'
                          }`}
                          title={employee.weeklyOffEntitled ? 'Click to disable weekly off' : 'Click to enable weekly off'}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-lg transition-transform duration-200 ease-in-out ${
                              employee.weeklyOffEntitled ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-center">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleAttendance.mutate(employee.id);
                          }}
                          disabled={toggleAttendance.isPending}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${
                            employee.attendanceRequired
                              ? 'bg-blue-500'
                              : 'bg-gray-300'
                          }`}
                          title={employee.attendanceRequired ? 'Click to disable attendance requirement' : 'Click to enable attendance requirement'}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-lg transition-transform duration-200 ease-in-out ${
                              employee.attendanceRequired ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </td>
                    </>
                  )}
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex space-x-2">
                      <button
                        onClick={(e) => handleView(employee.id, e)}
                        className="text-blue-600 hover:text-blue-900 p-1 rounded hover:bg-blue-50"
                        title="View Details"
                        data-testid={`button-view-${employee.id}`}
                      >
                        <Eye size={16} />
                      </button>
                      {isAdmin && (
                        <>
                          <button
                            onClick={(e) => handleEdit(employee.id, e)}
                            className="text-green-600 hover:text-green-900 p-1 rounded hover:bg-green-50"
                            title="Edit Employee"
                            data-testid={`button-edit-${employee.id}`}
                          >
                            <Edit2 size={16} />
                          </button>
                          <DropdownMenu
                            employeeId={employee.id}
                            employeeName={employee.name}
                            isActive={employee.active}
                            hasEmail={Boolean(employee.email?.trim())}
                            onAccessLink={() => setAccessLinkTarget({ employeeId: employee.id, name: employee.name })}
                            onToggleActive={() => handleToggleActive(employee.id, employee.name, employee.active)}
                            onDelete={() => handleDelete(employee.id, employee.name)}
                          />
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="text-center py-12">
          <div className="text-gray-500 text-lg mb-4">No employees found</div>
          <p className="text-gray-400 mb-6">Get started by adding your first employee</p>
          {isAdmin && (
            <a
              href={tenantPath("/employees/new")}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
              data-testid="button-add-first-employee"
            >
              Add First Employee
            </a>
          )}
        </div>
      )}

      <AccessLinkModal
        target={accessLinkTarget}
        onClose={() => setAccessLinkTarget(null)}
      />
    </div>
  );
}