import { useState, useEffect } from 'react';

// Simple auth hook - will integrate with Replit auth later
export function useAuth() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    // For now, simulate authentication check
    // TODO: Integrate with Replit authentication
    const checkAuth = async () => {
      try {
        // Mock authentication - in production this would check actual auth
        setIsAuthenticated(true);
        setUser({ id: 'user-1', email: 'demo@example.com', name: 'Demo User' });
      } catch (error) {
        setIsAuthenticated(false);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };

    checkAuth();
  }, []);

  const login = () => {
    setIsAuthenticated(true);
    setUser({ id: 'user-1', email: 'demo@example.com', name: 'Demo User' });
  };

  const logout = () => {
    setIsAuthenticated(false);
    setUser(null);
  };

  return {
    isAuthenticated,
    isLoading,
    user,
    login,
    logout,
  };
}