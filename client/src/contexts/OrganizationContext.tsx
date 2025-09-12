import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";

// Types
interface Organization {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
}

interface OrganizationContextType {
  currentOrganization: Organization | null;
  userOrganizations: Array<{ id: string; name: string; role: string }>;
  setCurrentOrganization: (org: Organization | null) => void;
  isLoading: boolean;
  error: Error | null;
}

const OrganizationContext = createContext<OrganizationContextType | undefined>(undefined);

interface OrganizationProviderProps {
  children: ReactNode;
}

export function OrganizationProvider({ children }: OrganizationProviderProps) {
  const { user, isAuthenticated, isSuperAdmin, isOrgAdmin } = useAuth();
  const [currentOrganization, setCurrentOrganization] = useState<Organization | null>(null);

  // Fetch user's organizations
  const { 
    data: userOrganizations = [], 
    isLoading: orgsLoading,
    error: orgsError 
  } = useQuery<Array<{ id: string; name: string; role: string }>>({
    queryKey: ["/api/user/organizations"],
    enabled: isAuthenticated && !isSuperAdmin, // Super admins don't have specific organizations
  });

  // Fetch full organization details for current organization
  const { 
    data: organizationDetails,
    isLoading: detailsLoading 
  } = useQuery<Organization>({
    queryKey: ["/api/organizations", currentOrganization?.id],
    enabled: !!currentOrganization?.id,
  });

  // Set initial organization for regular users
  useEffect(() => {
    if (!isAuthenticated) {
      setCurrentOrganization(null);
      return;
    }

    // Super admins don't have a default organization - they work across all
    if (isSuperAdmin) {
      setCurrentOrganization(null);
      return;
    }

    // For org admins and employees, set the first organization they belong to
    if (userOrganizations.length > 0 && !currentOrganization) {
      // Find their organization (they should only belong to one)
      const userOrg = userOrganizations[0];
      setCurrentOrganization({
        id: userOrg.id,
        name: userOrg.name,
        slug: "", // Will be populated when details load
        createdAt: "",
      });
    }
  }, [isAuthenticated, isSuperAdmin, userOrganizations, currentOrganization]);

  // Update current organization with full details when available
  useEffect(() => {
    if (organizationDetails && currentOrganization) {
      setCurrentOrganization(organizationDetails);
    }
  }, [organizationDetails, currentOrganization]);

  const contextValue: OrganizationContextType = {
    currentOrganization,
    userOrganizations,
    setCurrentOrganization,
    isLoading: orgsLoading || detailsLoading,
    error: orgsError as Error | null,
  };

  return (
    <OrganizationContext.Provider value={contextValue}>
      {children}
    </OrganizationContext.Provider>
  );
}

export function useOrganization() {
  const context = useContext(OrganizationContext);
  if (context === undefined) {
    throw new Error("useOrganization must be used within an OrganizationProvider");
  }
  return context;
}

// Hook to get organization-scoped API endpoints
export function useOrgScopedApi() {
  const { currentOrganization } = useOrganization();
  const { isSuperAdmin } = useAuth();

  const getEndpoint = (baseEndpoint: string) => {
    // If any user (including super admin) has selected an organization, scope to that org
    if (currentOrganization) {
      return `${baseEndpoint}?organizationId=${currentOrganization.id}`;
    }
    
    // Super admins with no organization selected get cross-organization view
    if (isSuperAdmin) {
      return baseEndpoint;
    }
    
    // Fallback to base endpoint (will be handled by backend with user's default org)
    return baseEndpoint;
  };

  return { getEndpoint };
}