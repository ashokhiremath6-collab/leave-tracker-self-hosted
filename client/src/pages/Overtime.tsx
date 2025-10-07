import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "../lib/queryClient";
import { useAuth } from "../hooks/useAuth";
import { Trash2, Clock, DollarSign, Users } from "lucide-react";

interface Employee {
  id: string;
  name: string;
  email: string;
  overtimeRate?: number;
  grossMonthlySalary?: number;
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

export default function Overtime() {
  const { user } = useAuth();
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("");
  const [formData, setFormData] = useState({
    date: "",
    startTime: "",
    endTime: "",
  });

  // Fetch all employees
  const { data: employees = [], isLoading: employeesLoading, error: employeesError } = useQuery<Employee[]>({
    queryKey: ["/api/employees"],
  });

  // Get current user's employee profile
  const { data: myEmployee } = useQuery<Employee>({
    queryKey: ["/api/me/employee"],
  });

  // Determine which employee to work with
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  const activeEmployeeId = selectedEmployeeId || myEmployee?.id || "";
  const activeEmployee = employees.find((emp) => emp.id === activeEmployeeId);

  // Fetch overtime entries for the selected employee
  const { data: overtimeEntries = [], isLoading: entriesLoading } = useQuery<OvertimeEntry[]>({
    queryKey: activeEmployeeId ? [`/api/overtime?employeeId=${activeEmployeeId}`] : ["/api/overtime"],
    enabled: !!activeEmployeeId,
  });

  // Create overtime entry mutation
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
      setFormData({ date: "", startTime: "", endTime: "" });
    },
  });

  // Delete overtime entry mutation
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
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!activeEmployeeId) {
      return;
    }

    // Convert date from YYYY-MM-DD to DD/MM/YYYY
    const [year, month, day] = formData.date.split('-');
    const formattedDate = `${day}/${month}/${year}`;

    createEntry.mutate({
      employeeId: activeEmployeeId,
      date: formattedDate,
      startTime: formData.startTime,
      endTime: formData.endTime,
    });
  };

  const handleDelete = (id: string) => {
    if (confirm("Are you sure you want to delete this overtime entry?")) {
      deleteEntry.mutate(id);
    }
  };

  // Calculate current month totals
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();
  const monthlyEntries = overtimeEntries.filter((entry) => {
    try {
      const [day, month, year] = entry.date.split('/');
      return parseInt(month) === currentMonth && parseInt(year) === currentYear;
    } catch {
      return false;
    }
  });
  
  const totalHours = monthlyEntries.reduce((sum, entry) => sum + (entry.hoursWorked || 0), 0);
  const totalAmount = monthlyEntries.reduce((sum, entry) => sum + (entry.amount || 0), 0);

  if (employeesLoading) {
    return (
      <div className="flex justify-center items-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
      </div>
    );
  }

  if (employeesError) {
    return (
      <div className="text-center py-12">
        <p className="text-red-600">Failed to load employees. Please try refreshing the page.</p>
      </div>
    );
  }

  if (!isAdmin && !myEmployee) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">You need an employee profile to track overtime.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Employee Selector for Admins */}
      {isAdmin && (
        <div className="bg-white shadow rounded-lg p-6">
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
            data-testid="select-employee"
          >
            <option value="">Select an employee...</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} - {emp.email}
              </option>
            ))}
          </select>
        </div>
      )}

      {activeEmployee && (
        <>
          {/* Header with Monthly Summary */}
          <div className="bg-gradient-to-r from-purple-600 to-indigo-600 rounded-lg shadow-lg p-6 text-white">
            <div className="flex items-center justify-between mb-4">
              <h1 className="text-2xl font-bold" data-testid="text-page-title">Overtime Tracker</h1>
              {isAdmin && (
                <div className="bg-white/20 px-3 py-1 rounded-full">
                  <p className="text-sm font-medium">{activeEmployee.name}</p>
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white/10 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <DollarSign className="h-5 w-5" />
                  <span className="text-sm font-medium">Hourly Rate</span>
                </div>
                <p className="text-2xl font-bold" data-testid="text-overtime-rate">₹{activeEmployee.overtimeRate || 0}/hr</p>
              </div>
              <div className="bg-white/10 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Clock className="h-5 w-5" />
                  <span className="text-sm font-medium">This Month Hours</span>
                </div>
                <p className="text-2xl font-bold" data-testid="text-monthly-hours">{totalHours.toFixed(2)}</p>
              </div>
              <div className="bg-white/10 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <DollarSign className="h-5 w-5" />
                  <span className="text-sm font-medium">This Month Amount</span>
                </div>
                <p className="text-2xl font-bold" data-testid="text-monthly-amount">₹{totalAmount.toFixed(2)}</p>
              </div>
            </div>
          </div>

          {/* Add Overtime Entry Form */}
          <div className="bg-white shadow rounded-lg p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Add Overtime Entry</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="date" className="block text-sm font-medium text-gray-700 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    id="date"
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    data-testid="input-date"
                  />
                </div>
                <div>
                  <label htmlFor="startTime" className="block text-sm font-medium text-gray-700 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    id="startTime"
                    value={formData.startTime}
                    onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    data-testid="input-start-time"
                  />
                </div>
                <div>
                  <label htmlFor="endTime" className="block text-sm font-medium text-gray-700 mb-1">
                    End Time
                  </label>
                  <input
                    type="time"
                    id="endTime"
                    value={formData.endTime}
                    onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    data-testid="input-end-time"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={createEntry.isPending}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-400 text-white rounded-lg transition-colors"
                  data-testid="button-add-overtime"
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

          {/* Overtime Entries List */}
          <div className="bg-white shadow rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">Overtime History</h2>
            </div>
            
            {entriesLoading ? (
              <div className="p-6">
                <div className="animate-pulse space-y-3">
                  {[1, 2, 3].map(i => (
                    <div key={i} className="h-16 bg-gray-200 rounded"></div>
                  ))}
                </div>
              </div>
            ) : overtimeEntries.length === 0 ? (
              <div className="p-6 text-center text-gray-500">
                No overtime entries yet. Add your first entry above.
              </div>
            ) : (
              <div className="divide-y divide-gray-200">
                {overtimeEntries.map((entry) => (
                  <div key={entry.id} className="p-4 hover:bg-gray-50 transition-colors" data-testid={`overtime-entry-${entry.id}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-4">
                          <div>
                            <p className="font-medium text-gray-900">{entry.date}</p>
                            <p className="text-sm text-gray-600">
                              {entry.startTime} - {entry.endTime}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm text-gray-600">Hours</p>
                            <p className="font-semibold text-gray-900">{entry.hoursWorked.toFixed(2)}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm text-gray-600">Amount</p>
                            <p className="font-semibold text-green-600">₹{entry.amount.toFixed(2)}</p>
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => handleDelete(entry.id)}
                        disabled={deleteEntry.isPending}
                        className="ml-4 p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                        data-testid={`button-delete-${entry.id}`}
                      >
                        <Trash2 className="h-5 w-5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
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
