import { useQuery } from "@tanstack/react-query";
import type { User } from "@shared/schema";
import { getQueryFn } from "@/lib/queryClient";

export function useAuth() {
  const { data: user, isLoading } = useQuery<User>({
    queryKey: ["/api/auth/user"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    retry: false,
  });

  const isSuperAdmin = user?.role === "super_admin";
  const isOrgAdmin = user?.role === "org_admin"; 
  const isAdmin = isSuperAdmin || isOrgAdmin || user?.role === "admin";

  return {
    user,
    isLoading,
    isAuthenticated: !!user,
    isAdmin,
    isSuperAdmin,
    isOrgAdmin,
  };
}