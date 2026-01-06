import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { useLocation } from "wouter";
import { apiRequest } from "@/lib/queryClient";
import type { StaffRole } from "@shared/schema";

interface AdminUser {
  id: number;
  email: string;
  name: string | null;
  authScope: "staff";
  staffRole: StaffRole;
}

interface AdminAuthContextType {
  isAuthenticated: boolean;
  user: AdminUser | null;
  login: (email: string, password: string) => Promise<{ success: boolean; message?: string }>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  isLoading: boolean;
  hasPermission: (permission: string) => boolean;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

const rolePermissions: Record<StaffRole, string[]> = {
  SUPER_ADMIN: [
    "dashboard.read",
    "users.read",
    "users.write",
    "subscriptions.read",
    "subscriptions.write",
    "screens.read",
    "screens.write",
    "tickets.read",
    "tickets.write",
    "audit.read",
    "settings.read",
    "settings.write",
  ],
  SUPPORT_AGENT: [
    "dashboard.read",
    "users.read",
    "screens.read",
    "tickets.read",
    "tickets.write",
  ],
  BILLING_SUPPORT: [
    "dashboard.read",
    "users.read",
    "subscriptions.read",
    "subscriptions.write",
    "tickets.read",
    "tickets.write",
  ],
};

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [, setLocation] = useLocation();

  const checkAuth = async () => {
    try {
      const response = await fetch("/api/admin/me", {
        credentials: "include",
      });
      if (response.ok) {
        const data = await response.json();
        setIsAuthenticated(true);
        setUser(data);
      } else {
        setIsAuthenticated(false);
        setUser(null);
      }
    } catch {
      setIsAuthenticated(false);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    checkAuth();
  }, []);

  const login = async (email: string, password: string): Promise<{ success: boolean; message?: string }> => {
    try {
      const response = await apiRequest("POST", "/api/admin/login", { email, password });
      const data = await response.json();
      setIsAuthenticated(true);
      setUser(data.user);
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : "An error occurred during login";
      const cleanMessage = message.includes(":") ? message.split(": ").slice(1).join(": ") : message;
      return { success: false, message: cleanMessage || "Login failed" };
    }
  };

  const logout = async () => {
    try {
      await apiRequest("POST", "/api/admin/logout");
    } catch {
      // Ignore logout errors
    } finally {
      setIsAuthenticated(false);
      setUser(null);
      setLocation("/admin/login");
    }
  };

  const hasPermission = (permission: string): boolean => {
    if (!user?.staffRole) return false;
    return rolePermissions[user.staffRole]?.includes(permission) ?? false;
  };

  return (
    <AdminAuthContext.Provider value={{ isAuthenticated, user, login, logout, checkAuth, isLoading, hasPermission }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const context = useContext(AdminAuthContext);
  if (context === undefined) {
    throw new Error("useAdminAuth must be used within an AdminAuthProvider");
  }
  return context;
}

export function AdminProtectedRoute({ children, requiredRole }: { children: ReactNode; requiredRole?: StaffRole }) {
  const { isAuthenticated, isLoading, user } = useAdminAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      setLocation("/admin/login");
    }
  }, [isAuthenticated, isLoading, setLocation]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="animate-pulse flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  if (requiredRole && user?.staffRole !== requiredRole) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-destructive mb-2">Access Denied</h1>
          <p className="text-muted-foreground">You don't have permission to access this page.</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
