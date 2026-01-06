import { Switch, Route, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AuthProvider, ProtectedRoute, useAuth } from "@/lib/auth";
import { ThemeProvider } from "@/lib/theme";
import { AppSidebar } from "@/components/AppSidebar";
import { ThemeToggle } from "@/components/ThemeToggle";
import NotFound from "@/pages/not-found";
import LoginPage from "@/pages/login";
import RegisterPage from "@/pages/register";
import ForgotPasswordPage from "@/pages/forgot-password";
import ResetPasswordPage from "@/pages/reset-password";
import DashboardPage from "@/pages/dashboard";
import ScreensPage from "@/pages/screens";
import ScreenDetailPage from "@/pages/screen-detail";
import ScreenDiagnosticsPage from "@/pages/screen-diagnostics";
import MediaPage from "@/pages/media";
import PlayerPage from "@/pages/player";
import UsersPage from "@/pages/users";
import OrganizationsPage from "@/pages/organizations";
import AnalyticsPage from "@/pages/analytics";
import ExibitTvPage from "@/pages/exibit-tv";
import AppUpdatesPage from "@/pages/app-updates";
import SubscriptionPage from "@/pages/subscription";
import SubscriptionSuccessPage from "@/pages/subscription-success";
import SetupPage from "@/pages/setup";
import ReviewRewardPage from "@/pages/review-reward";
import AdminReviewRewardsPage from "@/pages/admin-review-rewards";
import SupportPage from "@/pages/support";
import PairPage from "@/pages/pair";
import TvAppUpdatesPage from "@/pages/tv-app-updates";
import OrderSuccessPage from "@/pages/order-success";
import AdminApp from "./admin/AdminApp";

function AdminLayout({ children }: { children: React.ReactNode }) {
  const style = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3rem",
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <div className="flex flex-col flex-1 min-w-0">
          <header className="flex items-center justify-between gap-2 p-3 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-40">
            <SidebarTrigger data-testid="button-sidebar-toggle" />
            <ThemeToggle />
          </header>
          <main className="flex-1 overflow-auto">
            {children}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

function ProtectedAdminRoute({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <AdminLayout>{children}</AdminLayout>
    </ProtectedRoute>
  );
}

function HomeRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const [, setLocation] = useLocation();
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen" data-testid="loading-spinner">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }
  
  // Redirect authenticated users to dashboard
  if (isAuthenticated) {
    setLocation("/app/dashboard");
    return null;
  }
  
  // Redirect to external landing page at root
  window.location.href = "/";
  return null;
}

function Router() {
  const [location] = useLocation();

  if (location.startsWith("/p/")) {
    return (
      <Switch>
        <Route path="/p/:token" component={PlayerPage} />
      </Switch>
    );
  }

  if (location.startsWith("/admin")) {
    return <AdminApp />;
  }

  return (
    <Switch>
      {/* Auth routes - available at both /app/* and root */}
      <Route path="/app/login" component={LoginPage} />
      <Route path="/app/signup" component={RegisterPage} />
      <Route path="/app/register" component={RegisterPage} />
      <Route path="/login" component={LoginPage} />
      <Route path="/register" component={RegisterPage} />
      <Route path="/forgot-password" component={ForgotPasswordPage} />
      <Route path="/reset-password/:token" component={ResetPasswordPage} />
      <Route path="/app/order-success" component={OrderSuccessPage} />
      <Route path="/setup" component={SetupPage} />
      <Route path="/pair">
        <ProtectedRoute>
          <PairPage />
        </ProtectedRoute>
      </Route>
      <Route path="/app/dashboard">
        <ProtectedAdminRoute>
          <DashboardPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/app/subscribe">
        <ProtectedAdminRoute>
          <SubscriptionPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/app/screens">
        <ProtectedAdminRoute>
          <ScreensPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/app">
        <ProtectedAdminRoute>
          <DashboardPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/dashboard">
        <ProtectedAdminRoute>
          <DashboardPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/screens/:id/diagnostics">
        <ProtectedAdminRoute>
          <ScreenDiagnosticsPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/screens/:id">
        <ProtectedAdminRoute>
          <ScreenDetailPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/screens">
        <ProtectedAdminRoute>
          <ScreensPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/media">
        <ProtectedAdminRoute>
          <MediaPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/users">
        <ProtectedAdminRoute>
          <UsersPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/organizations">
        <ProtectedAdminRoute>
          <OrganizationsPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/analytics">
        <ProtectedAdminRoute>
          <AnalyticsPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/subscription/success">
        <ProtectedAdminRoute>
          <SubscriptionSuccessPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/subscription">
        <ProtectedAdminRoute>
          <SubscriptionPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/support">
        <ProtectedAdminRoute>
          <SupportPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/admin/exibit-tv">
        <ProtectedAdminRoute>
          <ExibitTvPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/admin/app-updates">
        <ProtectedAdminRoute>
          <AppUpdatesPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/admin/review-rewards">
        <ProtectedAdminRoute>
          <AdminReviewRewardsPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/settings/tv-app-updates">
        <ProtectedAdminRoute>
          <TvAppUpdatesPage />
        </ProtectedAdminRoute>
      </Route>
      <Route path="/reward/amazon-review" component={ReviewRewardPage} />
      <Route path="/" component={HomeRoute} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <TooltipProvider>
            <Toaster />
            <Router />
          </TooltipProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
