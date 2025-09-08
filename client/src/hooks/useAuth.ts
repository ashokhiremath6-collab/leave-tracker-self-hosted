import { useQuery } from "@tanstack/react-query";
import type { User } from "@shared/schema";

export function useAuth() {
  const { data: user, isLoading, error } = useQuery<User>({
    queryKey: ["/api/auth/user"],
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  const isSuperAdmin = user?.role === "super_admin";
  const isOrgAdmin = user?.role === "org_admin"; 
  const isAdmin = isSuperAdmin || isOrgAdmin || user?.role === "admin";

  return {
    user,
    isLoading,
    error,
    isAuthenticated: !!user,
    isAdmin,
    isSuperAdmin,
    isOrgAdmin,
    organizationId: user?.organizationId,
  };
}