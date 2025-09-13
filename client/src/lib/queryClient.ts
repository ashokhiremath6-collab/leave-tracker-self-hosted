import { QueryClient } from '@tanstack/react-query';

// Default fetcher for React Query
async function defaultQueryFn({ queryKey }: { queryKey: readonly unknown[] }) {
  let url = queryKey[0] as string;
  
  // If there are additional parameters (like year), append them as query params
  if (queryKey.length > 1) {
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
  
  const response = await fetch(url);
  
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
  
  return response.json();
}

// API request helper for mutations
export async function apiRequest(url: string, options: RequestInit = {}) {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  });

  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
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