import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "../lib/queryClient";
import { useAuth } from "../hooks/useAuth";
import { Trash2, Clock, Users, AlertCircle } from "lucide-react";

interface Employee {
  id: string;
  name: string;
  email: string;
}

interface LateAttendanceRecord {
  id: string;
  employeeId: string;
  date: string;
  scheduledTime: string;
  actualTime: string;
  lateMinutes: number;
  reason?: string;
  createdAt: string;
}

export default function LateAttendance() {
  const { user } = useAuth();
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("");
  const [formData, setFormData] = useState({
    date: "",
    scheduledTime: "09:00",
    actualTime: "",
    reason: "",
  });

  const { data: employees = [], isLoading: employeesLoading, error: employeesError } = useQuery<Employee[]>({
    queryKey: ["/api/employees"],
  });

  const { data: myEmployee } = useQuery<Employee>({
    queryKey: ["/api/me/employee"],
  });

  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  const activeEmployeeId = selectedEmployeeId || myEmployee?.id || "";

  const { data: lateRecords = [], isLoading: recordsLoading } = useQuery<LateAttendanceRecord[]>({
    queryKey: activeEmployeeId ? [`/api/late-attendance?employeeId=${activeEmployeeId}`] : ["/api/late-attendance"],
  });

  const createRecord = useMutation({
    mutationFn: (data: any) => apiRequest("/api/late-attendance", {
      method: "POST",
      body: JSON.stringify(data),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ 
        predicate: (query) => {
          const queryKey = query.queryKey[0];
          return typeof queryKey === 'string' && queryKey.startsWith('/api/late-attendance');
        }
      });
      setFormData({ date: "", scheduledTime: "09:00", actualTime: "", reason: "" });
    },
  });

  const deleteRecord = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/late-attendance/${id}`, {
      method: "DELETE",
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ 
        predicate: (query) => {
          const queryKey = query.queryKey[0];
          return typeof queryKey === 'string' && queryKey.startsWith('/api/late-attendance');
        }
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!activeEmployeeId) {
      return;
    }

    const [year, month, day] = formData.date.split('-');
    const formattedDate = `${day}/${month}/${year}`;

    createRecord.mutate({
      employeeId: activeEmployeeId,
      date: formattedDate,
      scheduledTime: formData.scheduledTime,
      actualTime: formData.actualTime,
      reason: formData.reason || undefined,
    });
  };

  const handleDelete = (id: string) => {
    if (confirm("Are you sure you want to delete this late attendance record?")) {
      deleteRecord.mutate(id);
    }
  };

  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();
  const monthlyRecords = lateRecords.filter((record) => {
    try {
      const [day, month, year] = record.date.split('/');
      return parseInt(month) === currentMonth && parseInt(year) === currentYear;
    } catch {
      return false;
    }
  });
  
  const totalLateInstances = monthlyRecords.length;
  const totalLateMinutes = monthlyRecords.reduce((sum, record) => sum + (record.lateMinutes || 0), 0);
  const avgLateMinutes = totalLateInstances > 0 ? Math.round(totalLateMinutes / totalLateInstances) : 0;

  const getEmployeeName = (employeeId: string) => {
    const emp = employees.find(e => e.id === employeeId);
    return emp?.name || 'Unknown';
  };

  if (employeesLoading) {
    return (
      <div className="space-y-6">
        <h1 className="border-l-4 border-purple-700 pl-4 text-3xl font-bold text-gray-900">Late Attendance</h1>
        <div className="flex justify-center items-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
        </div>
      </div>
    );
  }

  if (employeesError) {
    return (
      <div className="space-y-6">
        <h1 className="border-l-4 border-purple-700 pl-4 text-3xl font-bold text-gray-900">Late Attendance</h1>
        <div className="text-center py-12">
          <p className="text-red-600">Failed to load employees. Please try refreshing the page.</p>
        </div>
      </div>
    );
  }

  if (!isAdmin && !myEmployee) {
    return (
      <div className="space-y-6">
        <h1 className="border-l-4 border-purple-700 pl-4 text-3xl font-bold text-gray-900">Late Attendance</h1>
        <div className="text-center py-12">
          <p className="text-gray-600">You need an employee profile to view late attendance records.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="border-l-4 border-purple-700 pl-4 text-3xl font-bold text-gray-900">Late Attendance</h1>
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
          >
            <option value="">All Employees</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white shadow rounded-lg p-6">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-red-100 rounded-full">
              <AlertCircle className="h-6 w-6 text-red-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">Late Instances (This Month)</p>
              <p className="text-2xl font-semibold text-gray-900">{totalLateInstances}</p>
            </div>
          </div>
        </div>
        
        <div className="bg-white shadow rounded-lg p-6">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-orange-100 rounded-full">
              <Clock className="h-6 w-6 text-orange-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">Total Late Minutes</p>
              <p className="text-2xl font-semibold text-gray-900">{totalLateMinutes}</p>
            </div>
          </div>
        </div>
        
        <div className="bg-white shadow rounded-lg p-6">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-yellow-100 rounded-full">
              <Clock className="h-6 w-6 text-yellow-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">Avg. Late (minutes)</p>
              <p className="text-2xl font-semibold text-gray-900">{avgLateMinutes}</p>
            </div>
          </div>
        </div>
      </div>

      {isAdmin && (
        <div className="bg-white shadow rounded-lg p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Record Late Attendance</h3>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Employee</label>
              <select
                value={activeEmployeeId}
                onChange={(e) => setSelectedEmployeeId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                required
              >
                <option value="">Select employee</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>{emp.name}</option>
                ))}
              </select>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
              <input
                type="date"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                required
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Scheduled Time</label>
              <input
                type="time"
                value={formData.scheduledTime}
                onChange={(e) => setFormData({ ...formData, scheduledTime: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                required
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Actual Time</label>
              <input
                type="time"
                value={formData.actualTime}
                onChange={(e) => setFormData({ ...formData, actualTime: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                required
              />
            </div>
            
            <div className="flex items-end">
              <button
                type="submit"
                disabled={createRecord.isPending || !activeEmployeeId}
                className="w-full px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {createRecord.isPending ? "Recording..." : "Record"}
              </button>
            </div>
          </form>
          
          <div className="mt-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">Reason (Optional)</label>
            <input
              type="text"
              value={formData.reason}
              onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
              placeholder="e.g., Traffic, Personal emergency"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>
        </div>
      )}

      <div className="bg-white shadow rounded-lg overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">Late Attendance Records</h3>
        </div>
        
        {recordsLoading ? (
          <div className="flex justify-center items-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
          </div>
        ) : lateRecords.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            No late attendance records found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  {isAdmin && <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Employee</th>}
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Scheduled</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actual</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Late By</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Reason</th>
                  {isAdmin && <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {lateRecords.map((record) => (
                  <tr key={record.id} className="hover:bg-gray-50">
                    {isAdmin && (
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {getEmployeeName(record.employeeId)}
                      </td>
                    )}
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{record.date}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">{record.scheduledTime}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">{record.actualTime}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        record.lateMinutes > 30 ? 'bg-red-100 text-red-800' : 
                        record.lateMinutes > 15 ? 'bg-orange-100 text-orange-800' : 
                        'bg-yellow-100 text-yellow-800'
                      }`}>
                        {record.lateMinutes} min
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {record.reason || '-'}
                    </td>
                    {isAdmin && (
                      <td className="px-6 py-4 whitespace-nowrap">
                        <button
                          onClick={() => handleDelete(record.id)}
                          className="text-red-600 hover:text-red-800 p-1"
                          title="Delete record"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
