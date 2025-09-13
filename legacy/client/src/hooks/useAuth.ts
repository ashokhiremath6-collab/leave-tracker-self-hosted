// Simplified auth hook for single user application
export function useAuth() {
  return {
    user: { email: "user@example.com", name: "User" },
    isLoading: false,
    isAuthenticated: true,
    isAdmin: true,
    isSuperAdmin: false,
    isOrgAdmin: true,
  };
}