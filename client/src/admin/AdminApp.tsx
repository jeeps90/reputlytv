import { Switch, Route } from "wouter";
import { AdminAuthProvider, AdminProtectedRoute } from "./contexts/AdminAuthContext";
import { AdminLayout } from "./components/AdminLayout";
import AdminLoginPage from "./pages/AdminLoginPage";
import AdminDashboard from "./pages/AdminDashboard";
import AdminUsersPage from "./pages/AdminUsersPage";
import AdminUserDetailPage from "./pages/AdminUserDetailPage";
import AdminSubscriptionsPage from "./pages/AdminSubscriptionsPage";
import AdminScreensPage from "./pages/AdminScreensPage";
import AdminScreenDetailPage from "./pages/AdminScreenDetailPage";
import AdminTicketsPage from "./pages/AdminTicketsPage";
import AdminTicketDetailPage from "./pages/AdminTicketDetailPage";
import AdminAuditLogsPage from "./pages/AdminAuditLogsPage";
import AdminSettingsPage from "./pages/AdminSettingsPage";
import AdminTvAppUpdatesPage from "./pages/AdminTvAppUpdatesPage";

function AdminProtectedLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminProtectedRoute>
      <AdminLayout>{children}</AdminLayout>
    </AdminProtectedRoute>
  );
}

function AdminRoutes() {
  return (
    <Switch>
      <Route path="/admin/login" component={AdminLoginPage} />
      
      <Route path="/admin/users/:id">
        <AdminProtectedLayout>
          <AdminUserDetailPage />
        </AdminProtectedLayout>
      </Route>
      
      <Route path="/admin/users">
        <AdminProtectedLayout>
          <AdminUsersPage />
        </AdminProtectedLayout>
      </Route>
      
      <Route path="/admin/subscriptions">
        <AdminProtectedLayout>
          <AdminSubscriptionsPage />
        </AdminProtectedLayout>
      </Route>
      
      <Route path="/admin/screens/:id">
        <AdminProtectedLayout>
          <AdminScreenDetailPage />
        </AdminProtectedLayout>
      </Route>
      
      <Route path="/admin/screens">
        <AdminProtectedLayout>
          <AdminScreensPage />
        </AdminProtectedLayout>
      </Route>
      
      <Route path="/admin/tickets/:id">
        <AdminProtectedLayout>
          <AdminTicketDetailPage />
        </AdminProtectedLayout>
      </Route>
      
      <Route path="/admin/tickets">
        <AdminProtectedLayout>
          <AdminTicketsPage />
        </AdminProtectedLayout>
      </Route>
      
      <Route path="/admin/audit-logs">
        <AdminProtectedLayout>
          <AdminAuditLogsPage />
        </AdminProtectedLayout>
      </Route>
      
      <Route path="/admin/tv-app-updates">
        <AdminProtectedLayout>
          <AdminTvAppUpdatesPage />
        </AdminProtectedLayout>
      </Route>
      
      <Route path="/admin/settings">
        <AdminProtectedRoute requiredRole="SUPER_ADMIN">
          <AdminLayout>
            <AdminSettingsPage />
          </AdminLayout>
        </AdminProtectedRoute>
      </Route>
      
      <Route path="/admin">
        <AdminProtectedLayout>
          <AdminDashboard />
        </AdminProtectedLayout>
      </Route>
    </Switch>
  );
}

export default function AdminApp() {
  return (
    <AdminAuthProvider>
      <AdminRoutes />
    </AdminAuthProvider>
  );
}
