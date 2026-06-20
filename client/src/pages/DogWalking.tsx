import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "../lib/queryClient";
import { useAuth } from "../hooks/useAuth";
import { Trash2, Dog, Calendar, Plus, Clock, Check, Camera, Image, Loader2, History, Edit2, X } from "lucide-react";
import { useUpload } from "../hooks/use-upload";
import heic2any from "heic2any";

interface DogWalk {
  id: string;
  tenantId: string;
  date: string;
  dogwalker: string;
  walkTime: string | null;
  notes: string | null;
  status: string;
  createdByUserId: string | null;
  photoUrl: string | null;
  photoUploadedAt: string | null;
  photoTakenAt: string | null;
  photoLatitude: number | null;
  photoLongitude: number | null;
  createdAt: string;
}

interface DogWalkMonthlySummary {
  month: string;
  deepakThakurCount: number;
  karuYadavCount: number;
  totalWalks: number;
}

const DOGWALKERS = ["Deepak Thakur", "Karu Yadav"] as const;

function formatDate(dateStr: string): string {
  const parts = dateStr.split('/');
  if (parts.length !== 3) return dateStr;
  const [day, month, year] = parts;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${day}-${months[parseInt(month) - 1]}-${year}`;
}

function formatMonthYear(monthYear: string): string {
  const parts = monthYear.split('/');
  if (parts.length !== 2) return monthYear;
  const [month, year] = parts;
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${months[parseInt(month) - 1]} ${year}`;
}

function getTodayFormatted(): string {
  const today = new Date();
  const day = String(today.getDate()).padStart(2, '0');
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const year = today.getFullYear();
  return `${day}/${month}/${year}`;
}

function getCurrentTime(): string {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

function getCurrentMonthYear(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  return `${month}/${year}`;
}

function isCurrentMonth(dateStr: string): boolean {
  const parts = dateStr.split('/');
  if (parts.length !== 3) return false;
  const [, month, year] = parts;
  const currentMonth = getCurrentMonthYear();
  return `${month}/${year}` === currentMonth;
}

export default function DogWalking() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  
  const [selectedDogwalker, setSelectedDogwalker] = useState<string>("");
  const [walkDate, setWalkDate] = useState(getTodayFormatted());
  const [walkTime, setWalkTime] = useState(getCurrentTime());
  const [notes, setNotes] = useState("");
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [editingWalk, setEditingWalk] = useState<DogWalk | null>(null);
  const [editForm, setEditForm] = useState({ date: '', dogwalker: '', walkTime: '', notes: '' });
  const [activeTab, setActiveTab] = useState<'current' | 'history'>('current');
  const [historyMonth, setHistoryMonth] = useState<string>(getCurrentMonthYear());
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoTakenAt, setPhotoTakenAt] = useState<string | null>(null);
  const [photoLatitude, setPhotoLatitude] = useState<number | null>(null);
  const [photoLongitude, setPhotoLongitude] = useState<number | null>(null);
  const [isCapturingLocation, setIsCapturingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [viewingPhoto, setViewingPhoto] = useState<{ url: string; takenAt: string | null; latitude: number | null; longitude: number | null } | null>(null);
  const [convertedPhotoUrl, setConvertedPhotoUrl] = useState<string | null>(null);
  const [isConvertingPhoto, setIsConvertingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const { uploadFile, isUploading } = useUpload({
    onSuccess: (response) => {
      setPhotoUrl(response.objectPath);
    },
  });
  
  useEffect(() => {
    // First try to match by employee name (more reliable for dogwalkers)
    const nameToMatch = (user as any)?.employeeName || user?.name;
    if (nameToMatch) {
      const userName = nameToMatch.toLowerCase().trim();
      const matchingDogwalker = DOGWALKERS.find((walker) => {
        const walkerLower = walker.toLowerCase();
        const walkerFirstName = walkerLower.split(' ')[0];
        return userName.includes(walkerFirstName) || 
               walkerFirstName.includes(userName) ||
               walkerLower.includes(userName) ||
               userName.includes(walkerLower) ||
               walkerLower === userName;
      });
      if (matchingDogwalker) {
        setSelectedDogwalker(matchingDogwalker);
      }
    }
  }, [user]);
  
  const { data: walks = [], isLoading: walksLoading } = useQuery<DogWalk[]>({
    queryKey: ['/api/dog-walks'],
  });
  
  const { data: pendingWalks = [], isLoading: pendingLoading } = useQuery<DogWalk[]>({
    queryKey: ['/api/dog-walks/pending'],
  });
  
  const { data: monthlySummaries = [], isLoading: summariesLoading } = useQuery<DogWalkMonthlySummary[]>({
    queryKey: ['/api/dog-walks/monthly-summaries'],
  });
  
  const createWalkMutation = useMutation({
    mutationFn: async (data: { date: string; dogwalker: string; walkTime?: string; notes?: string; photoUrl?: string; photoTakenAt?: string; photoLatitude?: number; photoLongitude?: number }) => {
      return apiRequest('/api/dog-walks', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/dog-walks'] });
      queryClient.invalidateQueries({ queryKey: ['/api/dog-walks/pending'] });
      queryClient.invalidateQueries({ queryKey: ['/api/dog-walks/monthly-summaries'] });
      setSelectedDogwalker("");
      setWalkDate(getTodayFormatted());
      setWalkTime(getCurrentTime());
      setNotes("");
      setPhotoUrl(null);
      setPhotoPreview(null);
      setPhotoTakenAt(null);
      setPhotoLatitude(null);
      setPhotoLongitude(null);
      setLocationError(null);
    },
  });
  
  const approveWalkMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest(`/api/dog-walks/${id}/approve`, { method: 'POST' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/dog-walks'] });
      queryClient.invalidateQueries({ queryKey: ['/api/dog-walks/pending'] });
      queryClient.invalidateQueries({ queryKey: ['/api/dog-walks/monthly-summaries'] });
    },
  });
  
  const deleteWalkMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest(`/api/dog-walks/${id}`, { method: 'DELETE' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/dog-walks'] });
      queryClient.invalidateQueries({ queryKey: ['/api/dog-walks/pending'] });
      queryClient.invalidateQueries({ queryKey: ['/api/dog-walks/monthly-summaries'] });
      setDeleteConfirmId(null);
    },
  });

  const updateWalkMutation = useMutation({
    mutationFn: async (data: { id: string; date: string; dogwalker: string; walkTime: string; notes: string }) => {
      return apiRequest(`/api/dog-walks/${data.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ date: data.date, dogwalker: data.dogwalker, walkTime: data.walkTime || null, notes: data.notes || null }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/dog-walks'] });
      queryClient.invalidateQueries({ queryKey: ['/api/dog-walks/pending'] });
      queryClient.invalidateQueries({ queryKey: ['/api/dog-walks/monthly-summaries'] });
      setEditingWalk(null);
    },
  });

  const handleEditClick = (walk: DogWalk) => {
    setEditingWalk(walk);
    setEditForm({ date: walk.date, dogwalker: walk.dogwalker, walkTime: walk.walkTime || '', notes: walk.notes || '' });
  };

  const handleEditSave = () => {
    if (!editingWalk) return;
    updateWalkMutation.mutate({ id: editingWalk.id, ...editForm });
  };
  
  const handleDeleteClick = (id: string) => {
    setDeleteConfirmId(id);
  };
  
  const handleConfirmDelete = () => {
    if (deleteConfirmId) {
      deleteWalkMutation.mutate(deleteConfirmId);
    }
  };
  
  const handleCancelDelete = () => {
    setDeleteConfirmId(null);
  };

  const handleViewPhoto = async (url: string, takenAt: string | null, latitude: number | null, longitude: number | null) => {
    setViewingPhoto({ url, takenAt, latitude, longitude });
    setConvertedPhotoUrl(null);
    setIsConvertingPhoto(true);
    
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      
      if (blob.type === 'image/heic' || blob.type === 'image/heif' || url.toLowerCase().includes('.heic')) {
        const convertedBlob = await heic2any({
          blob,
          toType: 'image/jpeg',
          quality: 0.85
        });
        const resultBlob = Array.isArray(convertedBlob) ? convertedBlob[0] : convertedBlob;
        const objectUrl = URL.createObjectURL(resultBlob);
        setConvertedPhotoUrl(objectUrl);
      } else {
        const objectUrl = URL.createObjectURL(blob);
        setConvertedPhotoUrl(objectUrl);
      }
    } catch (error) {
      console.error('Error loading/converting image:', error);
      setConvertedPhotoUrl(url);
    } finally {
      setIsConvertingPhoto(false);
    }
  };

  const handleClosePhoto = () => {
    if (convertedPhotoUrl && convertedPhotoUrl.startsWith('blob:')) {
      URL.revokeObjectURL(convertedPhotoUrl);
    }
    setViewingPhoto(null);
    setConvertedPhotoUrl(null);
  };
  
  const convertToJpeg = (file: File): Promise<File> => {
    return new Promise((resolve, reject) => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSize = 1920;
        let width = img.width;
        let height = img.height;
        
        if (width > maxSize || height > maxSize) {
          if (width > height) {
            height = (height / width) * maxSize;
            width = maxSize;
          } else {
            width = (width / height) * maxSize;
            height = maxSize;
          }
        }
        
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Failed to get canvas context'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        
        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error('Failed to convert image'));
            return;
          }
          const jpegFile = new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), {
            type: 'image/jpeg',
            lastModified: file.lastModified,
          });
          resolve(jpegFile);
        }, 'image/jpeg', 0.85);
      };
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = URL.createObjectURL(file);
    });
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    if (file.lastModified) {
      setPhotoTakenAt(new Date(file.lastModified).toISOString());
    } else {
      setPhotoTakenAt(new Date().toISOString());
    }
    
    // Capture location when photo is selected
    setIsCapturingLocation(true);
    setLocationError(null);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setPhotoLatitude(position.coords.latitude);
          setPhotoLongitude(position.coords.longitude);
          setIsCapturingLocation(false);
        },
        (error) => {
          console.log('Could not get location:', error.message);
          setLocationError('Location not available');
          setIsCapturingLocation(false);
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    } else {
      setLocationError('Location not supported');
      setIsCapturingLocation(false);
    }
    
    try {
      const jpegFile = await convertToJpeg(file);
      
      const reader = new FileReader();
      reader.onload = (loadEvent) => {
        setPhotoPreview(loadEvent.target?.result as string);
      };
      reader.readAsDataURL(jpegFile);
      
      await uploadFile(jpegFile);
    } catch (error) {
      console.error('Error converting image:', error);
      const reader = new FileReader();
      reader.onload = (loadEvent) => {
        setPhotoPreview(loadEvent.target?.result as string);
      };
      reader.readAsDataURL(file);
      await uploadFile(file);
    }
  };
  
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDogwalker) {
      alert("Please select a person");
      return;
    }
    createWalkMutation.mutate({
      date: walkDate,
      dogwalker: selectedDogwalker,
      walkTime: walkTime || undefined,
      notes: notes || undefined,
      photoUrl: photoUrl || undefined,
      photoTakenAt: photoTakenAt || undefined,
      photoLatitude: photoLatitude || undefined,
      photoLongitude: photoLongitude || undefined,
    });
  };
  
  if (walksLoading || summariesLoading || pendingLoading) {
    return <div className="text-center py-8">Loading...</div>;
  }
  
  return (
    <div className="space-y-6 px-4">
      <div className="flex items-center gap-3">
        <Dog className="h-8 w-8 text-amber-600" />
        <h1 className="text-2xl font-bold text-gray-900">Other Activity</h1>
      </div>
      
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Plus className="h-5 w-5" />
          Record Activity
          {!isAdmin && <span className="text-sm font-normal text-gray-500">(requires admin approval)</span>}
        </h2>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end">
          <div className="space-y-2">
            <label htmlFor="dogwalker" className="block text-sm font-medium text-gray-700">
              Person
            </label>
            <select
              id="dogwalker"
              value={selectedDogwalker}
              onChange={(e) => setSelectedDogwalker(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
            >
              <option value="">Select person</option>
              {DOGWALKERS.map((walker) => (
                <option key={walker} value={walker}>{walker}</option>
              ))}
            </select>
          </div>
          
          <div className="space-y-2">
            <label htmlFor="date" className="block text-sm font-medium text-gray-700">
              Date (DD/MM/YYYY)
            </label>
            <input
              id="date"
              type="text"
              value={walkDate}
              onChange={(e) => setWalkDate(e.target.value)}
              placeholder="DD/MM/YYYY"
              className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
          
          <div className="space-y-2">
            <label htmlFor="time" className="block text-sm font-medium text-gray-700">
              Time
            </label>
            <input
              id="time"
              type="time"
              value={walkTime}
              onChange={(e) => setWalkTime(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
          
          <div className="space-y-2">
            <label htmlFor="notes" className="block text-sm font-medium text-gray-700">
              Notes (optional)
            </label>
            <input
              id="notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any notes..."
              className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
          
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Photo
            </label>
            <div className="flex items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                capture="environment"
                onChange={handlePhotoChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-md shadow-sm hover:bg-gray-50 disabled:opacity-50"
              >
                <Camera className="h-4 w-4" />
                {isUploading ? "Uploading..." : photoUrl ? "Change Photo" : "Take/Upload Photo"}
              </button>
              {photoPreview && (
                <div className="relative">
                  <img 
                    src={photoPreview} 
                    alt="Preview" 
                    className="h-12 w-12 object-cover rounded border"
                  />
                  {photoUrl && (
                    <span className="absolute -top-1 -right-1 bg-green-500 text-white text-xs rounded-full px-1">✓</span>
                  )}
                </div>
              )}
              {isCapturingLocation && (
                <span className="text-xs text-gray-500 animate-pulse">📍 Getting location...</span>
              )}
              {!isCapturingLocation && photoLatitude && photoLongitude && (
                <span className="text-xs text-green-600">📍 Location captured</span>
              )}
              {!isCapturingLocation && locationError && (
                <span className="text-xs text-orange-500">📍 {locationError}</span>
              )}
            </div>
          </div>
          
          <button
            type="submit"
            disabled={createWalkMutation.isPending || isUploading || isCapturingLocation}
            className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50"
          >
            {createWalkMutation.isPending ? "Recording..." : isCapturingLocation ? "Getting Location..." : "Record Activity"}
          </button>
        </form>
      </div>
      
      {/* Tabs */}
      <div className="flex gap-2 border-b border-gray-200">
        <button
          onClick={() => setActiveTab('current')}
          className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors ${
            activeTab === 'current'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <Dog className="h-4 w-4 inline mr-2" />
          Current Month
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors ${
            activeTab === 'history'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <History className="h-4 w-4 inline mr-2" />
          History
        </button>
      </div>
      
      {activeTab === 'current' && pendingWalks.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2 text-amber-800">
            <Clock className="h-5 w-5" />
            Under Approval ({pendingWalks.length})
          </h2>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-amber-200">
              <thead className="bg-amber-100">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-amber-700 uppercase tracking-wider">Date</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-amber-700 uppercase tracking-wider">Person</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-amber-700 uppercase tracking-wider">Time</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-amber-700 uppercase tracking-wider">Photo</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-amber-700 uppercase tracking-wider">Notes</th>
                  {isAdmin && <th className="px-6 py-3 text-right text-xs font-medium text-amber-700 uppercase tracking-wider">Actions</th>}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-amber-100">
                {pendingWalks.map((walk) => (
                  <tr key={walk.id}>
                    <td className="px-6 py-4 whitespace-nowrap text-gray-900">{formatDate(walk.date)}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-gray-700">{walk.dogwalker}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-gray-700">{walk.walkTime || '-'}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {walk.photoUrl ? (
                        <button 
                          onClick={() => handleViewPhoto(walk.photoUrl!, walk.photoTakenAt || walk.photoUploadedAt, walk.photoLatitude, walk.photoLongitude)}
                          className="flex items-center gap-1 text-indigo-600 hover:text-indigo-800 cursor-pointer"
                        >
                          <Image className="h-4 w-4" />
                          <span className="text-xs">
                            {(walk.photoTakenAt || walk.photoUploadedAt) && new Date(walk.photoTakenAt || walk.photoUploadedAt!).toLocaleString('en-IN', { 
                              day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' 
                            })}
                          </span>
                        </button>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-gray-700">{walk.notes || '-'}</td>
                    {isAdmin && (
                      <td className="px-6 py-4 whitespace-nowrap text-right space-x-2">
                        <button
                          onClick={() => approveWalkMutation.mutate(walk.id)}
                          disabled={approveWalkMutation.isPending}
                          className="text-green-600 hover:text-green-800 p-2 flex items-center gap-1"
                          title="Approve"
                        >
                          <Check className="h-4 w-4" />
                          <span className="text-green-600 font-medium">Approve</span>
                        </button>
                        <button
                          onClick={() => handleEditClick(walk)}
                          className="text-blue-500 hover:text-blue-700 p-2"
                          title="Edit"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteClick(walk.id)}
                          disabled={deleteWalkMutation.isPending}
                          className="text-red-500 hover:text-red-700 p-2"
                          title="Delete"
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
        </div>
      )}
      
      {/* Current Month Tab Content */}
      {activeTab === 'current' && (
        <>
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              This Month's Summary
            </h2>
            {(() => {
              const currentMonthSummary = monthlySummaries.find(s => s.month === getCurrentMonthYear());
              if (!currentMonthSummary) {
                return <p className="text-gray-500 text-center py-4">No approved activities this month yet.</p>;
              }
              return (
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div className="bg-blue-50 rounded-lg p-4">
                    <div className="text-2xl font-bold text-blue-600">{currentMonthSummary.deepakThakurCount}</div>
                    <div className="text-sm text-blue-600">Deepak Thakur</div>
                  </div>
                  <div className="bg-green-50 rounded-lg p-4">
                    <div className="text-2xl font-bold text-green-600">{currentMonthSummary.karuYadavCount}</div>
                    <div className="text-sm text-green-600">Karu Yadav</div>
                  </div>
                  <div className="bg-purple-50 rounded-lg p-4">
                    <div className="text-2xl font-bold text-purple-600">{currentMonthSummary.totalWalks}</div>
                    <div className="text-sm text-purple-600">Total Walks</div>
                  </div>
                </div>
              );
            })()}
          </div>
          
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold mb-4">This Month's Activities</h2>
            {(() => {
              const currentMonthWalks = walks.filter(w => isCurrentMonth(w.date));
              if (currentMonthWalks.length === 0) {
                return <p className="text-gray-500 text-center py-4">No approved activities this month yet.</p>;
              }
              return (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Person</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Time</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Photo</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Notes</th>
                        {isAdmin && <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {currentMonthWalks.map((walk) => (
                        <tr key={walk.id}>
                          <td className="px-6 py-4 whitespace-nowrap text-gray-900">{formatDate(walk.date)}</td>
                          <td className="px-6 py-4 whitespace-nowrap text-gray-700">{walk.dogwalker}</td>
                          <td className="px-6 py-4 whitespace-nowrap text-gray-700">{walk.walkTime || '-'}</td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            {walk.photoUrl ? (
                              <button 
                                onClick={() => handleViewPhoto(walk.photoUrl!, walk.photoTakenAt || walk.photoUploadedAt, walk.photoLatitude, walk.photoLongitude)}
                                className="flex items-center gap-1 text-indigo-600 hover:text-indigo-800 cursor-pointer"
                              >
                                <Image className="h-4 w-4" />
                                <span className="text-xs">
                                  {(walk.photoTakenAt || walk.photoUploadedAt) && new Date(walk.photoTakenAt || walk.photoUploadedAt!).toLocaleString('en-IN', { 
                                    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' 
                                  })}
                                </span>
                              </button>
                            ) : (
                              <span className="text-gray-400">-</span>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-gray-700">{walk.notes || '-'}</td>
                          {isAdmin && (
                            <td className="px-6 py-4 whitespace-nowrap text-right">
                              <button
                                onClick={() => handleEditClick(walk)}
                                className="text-blue-500 hover:text-blue-700 p-2 mr-1"
                                title="Edit"
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteClick(walk.id)}
                                disabled={deleteWalkMutation.isPending}
                                className="text-red-500 hover:text-red-700 p-2"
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
              );
            })()}
          </div>
        </>
      )}
      
      {/* History Tab Content */}
      {activeTab === 'history' && (
        <>
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              Monthly Summary (All Months)
            </h2>
            {monthlySummaries.length === 0 ? (
              <p className="text-gray-500 text-center py-4">No activity history yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Month</th>
                      <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Deepak Thakur</th>
                      <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Karu Yadav</th>
                      <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Total Walks</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {monthlySummaries.map((summary) => (
                      <tr key={summary.month} className={summary.month === getCurrentMonthYear() ? 'bg-indigo-50' : ''}>
                        <td className="px-6 py-4 whitespace-nowrap font-medium text-gray-900">
                          {formatMonthYear(summary.month)}
                          {summary.month === getCurrentMonthYear() && <span className="ml-2 text-xs text-indigo-600">(Current)</span>}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-center text-gray-700">{summary.deepakThakurCount}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-center text-gray-700">{summary.karuYadavCount}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-center font-semibold text-gray-900">{summary.totalWalks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <History className="h-5 w-5" />
                Day-wise Details
              </h2>
              <select
                value={historyMonth}
                onChange={(e) => setHistoryMonth(e.target.value)}
                className="px-3 py-2 border rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              >
                {(() => {
                  const uniqueMonths = Array.from(new Set(walks.map(w => {
                    const parts = w.date.split('/');
                    return `${parts[1]}/${parts[2]}`;
                  }))).sort((a, b) => {
                    const [monthA, yearA] = a.split('/').map(Number);
                    const [monthB, yearB] = b.split('/').map(Number);
                    if (yearB !== yearA) return yearB - yearA;
                    return monthB - monthA;
                  });
                  return uniqueMonths.map(month => (
                    <option key={month} value={month}>{formatMonthYear(month)}</option>
                  ));
                })()}
              </select>
            </div>
            {walks.length === 0 ? (
              <p className="text-gray-500 text-center py-4">No activity records yet.</p>
            ) : (
              <div className="space-y-4">
                {(() => {
                  const filteredWalks = walks.filter(walk => {
                    const parts = walk.date.split('/');
                    const walkMonth = `${parts[1]}/${parts[2]}`;
                    return walkMonth === historyMonth;
                  });
                  
                  if (filteredWalks.length === 0) {
                    return <p className="text-gray-500 text-center py-4">No activities for {formatMonthYear(historyMonth)}.</p>;
                  }
                  
                  const walksByDate = filteredWalks.reduce((acc: Record<string, DogWalk[]>, walk) => {
                    if (!acc[walk.date]) {
                      acc[walk.date] = [];
                    }
                    acc[walk.date].push(walk);
                    return acc;
                  }, {});
                  
                  const sortedDates = Object.keys(walksByDate).sort((a, b) => {
                    const [dayA, monthA, yearA] = a.split('/').map(Number);
                    const [dayB, monthB, yearB] = b.split('/').map(Number);
                    const dateA = new Date(yearA, monthA - 1, dayA);
                    const dateB = new Date(yearB, monthB - 1, dayB);
                    return dateB.getTime() - dateA.getTime();
                  });
                  
                  return sortedDates.map((date) => (
                    <div key={date} className="border rounded-lg overflow-hidden">
                      <div className="bg-gray-50 px-4 py-2 font-medium text-sm text-gray-700 flex items-center justify-between">
                        <span>{formatDate(date)}</span>
                        <span className="text-xs text-gray-500">{walksByDate[date].length} walk{walksByDate[date].length > 1 ? 's' : ''}</span>
                      </div>
                      <div className="divide-y">
                        {walksByDate[date].map((walk) => (
                          <div key={walk.id} className="px-4 py-3 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className={`p-2 rounded-full ${walk.dogwalker === 'Deepak Thakur' ? 'bg-blue-100' : 'bg-green-100'}`}>
                                <Dog className={`h-4 w-4 ${walk.dogwalker === 'Deepak Thakur' ? 'text-blue-600' : 'text-green-600'}`} />
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-medium">{walk.dogwalker}</span>
                                  {walk.walkTime && (
                                    <span className="text-gray-500 text-sm flex items-center gap-1">
                                      <Clock className="h-3 w-3" />
                                      {walk.walkTime}
                                    </span>
                                  )}
                                  {walk.photoUrl && (
                                    <button
                                      onClick={() => setViewingPhoto({
                                        url: walk.photoUrl!,
                                        takenAt: walk.photoTakenAt,
                                        latitude: walk.photoLatitude,
                                        longitude: walk.photoLongitude
                                      })}
                                      className="text-indigo-600 hover:text-indigo-800 flex items-center gap-1 text-sm"
                                    >
                                      <Image className="h-3 w-3" />
                                      Photo
                                    </button>
                                  )}
                                </div>
                                {walk.notes && (
                                  <div className="text-sm text-gray-500">{walk.notes}</div>
                                )}
                              </div>
                            </div>
                            {isAdmin && (
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => handleEditClick(walk)}
                                  className="text-blue-600 hover:text-blue-800 p-1"
                                  title="Edit"
                                >
                                  <Edit2 className="h-4 w-4" />
                                </button>
                                <button
                                  onClick={() => setDeleteConfirmId(walk.id)}
                                  className="text-red-600 hover:text-red-800 p-1"
                                  title="Delete"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ));
                })()}
              </div>
            )}
          </div>
          
        </>
      )}
      
      {editingWalk && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Edit Activity Entry</h3>
              <button onClick={() => setEditingWalk(null)} className="text-gray-400 hover:text-gray-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Date (DD/MM/YYYY)</label>
                <input
                  type="text"
                  value={editForm.date}
                  onChange={(e) => setEditForm(f => ({ ...f, date: e.target.value }))}
                  placeholder="DD/MM/YYYY"
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Person</label>
                <select
                  value={editForm.dogwalker}
                  onChange={(e) => setEditForm(f => ({ ...f, dogwalker: e.target.value }))}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {DOGWALKERS.map(dw => (
                    <option key={dw} value={dw}>{dw}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Time (optional)</label>
                <input
                  type="text"
                  value={editForm.walkTime}
                  onChange={(e) => setEditForm(f => ({ ...f, walkTime: e.target.value }))}
                  placeholder="e.g. 08:30 AM"
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes (optional)</label>
                <textarea
                  value={editForm.notes}
                  onChange={(e) => setEditForm(f => ({ ...f, notes: e.target.value }))}
                  rows={2}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setEditingWalk(null)}
                className="px-4 py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleEditSave}
                disabled={updateWalkMutation.isPending}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                {updateWalkMutation.isPending ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirmId && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-sm mx-4 shadow-xl">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Are you sure you want to delete?</h3>
            <p className="text-gray-600 mb-6">This action cannot be undone.</p>
            <div className="flex justify-end gap-3">
              <button
                onClick={handleCancelDelete}
                className="px-4 py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={deleteWalkMutation.isPending}
                className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50"
              >
                {deleteWalkMutation.isPending ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {viewingPhoto && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50"
          onClick={handleClosePhoto}
        >
          <div className="relative max-w-4xl max-h-[90vh] mx-4" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={handleClosePhoto}
              className="absolute -top-10 right-0 text-white hover:text-gray-300 text-xl font-bold"
            >
              ✕ Close
            </button>
            {isConvertingPhoto ? (
              <div className="flex flex-col items-center justify-center p-12 text-white">
                <Loader2 className="h-12 w-12 animate-spin mb-4" />
                <p>Loading photo...</p>
              </div>
            ) : convertedPhotoUrl ? (
              <img 
                src={convertedPhotoUrl} 
                alt="Dog walk photo" 
                className="max-w-full max-h-[85vh] object-contain rounded-lg"
              />
            ) : null}
            {!isConvertingPhoto && (viewingPhoto.takenAt || (viewingPhoto.latitude && viewingPhoto.longitude)) && (
              <div className="absolute bottom-4 left-4 bg-black bg-opacity-60 text-white px-3 py-2 rounded text-sm space-y-1">
                {viewingPhoto.takenAt && (
                  <div>
                    Taken: {new Date(viewingPhoto.takenAt).toLocaleString('en-IN', {
                      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
                    })}
                  </div>
                )}
                {viewingPhoto.latitude && viewingPhoto.longitude && (
                  <div>
                    <a 
                      href={`https://www.google.com/maps?q=${viewingPhoto.latitude},${viewingPhoto.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-300 hover:text-blue-200 underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      📍 View on Map
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
