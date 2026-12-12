import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Building2, Plus, Edit2, Trash2, ExternalLink } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

interface Organization {
  id: string;
  name: string;
  slug: string;
  active: boolean;
  overtimeEnabled: boolean;
  admins: { email: string; name: string }[];
}

interface OrgFormData {
  name: string;
  slug: string;
  adminEmail: string;
  overtimeEnabled?: boolean;
}

export default function OrganizationManagement() {
  const queryClient = useQueryClient();
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingOrg, setEditingOrg] = useState<Organization | null>(null);
  const [createFormData, setCreateFormData] = useState<OrgFormData>({ name: "", slug: "", adminEmail: "" });
  const [editFormData, setEditFormData] = useState<Partial<OrgFormData>>({});

  const { data: organizations = [], isLoading, isError, error } = useQuery<Organization[]>({
    queryKey: ['/api/organizations']
  });

  // Utility function to generate slug from name
  const generateSlug = (name: string) => {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '') // Remove special characters
      .replace(/\s+/g, '-') // Replace spaces with hyphens
      .replace(/-+/g, '-'); // Replace multiple hyphens with single hyphen
  };

  // Create organization mutation
  const createOrgMutation = useMutation({
    mutationFn: (data: OrgFormData) =>
      apiRequest('/api/organizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/organizations"] });
      setCreateFormData({ name: "", slug: "", adminEmail: "" });
      setShowCreateForm(false);
      alert("Organization created successfully!");
    },
    onError: (error: any) => {
      alert(error.message || "Failed to create organization");
    }
  });

  // Update organization mutation
  const updateOrgMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<OrgFormData> }) =>
      apiRequest(`/api/organizations/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/organizations"] });
      setEditingOrg(null);
      setEditFormData({});
      alert("Organization updated successfully!");
    },
    onError: (error: any) => {
      alert(error.message || "Failed to update organization");
    }
  });

  // Delete organization mutation
  const deleteOrgMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/organizations/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/organizations"] });
      alert("Organization deleted successfully!");
    },
    onError: (error: any) => {
      alert(error.message || "Failed to delete organization");
    }
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = createFormData.adminEmail.trim();
    if (!createFormData.name.trim() || !createFormData.slug.trim() || !trimmedEmail) {
      alert("Please fill in all fields");
      return;
    }
    createOrgMutation.mutate({
      ...createFormData,
      name: createFormData.name.trim(),
      slug: createFormData.slug.trim(),
      adminEmail: trimmedEmail,
    });
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrg) return;
    updateOrgMutation.mutate({ id: editingOrg.id, data: editFormData });
  };

  const handleDelete = (org: Organization) => {
    if (window.confirm(`Are you sure you want to delete "${org.name}"? This action cannot be undone and will affect all users and data in this organization.`)) {
      deleteOrgMutation.mutate(org.id);
    }
  };

  const startEdit = (org: Organization) => {
    setEditingOrg(org);
    setEditFormData({
      name: org.name,
      slug: org.slug,
      overtimeEnabled: org.overtimeEnabled,
    });
  };

  const cancelEdit = () => {
    setEditingOrg(null);
    setEditFormData({});
  };

  if (isError) {
    return (
      <div className="container mx-auto py-8">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
          <p className="text-red-600 font-medium">Failed to load organizations</p>
          <p className="text-red-500 text-sm mt-2">{(error as Error)?.message || 'Unknown error'}</p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center py-8">
            <div className="text-lg text-gray-600">Loading organizations...</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <Building2 className="h-8 w-8 text-purple-600 mr-3" />
              <div>
                <h1 className="text-3xl font-bold text-gray-900">Organization Management</h1>
                <p className="text-gray-600 mt-1">Manage all organizations on the platform</p>
              </div>
            </div>
            <button
              onClick={() => setShowCreateForm(!showCreateForm)}
              className="flex items-center px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
              data-testid="button-create-organization"
            >
              <Plus className="h-4 w-4 mr-2" />
              Create Organization
            </button>
          </div>
        </div>

        {/* Create Organization Form */}
        {showCreateForm && (
          <div className="mb-8 bg-white p-6 rounded-lg shadow border-l-4 border-purple-500">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Create New Organization</h2>
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Organization Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={createFormData.name}
                    onChange={(e) => {
                      const name = e.target.value;
                      setCreateFormData({
                        ...createFormData,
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
                    Organization Slug <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={createFormData.slug}
                    onChange={(e) => setCreateFormData({...createFormData, slug: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    placeholder="e.g., acme-corp"
                    pattern="^[a-z0-9-]+$"
                    data-testid="input-org-slug"
                    required
                  />
                </div>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Admin Email <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={createFormData.adminEmail}
                  onChange={(e) => setCreateFormData({...createFormData, adminEmail: e.target.value})}
                  onBlur={(e) => setCreateFormData(prev => ({ ...prev, adminEmail: e.target.value.trim() }))}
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
                  onClick={() => setShowCreateForm(false)}
                  className="px-4 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400"
                  data-testid="button-cancel-create"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Organizations List */}
        <div className="bg-white rounded-lg shadow">
          <div className="p-6 border-b border-gray-200">
            <h2 className="text-xl font-semibold text-gray-900">
              Organizations ({organizations.length})
            </h2>
          </div>
          
          <div className="p-6">
            {organizations.length === 0 ? (
              <div className="text-center py-8">
                <Building2 className="h-12 w-12 mx-auto text-gray-400 mb-4" />
                <p className="text-gray-600">No organizations found</p>
                <p className="text-sm text-gray-500 mt-1">Create your first organization to get started</p>
              </div>
            ) : (
              <div className="space-y-4">
                {organizations.map((org) => (
                  <div key={org.id} className="border border-gray-200 rounded-lg p-4">
                    {editingOrg?.id === org.id ? (
                      // Edit Form
                      <form onSubmit={handleEditSubmit} className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Organization Name
                            </label>
                            <input
                              type="text"
                              value={editFormData.name || ""}
                              onChange={(e) => {
                                const name = e.target.value;
                                setEditFormData({
                                  ...editFormData,
                                  name,
                                  slug: generateSlug(name)
                                });
                              }}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                              required
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Organization Slug
                            </label>
                            <input
                              type="text"
                              value={editFormData.slug || ""}
                              onChange={(e) => setEditFormData({...editFormData, slug: e.target.value})}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                              pattern="^[a-z0-9-]+$"
                              required
                            />
                          </div>
                        </div>
                        <div className="flex items-center">
                          <input
                            type="checkbox"
                            id="overtime-enabled"
                            checked={editFormData.overtimeEnabled ?? true}
                            onChange={(e) => setEditFormData({...editFormData, overtimeEnabled: e.target.checked})}
                            className="h-4 w-4 text-purple-600 focus:ring-purple-500 border-gray-300 rounded"
                            data-testid="checkbox-overtime-enabled"
                          />
                          <label htmlFor="overtime-enabled" className="ml-2 text-sm text-gray-700">
                            Enable overtime tracking for this organization
                          </label>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="submit"
                            disabled={updateOrgMutation.isPending}
                            className="px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
                          >
                            {updateOrgMutation.isPending ? "Saving..." : "Save"}
                          </button>
                          <button
                            type="button"
                            onClick={cancelEdit}
                            className="px-3 py-1 bg-gray-300 text-gray-700 rounded hover:bg-gray-400"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      // Display Mode
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center flex-wrap gap-2">
                            <Building2 className="h-5 w-5 text-gray-400 mr-2" />
                            <span className="font-medium text-gray-900">{org.name}</span>
                            <span className="px-2 py-1 text-xs bg-gray-100 text-gray-600 rounded">
                              @{org.slug}
                            </span>
                            {org.active && (
                              <span className="px-2 py-1 text-xs bg-green-100 text-green-800 rounded">
                                Active
                              </span>
                            )}
                            {org.overtimeEnabled ? (
                              <span className="px-2 py-1 text-xs bg-blue-100 text-blue-800 rounded">
                                Overtime Enabled
                              </span>
                            ) : (
                              <span className="px-2 py-1 text-xs bg-gray-100 text-gray-600 rounded">
                                Overtime Disabled
                              </span>
                            )}
                          </div>
                          {/* Admin info */}
                          <div className="mt-2 text-sm text-gray-600">
                            <span className="font-medium">Admin: </span>
                            {org.admins && org.admins.length > 0 ? (
                              <span className="text-purple-600">
                                {org.admins.map(a => a.email).join(', ')}
                              </span>
                            ) : (
                              <span className="text-orange-500 italic">No admin assigned</span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <a
                            href={`/t/${org.slug}/dashboard`}
                            className="flex items-center px-3 py-1 bg-blue-100 text-blue-700 text-sm rounded hover:bg-blue-200 transition-colors"
                            data-testid={`link-org-${org.slug}`}
                          >
                            <ExternalLink className="h-3 w-3 mr-1" />
                            Visit
                          </a>
                          <button
                            onClick={() => startEdit(org)}
                            className="flex items-center px-3 py-1 bg-yellow-100 text-yellow-700 text-sm rounded hover:bg-yellow-200 transition-colors"
                            data-testid={`button-edit-${org.slug}`}
                          >
                            <Edit2 className="h-3 w-3 mr-1" />
                            Edit
                          </button>
                          <button
                            onClick={() => handleDelete(org)}
                            disabled={deleteOrgMutation.isPending}
                            className="flex items-center px-3 py-1 bg-red-100 text-red-700 text-sm rounded hover:bg-red-200 transition-colors disabled:opacity-50"
                            data-testid={`button-delete-${org.slug}`}
                          >
                            <Trash2 className="h-3 w-3 mr-1" />
                            Delete
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}