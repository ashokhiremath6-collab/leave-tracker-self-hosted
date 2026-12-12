import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../lib/queryClient";
import { Users, Shield, UserCheck, Crown, Link, KeyRound } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { AccessLinkModal } from "../components/AccessLinkModal";
import type { User, Employee } from "@shared/schema";

export default function UserManagement() {
  const queryClient = useQueryClient();
  const { user: currentUser, isSuperAdmin } = useAuth();
  const [accessLinkTarget, setAccessLinkTarget] = useState<{ userId: string; name: string } | null>(null);

  // Check if user is super admin
  if (!isSuperAdmin) {
    return (
      <div className="max-w-7xl mx-auto p-6">
        <div className="bg-white rounded-lg shadow p-6 text-center">
          <Shield className="h-12 w-12 mx-auto mb-4 text-gray-400" />
          <h2 className="text-lg font-semibold mb-2">Access Denied</h2>
          <p className="text-gray-600">Only super administrators can access user management.</p>
        </div>
      </div>
    );
  }

  const { data: users = [], isLoading, error } = useQuery<User[]>({
    queryKey: ['/api/users']
  });

  const { data: employees = [] } = useQuery<Employee[]>({
    queryKey: ['/api/employees']
  });

  const updateRoleMutation = useMutation({
    mutationFn: (data: { userId: string; role: string }) =>
      apiRequest(`/api/users/${data.userId}/role`, {
        method: 'PUT',
        body: JSON.stringify({ role: data.role })
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/users'] });
      // Replace alert with a temporary success message
      const successDiv = document.createElement('div');
      successDiv.className = 'fixed top-4 right-4 bg-green-500 text-white px-4 py-2 rounded shadow-lg z-50';
      successDiv.textContent = 'User role updated successfully';
      document.body.appendChild(successDiv);
      setTimeout(() => successDiv.remove(), 3000);
    },
    onError: (error: any) => {
      const errorDiv = document.createElement('div');
      errorDiv.className = 'fixed top-4 right-4 bg-red-500 text-white px-4 py-2 rounded shadow-lg z-50';
      errorDiv.textContent = `Error: ${error.message || "Failed to update user role"}`;
      document.body.appendChild(errorDiv);
      setTimeout(() => errorDiv.remove(), 5000);
    }
  });

  const linkEmployeeMutation = useMutation({
    mutationFn: (data: { userId: string; employeeId: string | null }) =>
      apiRequest(`/api/users/${data.userId}/employee`, {
        method: 'PUT',
        body: JSON.stringify({ employeeId: data.employeeId })
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/users'] });
      const successDiv = document.createElement('div');
      successDiv.className = 'fixed top-4 right-4 bg-green-500 text-white px-4 py-2 rounded shadow-lg z-50';
      successDiv.textContent = 'User linked to employee successfully';
      document.body.appendChild(successDiv);
      setTimeout(() => successDiv.remove(), 3000);
    },
    onError: (error: any) => {
      const errorDiv = document.createElement('div');
      errorDiv.className = 'fixed top-4 right-4 bg-red-500 text-white px-4 py-2 rounded shadow-lg z-50';
      errorDiv.textContent = `Error: ${error.message || "Failed to link user to employee"}`;
      document.body.appendChild(errorDiv);
      setTimeout(() => errorDiv.remove(), 5000);
    }
  });

  const handleEmployeeLink = (userId: string, employeeId: string) => {
    linkEmployeeMutation.mutate({ userId, employeeId: employeeId || null });
  };

  const handleRoleChange = (userId: string, newRole: string) => {
    if (confirm(`Are you sure you want to change this user's role to ${newRole}?`)) {
      updateRoleMutation.mutate({ userId, role: newRole });
    }
  };

  const getRoleIcon = (role: string) => {
    switch (role) {
      case 'super_admin':
        return <Crown className="h-4 w-4" />;
      case 'admin':
        return <Shield className="h-4 w-4" />;
      default:
        return <UserCheck className="h-4 w-4" />;
    }
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'super_admin':
        return "bg-purple-100 text-purple-800";
      case 'admin':
        return "bg-blue-100 text-blue-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  // Handle API errors properly
  if (error) {
    const errorMessage = (error as any)?.message || 'Failed to load users';
    const isAccessDenied = errorMessage.includes('403') || errorMessage.includes('Forbidden');
    
    return (
      <div className="max-w-7xl mx-auto p-6">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
          <Shield className="h-12 w-12 mx-auto mb-4 text-red-400" />
          <h2 className="text-lg font-semibold mb-2 text-red-800">
            {isAccessDenied ? 'Access Denied' : 'Error Loading Users'}
          </h2>
          <p className="text-red-600 mb-4">
            {isAccessDenied 
              ? 'You do not have permission to access user management.' 
              : errorMessage
            }
          </p>
          <button 
            onClick={() => window.location.reload()} 
            className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto p-6">
        <div className="flex items-center gap-2 mb-6">
          <Users className="h-6 w-6" />
          <h1 className="text-2xl font-bold">User Management</h1>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="bg-white rounded-lg shadow p-6">
              <div className="animate-pulse">
                <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
                <div className="h-3 bg-gray-200 rounded w-1/2 mb-4"></div>
                <div className="h-8 bg-gray-200 rounded w-1/3"></div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-6">
      <div className="flex items-center gap-2 mb-6">
        <Users className="h-6 w-6" />
        <h1 className="text-2xl font-bold" data-testid="text-page-title">User Management</h1>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {users.map((user) => (
          <div key={user.id} className="bg-white rounded-lg shadow p-6" data-testid={`card-user-${user.id}`}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold truncate" data-testid={`text-username-${user.id}`}>
                {user.name}
              </h3>
              <span 
                className={`px-2 py-1 rounded-full text-xs font-medium flex items-center gap-1 ${getRoleColor(user.role)}`}
                data-testid={`badge-role-${user.id}`}
              >
                {getRoleIcon(user.role)}
                {user.role.replace('_', ' ').toUpperCase()}
              </span>
            </div>
            
            <div className="space-y-3">
              <p className="text-sm text-gray-600 truncate" data-testid={`text-email-${user.id}`}>
                {user.email}
              </p>
              
              <div className="space-y-2">
                <label className="text-sm font-medium">Change Role:</label>
                <select
                  value={user.role}
                  onChange={(e) => handleRoleChange(user.id, e.target.value)}
                  disabled={updateRoleMutation.isPending || user.id === currentUser?.id}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                  data-testid={`select-role-${user.id}`}
                >
                  <option value="employee">Employee</option>
                  <option value="admin">Admin</option>
                </select>
                {user.id === currentUser?.id && (
                  <p className="text-xs text-gray-500">
                    You cannot change your own role
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-1">
                  <Link className="h-3 w-3" />
                  Link to Employee:
                </label>
                <select
                  value={user.employeeId || ''}
                  onChange={(e) => handleEmployeeLink(user.id, e.target.value)}
                  disabled={linkEmployeeMutation.isPending}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                  data-testid={`select-employee-${user.id}`}
                >
                  <option value="">Not linked</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.email})
                    </option>
                  ))}
                </select>
                {user.employeeId && (
                  <p className="text-xs text-green-600">
                    Linked to employee profile
                  </p>
                )}
              </div>

              {user.lastLoginAt && (
                <p className="text-xs text-gray-500" data-testid={`text-last-login-${user.id}`}>
                  Last login: {new Date(user.lastLoginAt).toLocaleDateString()}
                </p>
              )}

              {user.active && (
                <button
                  type="button"
                  onClick={() => setAccessLinkTarget({ userId: user.id, name: user.name })}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-teal-800/30 bg-teal-50 px-3 py-2 text-sm font-medium text-teal-900 hover:bg-teal-100"
                  data-testid={`button-access-link-${user.id}`}
                >
                  <KeyRound className="h-4 w-4" />
                  1-Click Access Link
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <AccessLinkModal
        target={accessLinkTarget}
        onClose={() => setAccessLinkTarget(null)}
      />

      {users.length === 0 && (
        <div className="bg-white rounded-lg shadow p-6 text-center">
          <Users className="h-12 w-12 mx-auto mb-4 text-gray-400" />
          <h2 className="text-lg font-semibold mb-2">No Users Found</h2>
          <p className="text-gray-600">No users are registered for this organization yet.</p>
        </div>
      )}
    </div>
  );
}