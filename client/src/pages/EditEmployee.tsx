import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRoute, useLocation } from "wouter";
import { useState, useEffect, useContext, createContext } from "react";
import { apiRequest } from "../lib/queryClient";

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
    const tenantSlug = tenantMatch ? tenantMatch[1] : 'default';
    
    const tenantPath = (path: string) => {
      const cleanPath = path.startsWith('/') ? path : `/${path}`;
      return `/t/${tenantSlug}${cleanPath}`;
    };
    
    return { tenantSlug, tenantPath };
  }
  return context;
}

export default function EditEmployee() {
  const [match, params] = useRoute("/t/:slug/employees/:id/edit");
  const [location, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { tenantPath } = useTenant();
  
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    grossMonthlySalary: "",
    overtimeRate: "",
    joinDate: "",
    active: true
  });

  // Fetch existing employee data
  const { data: employee, isLoading } = useQuery({
    queryKey: [`/api/employees/${params?.id}`],
    enabled: !!params?.id,
  });

  // Update form when employee data loads
  useEffect(() => {
    if (employee) {
      setFormData({
        name: employee.name || "",
        email: employee.email || "",
        grossMonthlySalary: employee.grossMonthlySalary?.toString() || "",
        overtimeRate: employee.overtimeRate?.toString() || "",
        joinDate: employee.joinDate || "",
        active: employee.active ?? true
      });
    }
  }, [employee]);

  const updateEmployee = useMutation({
    mutationFn: (data: any) => apiRequest(`/api/employees/${params?.id}`, {
      method: "PUT",
      body: JSON.stringify({
        ...data,
        grossMonthlySalary: parseFloat(data.grossMonthlySalary),
        overtimeRate: data.overtimeRate ? parseFloat(data.overtimeRate) : 0,
      }),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/employees"] });
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${params?.id}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      // Navigate back to employee detail page
      setLocation(tenantPath(`/employees/${params?.id}`));
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateEmployee.mutate(formData);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    setFormData({
      ...formData,
      [name]: type === "checkbox" ? (e.target as HTMLInputElement).checked : value,
    });
  };

  if (isLoading) {
    return (
      <div className="animate-pulse">
        <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="space-y-4">
            {[1, 2, 3, 4].map(i => (
              <div key={i}>
                <div className="h-4 bg-gray-200 rounded w-1/4 mb-2"></div>
                <div className="h-10 bg-gray-200 rounded"></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="text-center py-12">
        <div className="text-gray-500 text-lg mb-4">Employee not found</div>
        <button
          onClick={() => setLocation(tenantPath("/employees"))}
          className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
        >
          Back to Employees
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900" data-testid="text-page-title">Edit Employee</h1>
        <p className="mt-1 text-gray-600">Update employee information</p>
      </div>

      <div className="bg-white shadow rounded-lg">
        <form onSubmit={handleSubmit} className="p-6">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
                Full Name
              </label>
              <input
                type="text"
                id="name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Enter full name"
                data-testid="input-name"
              />
            </div>

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                Email Address
              </label>
              <input
                type="email"
                id="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Enter email address"
                data-testid="input-email"
              />
            </div>

            <div>
              <label htmlFor="grossMonthlySalary" className="block text-sm font-medium text-gray-700 mb-1">
                Monthly Salary (₹)
              </label>
              <input
                type="number"
                id="grossMonthlySalary"
                name="grossMonthlySalary"
                value={formData.grossMonthlySalary}
                onChange={handleChange}
                required
                min="0"
                step="0.01"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Enter monthly salary"
                data-testid="input-salary"
              />
            </div>

            <div>
              <label htmlFor="overtimeRate" className="block text-sm font-medium text-gray-700 mb-1">
                Overtime Rate (₹/hour)
              </label>
              <input
                type="number"
                id="overtimeRate"
                name="overtimeRate"
                value={formData.overtimeRate}
                onChange={handleChange}
                min="0"
                step="0.01"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Enter overtime rate per hour"
                data-testid="input-overtime-rate"
              />
            </div>

            <div>
              <label htmlFor="joinDate" className="block text-sm font-medium text-gray-700 mb-1">
                Join Date
              </label>
              <input
                type="text"
                id="joinDate"
                name="joinDate"
                value={formData.joinDate}
                onChange={handleChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="DD/MM/YYYY"
                data-testid="input-join-date"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="flex items-center">
                <input
                  type="checkbox"
                  name="active"
                  checked={formData.active}
                  onChange={handleChange}
                  className="rounded border-gray-300 text-blue-600 shadow-sm focus:border-blue-300 focus:ring focus:ring-blue-200 focus:ring-opacity-50"
                  data-testid="input-active"
                />
                <span className="ml-2 text-sm text-gray-700">Employee is active</span>
              </label>
            </div>
          </div>

          <div className="flex justify-between mt-6">
            <button
              type="button"
              onClick={() => setLocation(tenantPath(`/employees/${params?.id}`))}
              className="bg-gray-300 hover:bg-gray-400 text-gray-700 font-medium py-2 px-4 rounded-lg transition-colors"
              data-testid="button-cancel"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updateEmployee.isPending}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition-colors disabled:opacity-50"
              data-testid="button-update"
            >
              {updateEmployee.isPending ? "Updating..." : "Update Employee"}
            </button>
          </div>

          {updateEmployee.error && (
            <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-red-700">Failed to update employee. Please try again.</p>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}