import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRoute, useLocation } from "wouter";
import { useState, useEffect } from "react";
import { apiRequest } from "../lib/queryClient";
import { useTenant } from "../contexts/TenantContext";
import type { Employee } from "@shared/schema";

interface WorkLocation {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

export default function EditEmployee() {
  const [match, params] = useRoute("/t/:slug/employees/:id/edit");
  const [location, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { tenantPath, overtimeEnabled } = useTenant();
  
  const [formData, setFormData] = useState({
    name: "",
    jobRole: "",
    email: "",
    mobileNumber: "",
    grossMonthlySalary: "",
    overtimeRate: "",
    joinDate: "",
    isDogwalker: false,
    weeklyOffEntitled: false,
    overtimeEligible: false,
    workLocationId: "",
    customLocationLat: "",
    customLocationLng: "",
    customLocationName: ""
  });

  const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>([]);

  // Fetch existing employee data
  const { data: employee, isLoading } = useQuery<Employee>({
    queryKey: [`/api/employees/${params?.id}`],
    enabled: !!params?.id,
  });

  // Fetch all available work locations
  const { data: workLocations } = useQuery<WorkLocation[]>({
    queryKey: ['/api/work-locations'],
  });

  // Fetch employee's currently assigned work locations
  const { data: assignedLocations } = useQuery<WorkLocation[]>({
    queryKey: [`/api/employees/${params?.id}/work-locations`],
    enabled: !!params?.id,
  });

  // Update form when employee data loads
  useEffect(() => {
    if (employee) {
      setFormData({
        name: employee.name || "",
        jobRole: employee.jobRole || "",
        email: employee.email || "",
        mobileNumber: employee.mobileNumber || "",
        grossMonthlySalary: employee.grossMonthlySalary?.toString() || "",
        overtimeRate: employee.overtimeRate?.toString() || "",
        joinDate: employee.joinDate || "",
        isDogwalker: employee.isDogwalker || false,
        weeklyOffEntitled: employee.weeklyOffEntitled || false,
        overtimeEligible: employee.overtimeEligible || false,
        workLocationId: employee.workLocationId || "",
        customLocationLat: employee.customLocationLat?.toString() || "",
        customLocationLng: employee.customLocationLng?.toString() || "",
        customLocationName: employee.customLocationName || ""
      });
    }
  }, [employee]);

  // Update selected locations when assigned locations data loads
  useEffect(() => {
    if (assignedLocations) {
      setSelectedLocationIds(assignedLocations.map(l => l.id));
    }
  }, [assignedLocations]);

  const updateEmployee = useMutation({
    mutationFn: (data: any) => apiRequest(`/api/employees/${params?.id}`, {
      method: "PUT",
      body: JSON.stringify({
        ...data,
        grossMonthlySalary: parseFloat(data.grossMonthlySalary),
        overtimeRate: data.overtimeRate ? parseFloat(data.overtimeRate) : 0,
        workLocationId: data.workLocationId || null,
        customLocationLat: data.customLocationLat ? parseFloat(data.customLocationLat) : null,
        customLocationLng: data.customLocationLng ? parseFloat(data.customLocationLng) : null,
        customLocationName: data.customLocationName || null,
      }),
    }),
    onSuccess: async () => {
      // Also save the multi-location assignments
      await apiRequest(`/api/employees/${params?.id}/work-locations`, {
        method: "PUT",
        body: JSON.stringify({ locationIds: selectedLocationIds }),
      });
      queryClient.invalidateQueries({ queryKey: ["/api/employees"] });
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${params?.id}`] });
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${params?.id}/work-locations`] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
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

  const toggleLocation = (locationId: string) => {
    setSelectedLocationIds(prev =>
      prev.includes(locationId)
        ? prev.filter(id => id !== locationId)
        : [...prev, locationId]
    );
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
                Email Address <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <input
                type="email"
                id="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                onBlur={(e) => setFormData(prev => ({ ...prev, email: e.target.value.trim() }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Enter email address"
                data-testid="input-email"
              />
              <p className="mt-1 text-sm text-gray-500">Without email, this employee is admin-managed and cannot access the app.</p>
            </div>

            <div>
              <label htmlFor="jobRole" className="block text-sm font-medium text-gray-700 mb-1">
                Role / work description
              </label>
              <input
                type="text"
                id="jobRole"
                name="jobRole"
                value={formData.jobRole}
                onChange={handleChange}
                maxLength={120}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="e.g. Nanny 1, Nanny 2, Cook, Driver"
              />
              <p className="mt-1 text-sm text-gray-500">Use any short description that helps identify their work.</p>
            </div>

            <div>
              <label htmlFor="mobileNumber" className="block text-sm font-medium text-gray-700 mb-1">
                Mobile Number <span className="text-gray-400 font-normal">{formData.email.trim() ? "(optional)" : "(required without email)"}</span>
              </label>
              <input
                type="tel"
                id="mobileNumber"
                name="mobileNumber"
                value={formData.mobileNumber}
                onChange={handleChange}
                required={!formData.email.trim()}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="e.g. +91 98765 43210"
                data-testid="input-mobile"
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

            {overtimeEnabled && (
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
            )}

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

            <div className="flex items-center">
              <input
                type="checkbox"
                id="isDogwalker"
                name="isDogwalker"
                checked={formData.isDogwalker}
                onChange={(e) => setFormData({ ...formData, isDogwalker: e.target.checked })}
                className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <label htmlFor="isDogwalker" className="ml-2 block text-sm text-gray-700">
                This employee is a dogwalker (only sees Dog Walking page)
              </label>
            </div>

            <div className="flex items-center">
              <input
                type="checkbox"
                id="weeklyOffEntitled"
                name="weeklyOffEntitled"
                checked={formData.weeklyOffEntitled}
                onChange={(e) => setFormData({ ...formData, weeklyOffEntitled: e.target.checked })}
                className="h-4 w-4 text-purple-600 border-gray-300 rounded focus:ring-purple-500"
              />
              <label htmlFor="weeklyOffEntitled" className="ml-2 block text-sm text-gray-700">
                Entitled to weekly off (can mark weekly offs from home)
              </label>
            </div>

            <div className="flex items-center">
              <input
                type="checkbox"
                id="overtimeEligible"
                name="overtimeEligible"
                checked={formData.overtimeEligible}
                onChange={(e) => setFormData({ ...formData, overtimeEligible: e.target.checked })}
                className="h-4 w-4 text-orange-600 border-gray-300 rounded focus:ring-orange-500"
              />
              <label htmlFor="overtimeEligible" className="ml-2 block text-sm text-gray-700">
                Eligible for overtime (appears in overtime tracker)
              </label>
            </div>

            {/* Work Locations Section */}
            <div className="sm:col-span-2 border-t pt-4 mt-2">
              <h3 className="text-sm font-semibold text-gray-700 mb-1">Allowed Work Locations</h3>
              <p className="text-xs text-gray-500 mb-3">
                Check all locations where this employee is allowed to clock in from. If locations are selected here,
                they take priority over the single-location setting below. If none are selected, the single location
                (or Dolphin Building by default) is used.
              </p>

              {workLocations && workLocations.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4">
                  {workLocations.map(loc => (
                    <label
                      key={loc.id}
                      className={`flex items-start gap-3 p-3 border rounded-lg cursor-pointer transition-colors ${
                        selectedLocationIds.includes(loc.id)
                          ? 'border-blue-500 bg-blue-50'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selectedLocationIds.includes(loc.id)}
                        onChange={() => toggleLocation(loc.id)}
                        className="mt-0.5 h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                      />
                      <div>
                        <div className="text-sm font-medium text-gray-800">{loc.name}</div>
                        <div className="text-xs text-gray-500">{loc.latitude}, {loc.longitude}</div>
                      </div>
                    </label>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-amber-600 mb-4">
                  No locations defined yet. Go to the Locations page to add work locations first.
                </p>
              )}

              {selectedLocationIds.length > 0 && (
                <p className="text-xs text-blue-600 mb-4">
                  {selectedLocationIds.length} location{selectedLocationIds.length !== 1 ? 's' : ''} selected — employee can clock in from any of these.
                </p>
              )}

              {/* Fallback single-location selector (used only when no multi-locations are assigned) */}
              {selectedLocationIds.length === 0 && (
                <div>
                  <label htmlFor="workLocationId" className="block text-sm font-medium text-gray-700 mb-1">
                    Fallback Single Location
                  </label>
                  <select
                    id="workLocationId"
                    name="workLocationId"
                    value={formData.workLocationId}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="">Dolphin Building (Default)</option>
                    {workLocations?.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name} ({loc.latitude}, {loc.longitude})
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-gray-400 mt-1">
                    Only applies when no locations are checked above.
                  </p>
                </div>
              )}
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
