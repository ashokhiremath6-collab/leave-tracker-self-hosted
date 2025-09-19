import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Users, Calendar, AlertTriangle, IndianRupee, Building2, Plus } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../hooks/useAuth";
import { apiRequest } from "../lib/queryClient";

interface DashboardStats {
  totalEmployees: number;
  onLeaveToday: number;
  excessLeaveCount: number;
  totalDeductions: number;
}

export default function Dashboard() {
  const { isSuperAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [showOrgForm, setShowOrgForm] = useState(false);
  const [orgFormData, setOrgFormData] = useState({ name: "", slug: "", adminEmail: "" });

  const { data: stats, isLoading } = useQuery<DashboardStats>({
    queryKey: ["/api/dashboard/stats"]
  });

  const { data: employees = [] } = useQuery<any[]>({
    queryKey: ["/api/employees"]
  });

  const { data: leaveRequests = [] } = useQuery<any[]>({
    queryKey: ["/api/leave-requests"]
  });

  // Super admin functionality - fetch organizations
  const { data: organizations = [] } = useQuery<any[]>({
    queryKey: ["/api/organizations"],
    enabled: isSuperAdmin
  });

  // Create organization mutation
  const createOrgMutation = useMutation({
    mutationFn: async (orgData: { name: string; slug: string }) => {
      return await apiRequest("/api/organizations", {
        method: "POST",
        body: JSON.stringify(orgData),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/organizations"] });
      setOrgFormData({ name: "", slug: "", adminEmail: "" });
      setShowOrgForm(false);
      alert("Organization created successfully!");
    },
    onError: (error: any) => {
      alert(error.message || "Failed to create organization");
    }
  });

  // Create employee lookup map for displaying names
  const employeeMap = (employees as any[]).reduce((acc: any, emp: any) => {
    acc[emp.id] = emp.name;
    return acc;
  }, {});

  // Auto-generate slug from organization name
  const generateSlug = (name: string) => {
    return name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  };

  const handleOrgSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgFormData.name.trim() || !orgFormData.slug.trim()) {
      alert("Please fill in all fields");
      return;
    }
    createOrgMutation.mutate(orgFormData);
  };

  if (isLoading) {
    return (
      <div className="animate-pulse">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="bg-white p-6 rounded-lg shadow">
              <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
              <div className="h-8 bg-gray-200 rounded w-1/2"></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900" data-testid="text-page-title">Dashboard</h1>
        <p className="mt-1 text-gray-600">Overview of your leave management system</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div className="bg-white p-6 rounded-lg shadow" data-testid="card-stat-employees">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-gray-500">Total Employees</div>
              <div className="text-3xl font-bold text-gray-900">{stats?.totalEmployees || 0}</div>
            </div>
            <div className="p-3 bg-blue-100 rounded-full">
              <Users className="h-6 w-6 text-blue-600" />
            </div>
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow" data-testid="card-stat-on-leave">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-gray-500">On Leave Today</div>
              <div className="text-3xl font-bold text-blue-600">{stats?.onLeaveToday || 0}</div>
            </div>
            <div className="p-3 bg-yellow-100 rounded-full">
              <Calendar className="h-6 w-6 text-yellow-600" />
            </div>
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow" data-testid="card-stat-excess-leave">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-gray-500">Excess Leave Cases</div>
              <div className="text-3xl font-bold text-red-600">{stats?.excessLeaveCount || 0}</div>
            </div>
            <div className="p-3 bg-red-100 rounded-full">
              <AlertTriangle className="h-6 w-6 text-red-600" />
            </div>
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow" data-testid="card-stat-deductions">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-gray-500">Total Deductions</div>
              <div className="text-3xl font-bold text-gray-900 flex items-center">
                <IndianRupee className="h-6 w-6 mr-1" />{stats?.totalDeductions || 0}
              </div>
            </div>
            <div className="p-3 bg-gray-100 rounded-full">
              <IndianRupee className="h-6 w-6 text-gray-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Super Admin Organization Management */}
      {isSuperAdmin && (
        <div className="mb-8">
          <div className="bg-white p-6 rounded-lg shadow border-l-4 border-purple-500">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center">
                <Building2 className="h-6 w-6 text-purple-600 mr-2" />
                <h2 className="text-lg font-semibold text-gray-900">Organization Management</h2>
              </div>
              <button
                onClick={() => setShowOrgForm(!showOrgForm)}
                className="flex items-center px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
                data-testid="button-create-organization"
              >
                <Plus className="h-4 w-4 mr-2" />
                Create Organization
              </button>
            </div>

            {/* Organization Creation Form */}
            {showOrgForm && (
              <div className="mb-6 p-4 bg-purple-50 rounded-lg border">
                <h3 className="font-medium text-gray-900 mb-3">Create New Organization</h3>
                <form onSubmit={handleOrgSubmit} className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Organization Name
                      </label>
                      <input
                        type="text"
                        value={orgFormData.name}
                        onChange={(e) => {
                          const name = e.target.value;
                          setOrgFormData({
                            ...orgFormData,
                            name,
                            slug: generateSlug(name)
                          });
                        }}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                        placeholder="e.g., Acme Corporation"
                        data-testid="input-org-name"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Organization Slug
                      </label>
                      <input
                        type="text"
                        value={orgFormData.slug}
                        onChange={(e) => setOrgFormData({...orgFormData, slug: e.target.value})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                        placeholder="e.g., acme-corp"
                        pattern="^[a-z0-9-]+$"
                        data-testid="input-org-slug"
                        required
                      />
                    </div>
                  </div>
                  
                  {/* Admin Email Field */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Admin Email <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="email"
                      value={orgFormData.adminEmail}
                      onChange={(e) => setOrgFormData({...orgFormData, adminEmail: e.target.value})}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                      placeholder="admin@company.com"
                      data-testid="input-admin-email"
                      required
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      This person will become the admin for this organization and can manage employees and leave records.
                    </p>
                  </div>
                  
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={createOrgMutation.isPending}
                      className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed"
                      data-testid="button-submit-org"
                    >
                      {createOrgMutation.isPending ? "Creating..." : "Create Organization"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowOrgForm(false)}
                      className="px-4 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400"
                      data-testid="button-cancel-org"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Organizations List */}
            <div>
              <h3 className="font-medium text-gray-900 mb-3">Existing Organizations</h3>
              <div className="space-y-2">
                {organizations.map((org: any) => (
                  <div key={org.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div>
                      <span className="font-medium text-gray-900">{org.name}</span>
                      <span className="ml-2 text-sm text-gray-500">@{org.slug}</span>
                    </div>
                    <a
                      href={`/t/${org.slug}/`}
                      className="px-3 py-1 bg-blue-100 text-blue-700 text-sm rounded-lg hover:bg-blue-200 transition-colors"
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid={`link-org-${org.slug}`}
                    >
                      Visit
                    </a>
                  </div>
                ))}
                {organizations.length === 0 && (
                  <p className="text-gray-500 text-center py-4">No organizations yet. Create one above!</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h2>
          <div className="space-y-3">
            <a
              href="/employees/new"
              className="block w-full text-left px-4 py-3 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
              data-testid="button-add-employee"
            >
              <span className="font-medium text-blue-700">Add Employee</span>
              <p className="text-sm text-blue-600">Register a new employee in the system</p>
            </a>
            
            <a
              href="/leave-status"
              className="block w-full text-left px-4 py-3 bg-green-50 hover:bg-green-100 rounded-lg transition-colors"
              data-testid="button-add-leave-request"
            >
              <span className="font-medium text-green-700">Manage Leave Records</span>
              <p className="text-sm text-green-600">Add and manage employee leave records</p>
            </a>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Recent Activity</h2>
          <div className="space-y-3">
            {leaveRequests.slice(0, 3).map((request: any) => (
              <div key={request.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <div>
                  <p className="font-medium text-gray-900">{employeeMap[request.employeeId] || 'Unknown Employee'}</p>
                  <p className="text-sm text-gray-600">{request.leaveType} leave - {request.daysCount} days</p>
                </div>
                <span className="px-2 py-1 text-xs font-medium bg-green-100 text-green-700 rounded-full">
                  active
                </span>
              </div>
            )) || (
              <p className="text-gray-500 text-center py-4">No recent activity</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}