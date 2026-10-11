import { createContext, useContext } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { currentOrganisation } from "../lib/remembered-organisation";

interface TenantContextType {
  tenantSlug: string;
  tenantPath: (path: string) => string;
  overtimeEnabled: boolean;
}

const TenantContext = createContext<TenantContextType | null>(null);

export function useTenant() {
  const context = useContext(TenantContext);
  const [location] = useLocation();
  
  if (!context) {
    // Fallback - extract tenant from current URL
    const tenantMatch = location.match(/^\/t\/([^\/]+)/);
    const tenantSlug = tenantMatch ? tenantMatch[1] : currentOrganisation();
    
    const tenantPath = (path: string) => {
      const cleanPath = path.startsWith('/') ? path : `/${path}`;
      return `/t/${tenantSlug}${cleanPath}`;
    };
    
    return { 
      tenantSlug, 
      tenantPath,
      overtimeEnabled: true // Default fallback
    };
  }
  return context;
}

export function TenantProvider({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  
  // Extract tenant slug from URL like /t/acme/dashboard -> "acme"
  const tenantMatch = location.match(/^\/t\/([^\/]+)/);
  const tenantSlug = tenantMatch ? tenantMatch[1] : currentOrganisation();
  
  // Fetch tenant configuration with slug-specific cache key
  const { data: tenantConfig } = useQuery<{ overtimeEnabled: boolean; organizationName: string; organizationSlug: string }>({
    queryKey: ['/api/tenant/config', tenantSlug],
    staleTime: 5 * 60 * 1000,
  });
  
  const tenantPath = (path: string) => {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    return `/t/${tenantSlug}${cleanPath}`;
  };
  
  const contextValue = { 
    tenantSlug, 
    tenantPath,
    overtimeEnabled: tenantConfig?.overtimeEnabled ?? true
  };
  
  return (
    <TenantContext.Provider value={contextValue}>
      {children}
    </TenantContext.Provider>
  );
}
