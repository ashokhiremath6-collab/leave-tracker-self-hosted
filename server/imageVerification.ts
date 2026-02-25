// Dolphin Apartment GPS coordinates (from verified photo taken at location)
const DOLPHIN_LOCATION = {
  latitude: 18.903319,
  longitude: 72.817428,
};

// Maximum allowed distance in meters from Dolphin building for valid attendance
const MAX_DISTANCE_METERS = 300;

// Calculate distance between two GPS coordinates using the Haversine formula
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000; // Earth's radius in meters
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distance in meters
}

export interface LocationVerificationResult {
  isValid: boolean;
  distanceMeters: number;
  maxAllowedMeters: number;
}

export interface CustomLocation {
  latitude: number;
  longitude: number;
  name?: string;
}

export function verifyLocation(
  latitude: number | null, 
  longitude: number | null,
  customLocation?: CustomLocation | null
): LocationVerificationResult {
  if (latitude === null || longitude === null) {
    return {
      isValid: false,
      distanceMeters: -1,
      maxAllowedMeters: MAX_DISTANCE_METERS,
    };
  }

  // Use custom location if provided, otherwise use default Dolphin building
  const targetLocation = customLocation || DOLPHIN_LOCATION;

  const distance = calculateDistance(
    latitude,
    longitude,
    targetLocation.latitude,
    targetLocation.longitude
  );

  return {
    isValid: distance <= MAX_DISTANCE_METERS,
    distanceMeters: Math.round(distance),
    maxAllowedMeters: MAX_DISTANCE_METERS,
  };
}

// Legacy function for backwards compatibility
export async function verifyDolphinSign(imageUrl: string): Promise<{ detected: boolean; confidence: string }> {
  // This function is deprecated - now using GPS location verification
  return { detected: false, confidence: "low" };
}
