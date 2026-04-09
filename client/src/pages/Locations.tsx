import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { apiRequest } from "../lib/queryClient";
import { useAuth } from "../hooks/useAuth";
import { Edit2, Trash2, Plus, MapPin, X } from "lucide-react";
import { useState, useContext, createContext } from "react";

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

interface WorkLocation {
  id: string;
  tenantId: string;
  name: string;
  latitude: number;
  longitude: number;
  isDefault: boolean;
  active: boolean;
}

const PRESET_LOCATIONS = [
  { name: 'Dolphin Building', latitude: '18.903319', longitude: '72.817428' },
  { name: 'Seaface Park',     latitude: '18.974257', longitude: '72.805931' },
];

export default function Locations() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { tenantPath } = useTenant();
  
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    latitude: '',
    longitude: '',
  });
  const [suggestions, setSuggestions] = useState<typeof PRESET_LOCATIONS>([]);

  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

  const { data: locations, isLoading } = useQuery<WorkLocation[]>({
    queryKey: ['/api/work-locations'],
  });

  const createLocation = useMutation({
    mutationFn: (data: { name: string; latitude: number; longitude: number }) =>
      apiRequest('/api/work-locations', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/work-locations'] });
      setIsAdding(false);
      setFormData({ name: '', latitude: '', longitude: '' });
    },
  });

  const updateLocation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<WorkLocation> }) =>
      apiRequest(`/api/work-locations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/work-locations'] });
      setEditingId(null);
      setFormData({ name: '', latitude: '', longitude: '' });
    },
  });

  const deleteLocation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/work-locations/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/work-locations'] });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data = {
      name: formData.name.trim(),
      latitude: parseFloat(formData.latitude),
      longitude: parseFloat(formData.longitude),
    };

    if (!data.name || isNaN(data.latitude) || isNaN(data.longitude)) {
      alert('Please fill in all fields with valid values');
      return;
    }

    if (editingId) {
      updateLocation.mutate({ id: editingId, data });
    } else {
      createLocation.mutate(data);
    }
  };

  const handleEdit = (location: WorkLocation) => {
    setEditingId(location.id);
    setFormData({
      name: location.name,
      latitude: location.latitude.toString(),
      longitude: location.longitude.toString(),
    });
    setIsAdding(true);
  };

  const handleDelete = (id: string, name: string) => {
    if (confirm(`Are you sure you want to delete "${name}"?`)) {
      deleteLocation.mutate(id);
    }
  };

  const handleCancel = () => {
    setIsAdding(false);
    setEditingId(null);
    setFormData({ name: '', latitude: '', longitude: '' });
    setSuggestions([]);
  };

  const handleNameChange = (value: string) => {
    setFormData(f => ({ ...f, name: value }));
    if (value.trim().length >= 2) {
      const matches = PRESET_LOCATIONS.filter(p =>
        p.name.toLowerCase().includes(value.toLowerCase())
      );
      setSuggestions(matches);
    } else {
      setSuggestions([]);
    }
  };

  const applySuggestion = (preset: typeof PRESET_LOCATIONS[0]) => {
    setFormData({ name: preset.name, latitude: preset.latitude, longitude: preset.longitude });
    setSuggestions([]);
  };

  if (!isAdmin) {
    return (
      <div className="text-center py-12">
        <div className="text-gray-500 text-lg">Only admins can manage work locations</div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="animate-pulse">
        <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
        <div className="bg-white shadow rounded-lg p-6">
          <div className="space-y-4">
            <div className="h-4 bg-gray-200 rounded w-1/2"></div>
            <div className="h-4 bg-gray-200 rounded w-2/3"></div>
            <div className="h-4 bg-gray-200 rounded w-1/3"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Work Locations</h1>
          <p className="mt-1 text-gray-600">Manage office locations for attendance verification</p>
        </div>
        {!isAdding && (
          <button
            onClick={() => setIsAdding(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition-colors flex items-center"
          >
            <Plus size={20} className="mr-2" />
            Add Location
          </button>
        )}
      </div>

      {isAdding && (
        <div className="bg-white shadow rounded-lg p-6 mb-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold text-gray-900">
              {editingId ? 'Edit Location' : 'Add New Location'}
            </h2>
            <button
              onClick={handleCancel}
              className="text-gray-400 hover:text-gray-600"
            >
              <X size={20} />
            </button>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="relative">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Location Name
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="e.g., Dolphin Building"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
                {suggestions.length > 0 && (
                  <div className="absolute z-10 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg">
                    {suggestions.map(s => (
                      <button
                        key={s.name}
                        type="button"
                        onClick={() => applySuggestion(s)}
                        className="w-full text-left px-3 py-2 hover:bg-blue-50 flex justify-between items-center"
                      >
                        <span className="font-medium text-gray-800">{s.name}</span>
                        <span className="text-xs text-gray-500">{s.latitude}, {s.longitude}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Latitude
                </label>
                <input
                  type="text"
                  value={formData.latitude}
                  onChange={(e) => setFormData({ ...formData, latitude: e.target.value })}
                  placeholder="e.g., 18.903319"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Longitude
                </label>
                <input
                  type="text"
                  value={formData.longitude}
                  onChange={(e) => setFormData({ ...formData, longitude: e.target.value })}
                  placeholder="e.g., 72.817428"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>
            </div>
            <div className="flex justify-end space-x-3">
              <button
                type="button"
                onClick={handleCancel}
                className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createLocation.isPending || updateLocation.isPending}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {createLocation.isPending || updateLocation.isPending ? 'Saving...' : (editingId ? 'Update' : 'Add Location')}
              </button>
            </div>
          </form>
        </div>
      )}

      {locations && locations.length > 0 ? (
        <div className="bg-white shadow rounded-lg overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Location Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Latitude
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Longitude
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {locations.map((location) => (
                <tr key={location.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <MapPin size={16} className="text-blue-500 mr-2" />
                      <span className="font-medium text-gray-900">{location.name}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-600">
                    {location.latitude}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-600">
                    {location.longitude}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex space-x-2">
                      <button
                        onClick={() => handleEdit(location)}
                        className="text-green-600 hover:text-green-900 p-1 rounded hover:bg-green-50"
                        title="Edit"
                      >
                        <Edit2 size={16} />
                      </button>
                      <button
                        onClick={() => handleDelete(location.id, location.name)}
                        className="text-red-600 hover:text-red-900 p-1 rounded hover:bg-red-50"
                        title="Delete"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white shadow rounded-lg p-12 text-center">
          <MapPin size={48} className="mx-auto text-gray-400 mb-4" />
          <div className="text-gray-500 text-lg mb-2">No locations defined yet</div>
          <p className="text-gray-400 mb-6">Add your first work location to enable GPS-based attendance verification</p>
          <button
            onClick={() => setIsAdding(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
          >
            Add First Location
          </button>
        </div>
      )}
    </div>
  );
}
