import { QueryClient } from '@tanstack/react-query';
import { currentOrganisation, authUserUrl } from "./remembered-organisation";

// Helper function to get current tenant slug from URL
function getCurrentTenantSlug(): string {
  return currentOrganisation();
}

// Helper function to prefix API URLs with tenant scope
function addTenantPrefix(url: string): string {
  if (url.startsWith('/api/')) {
    const tenantSlug = getCurrentTenantSlug();
    // Only add tenant prefix if not already prefixed with tenant path
    if (!url.startsWith('/t/')) {
      return `/t/${tenantSlug}${url}`;
    }
  }
  return url;
}

// Signal a session expiry to the app without doing an immediate redirect.
// First verify with /api/auth/user to avoid false positives (e.g. a 401 from
// "user not found in org" when the Replit session is actually still valid).
export async function signalSessionExpired() {
  try {
    const check = await fetch('/api/auth/user', { credentials: 'include' });
    if (check.status === 401) {
      window.dispatchEvent(new CustomEvent('session-expired'));
    } else if (check.ok && await check.json() === null) {
      window.dispatchEvent(new CustomEvent('session-expired'));
    }
    // If /api/auth/user returns 200, session is fine — ignore the stray 401
  } catch {
    // A network/cold-start failure is not evidence that login expired.
  }
}

// Default fetcher for React Query
async function defaultQueryFn({ queryKey }: { queryKey: readonly unknown[] }) {
  let url = queryKey[0] as string;
  
  // Add tenant prefix to API URLs
  const isAuthQuery = url === "/api/auth/user";
  url = isAuthQuery ? authUserUrl() : addTenantPrefix(url);
  
  // If there are additional parameters (like year), append them as query params
  if (!isAuthQuery && queryKey.length > 1) {
    const params = new URLSearchParams();
    
    // Handle the year parameter for leave-related queries
    if (typeof queryKey[1] === 'number') {
      params.append('year', queryKey[1].toString());
    }
    
    // Handle status parameter for leave requests
    if (typeof queryKey[1] === 'string') {
      params.append('status', queryKey[1]);
    }
    
    const queryString = params.toString();
    if (queryString) {
      url += `?${queryString}`;
    }
  }
  
  const response = await fetch(url, {
    credentials: 'include', // Include auth cookies
  });
  
  if (!response.ok) {
    if (response.status === 401) {
      signalSessionExpired();
      throw new Error('Session expired');
    }
    
    // Try to extract error message from response body for queries
    try {
      const errorData = await response.json();
      const errorMessage = errorData.error || errorData.message || `HTTP error! status: ${response.status}`;
      throw new Error(errorMessage);
    } catch (parseError) {
      // If we can't parse the error response, throw generic error
      throw new Error(`HTTP error! status: ${response.status}`);
    }
  }
  
  return response.json();
}

// API request helper for mutations
export async function apiRequest(url: string, options: RequestInit = {}) {
  // Add tenant prefix to API URLs
  const tenantScopedUrl = addTenantPrefix(url);
  
  const response = await fetch(tenantScopedUrl, {
    credentials: 'include', // Include auth cookies
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  });

  if (!response.ok) {
    if (response.status === 401) {
      signalSessionExpired();
      throw new Error('Session expired');
    }
    
    // Try to extract error message from response body
    let errorMessage = `HTTP error! status: ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.error || errorData.message || errorMessage;
    } catch (parseError) {
      // JSON parsing failed, use default message
    }
    throw new Error(errorMessage);
  }

  // Handle empty responses
  const contentType = response.headers.get('content-type');
  if (contentType?.includes('application/json')) {
    return response.json();
  }
  
  return null;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: defaultQueryFn,
      staleTime: 1000 * 60 * 5, // 5 minutes
    },
  },
});
