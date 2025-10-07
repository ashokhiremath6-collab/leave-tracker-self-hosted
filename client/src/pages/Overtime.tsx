import { useState, useContext, createContext } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { apiRequest, queryClient } from "../lib/queryClient";
import { useAuth } from "../hooks/useAuth";
import { Trash2, Clock, DollarSign } from "lucide-react";

// Tenant context helper
interface TenantContextType {
  tenantSlug: string;
  tenantPath: (path: string) => string;
}

const TenantContext = createContext<TenantContextType | null>(null);

function useTenant() {
  const context = useContext(TenantContext);
  if (!context) {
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

export default function Overtime() {
  const { user } = useAuth();
  const [formData, setFormData] = useState({
    date: "",
    startTime: "",
    endTime: "",
  });

  // Get current employee profile
  const { data: employee } = useQuery({
    queryKey: ["/api/me/employee"],
  });

  // Fetch overtime entries
  const { data: overtimeEntries = [], isLoading: entriesLoading } = useQuery({
    queryKey: ["/api/overtime"],
    enabled: !!employee?.id,
  });

  // Create overtime entry mutation
  const createEntry = useMutation({
    mutationFn: (data: any) => apiRequest("/api/overtime", {
      method: "POST",
      body: JSON.stringify(data),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/overtime"] });
      setFormData({ date: "", startTime: "", endTime: "" });
    },
  });

  // Delete overtime entry mutation
  const deleteEntry = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/overtime/${id}`, {
      method: "DELETE",
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/overtime"] });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!employee?.id) {
      return;
    }

    // Convert date from YYYY-MM-DD to DD/MM/YYYY
    const [year, month, day] = formData.date.split('-');
    const formattedDate = `${day}/${month}/${year}`;

    createEntry.mutate({
      employeeId: employee.id,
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
  const monthlyEntries = overtimeEntries.filter((entry: any) => {
    const [day, month, year] = entry.date.split('/');
    return parseInt(month) === currentMonth && parseInt(year) === currentYear;
  });
  
  const totalHours = monthlyEntries.reduce((sum: number, entry: any) => sum + entry.hoursWorked, 0);
  const totalAmount = monthlyEntries.reduce((sum: number, entry: any) => sum + entry.amount, 0);

  if (!employee) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">You need an employee profile to track overtime.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header with Monthly Summary */}
      <div className="bg-gradient-to-r from-purple-600 to-indigo-600 rounded-lg shadow-lg p-6 text-white">
        <h1 className="text-2xl font-bold mb-4" data-testid="text-page-title">Overtime Tracker</h1>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white/10 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-2">
              <DollarSign className="h-5 w-5" />
              <span className="text-sm font-medium">Hourly Rate</span>
            </div>
            <p className="text-2xl font-bold" data-testid="text-overtime-rate">₹{employee.overtimeRate || 0}/hr</p>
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
            {overtimeEntries.map((entry: any) => (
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
    </div>
  );
}
