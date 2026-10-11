import { useQuery } from "@tanstack/react-query";
import { User } from "@shared/schema";
import { isUnauthorizedError } from "@/lib/authUtils";
import { currentOrganisation } from "../lib/remembered-organisation";

type UserWithDogwalker = User & { isDogwalker?: boolean; employeeName?: string | null; organizationSlug?: string };

export function useAuth() {
  const { data: user, isLoading, error, refetch } = useQuery<UserWithDogwalker | null>({
    queryKey: ["/api/auth/user", currentOrganisation()],
    retry: false,
  });

  const login = () => {
    // Redirect to Replit Auth login
    window.location.href = "/api/auth/login";
  };

  const logout = () => {
    // Redirect to logout endpoint
    window.location.href = "/api/auth/logout";
  };

  // If we get a 401 error, user needs to authenticate
  const needsAuth = error && isUnauthorizedError(error as Error);

  // Check if user is super admin based on email (matches backend logic)
  const isSuperAdmin = user?.email === "ashokhiremath6@gmail.com";

  return {
    user,
    isLoading,
    isAuthenticated: !!user,
    isAdmin: user?.role === "admin" || user?.role === "super_admin",
    isSuperAdmin,
    isEmployee: user?.role === "employee",
    isDogwalker: !!user?.isDogwalker,
    needsAuth,
    error,
    retryAuth: refetch,
    login,
    logout,
  };
}