import { useAuth } from "@/hooks/useAuth";
import { useState } from "react";

export function DebugBanner() {
  const { user, isAuthenticated, isSuperAdmin, isAdmin } = useAuth();
  const [collapsed, setCollapsed] = useState(true);

  if (!import.meta.env.DEV) return null;

  const debugInfo = {
    buildTime: new Date().toLocaleString(),
    environment: import.meta.env.MODE,
    url: window.location.href,
    userEmail: user?.email || "Not authenticated",
    userRole: user?.role || "No role",
    isAuthenticated,
    isSuperAdmin,
    isAdmin,
    userId: user?.id || "No ID"
  };

  return (
    <div className="bg-yellow-100 dark:bg-yellow-900 border-b border-yellow-300 dark:border-yellow-700 p-2 font-mono text-xs">
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="flex items-center gap-2 w-full text-left hover:bg-yellow-200 dark:hover:bg-yellow-800 p-1 rounded"
        data-testid="button-debug-toggle"
      >
        <span className="text-yellow-600 dark:text-yellow-400">
          {collapsed ? "▶" : "▼"} DEBUG INFO
        </span>
        <span className="text-gray-600 dark:text-gray-400">
          {debugInfo.userEmail} | {debugInfo.userRole} | SuperAdmin: {debugInfo.isSuperAdmin ? "✓" : "✗"}
        </span>
      </button>
      
      {!collapsed && (
        <div className="mt-2 p-2 bg-yellow-50 dark:bg-yellow-950 rounded border text-xs space-y-1" data-testid="debug-details">
          <div><strong>Build:</strong> {debugInfo.buildTime}</div>
          <div><strong>Environment:</strong> {debugInfo.environment}</div>
          <div><strong>URL:</strong> {debugInfo.url}</div>
          <div><strong>User Email:</strong> {debugInfo.userEmail}</div>
          <div><strong>User Role:</strong> {debugInfo.userRole}</div>
          <div><strong>User ID:</strong> {debugInfo.userId}</div>
          <div><strong>Authenticated:</strong> {debugInfo.isAuthenticated ? "✓" : "✗"}</div>
          <div><strong>Admin:</strong> {debugInfo.isAdmin ? "✓" : "✗"}</div>
          <div><strong>Super Admin:</strong> {debugInfo.isSuperAdmin ? "✓" : "✗"}</div>
          <div><strong>User Agent:</strong> {navigator.userAgent.substring(0, 50)}...</div>
        </div>
      )}
    </div>
  );
}