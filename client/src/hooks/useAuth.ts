import { useQuery } from "@tanstack/react-query";
import type { User } from "@shared/schema";
import { getQueryFn } from "@/lib/queryClient";

export function useAuth() {
  const { data: user, isLoading } = useQuery<User>({
    queryKey: ["/api/auth/user"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    retry: false,
  });

  // Fetch user's organization memberships to determine org admin status
  const { data: userOrganizations = [] } = useQuery<Array<{ id: string; name: string; role: string }>>({
    queryKey: ["/api/user/organizations"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: !!user && user.role !== "super_admin", // Super admins don't have specific org memberships
    retry: false,
  });

  const isSuperAdmin = user?.role === "super_admin";
  const isOrgAdmin = userOrganizations.some(org => org.role === "org_admin");
  const isAdmin = isOrgAdmin; // Only org admins, NOT super admins

  return {
    user,
    isLoading,
    isAuthenticated: !!user,
    isAdmin,
    isSuperAdmin,
    isOrgAdmin,
  };
}