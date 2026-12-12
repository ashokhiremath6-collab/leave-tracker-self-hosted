import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation, Link } from "wouter";
import { apiRequest } from "../lib/queryClient";
import { useTenant } from "../contexts/TenantContext";

export default function AddEmployee() {
  const [location, setLocation] = useLocation();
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
  });

  const queryClient = useQueryClient();
  
  const createEmployee = useMutation({
    mutationFn: (data: any) => apiRequest("/api/employees", {
      method: "POST",
      body: JSON.stringify({
        ...data,
        grossMonthlySalary: parseFloat(data.grossMonthlySalary),
        overtimeRate: data.overtimeRate ? parseFloat(data.overtimeRate) : 0,
      }),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/employees"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      // Reset form
      setFormData({ name: "", jobRole: "", email: "", mobileNumber: "", grossMonthlySalary: "", overtimeRate: "", joinDate: "", isDogwalker: false, weeklyOffEntitled: false, overtimeEligible: false });
      // Navigate back to employees list
      setLocation(tenantPath("/employees"));
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createEmployee.mutate({
      ...formData,
      email: formData.email.trim(),
    });
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900" data-testid="text-page-title">Add Employee</h1>
        <p className="mt-1 text-gray-600">Add a new employee to your organization</p>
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
              <p className="mt-1 text-sm text-gray-500">Leave blank for an admin-managed employee with no app access.</p>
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
                placeholder="Enter monthly salary in Rupees"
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
                type="date"
                id="joinDate"
                name="joinDate"
                value={formData.joinDate}
                onChange={handleChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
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
          </div>

          <div className="mt-8 flex justify-end space-x-4">
            <Link
              href={tenantPath("/employees")}
              className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
              data-testid="button-cancel"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={createEmployee.isPending}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-lg transition-colors"
              data-testid="button-submit"
            >
              {createEmployee.isPending ? "Adding..." : "Add Employee"}
            </button>
          </div>

          {createEmployee.error && (
            <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-red-700">Failed to add employee. Please try again.</p>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}