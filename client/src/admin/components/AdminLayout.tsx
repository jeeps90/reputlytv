import { useLocation, Link } from "wouter";
import { 
  LayoutDashboard, 
  Users, 
  CreditCard, 
  Monitor, 
  MessageSquare, 
  ClipboardList, 
  Settings, 
  LogOut,
  Shield,
  Smartphone
} from "lucide-react";
import { useAdminAuth } from "../contexts/AdminAuthContext";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/ThemeToggle";
import type { StaffRole } from "@shared/schema";

interface NavItem {
  title: string;
  url: string;
  icon: typeof LayoutDashboard;
  permission?: string;
}

const mainNavItems: NavItem[] = [
  {
    title: "Dashboard",
    url: "/admin",
    icon: LayoutDashboard,
    permission: "dashboard.read",
  },
  {
    title: "Users",
    url: "/admin/users",
    icon: Users,
    permission: "users.read",
  },
  {
    title: "Subscriptions",
    url: "/admin/subscriptions",
    icon: CreditCard,
    permission: "subscriptions.read",
  },
  {
    title: "Screens",
    url: "/admin/screens",
    icon: Monitor,
    permission: "screens.read",
  },
  {
    title: "Support Tickets",
    url: "/admin/tickets",
    icon: MessageSquare,
    permission: "tickets.read",
  },
  {
    title: "Audit Logs",
    url: "/admin/audit-logs",
    icon: ClipboardList,
    permission: "audit.read",
  },
  {
    title: "TV App Updates",
    url: "/admin/tv-app-updates",
    icon: Smartphone,
    permission: "settings.read",
  },
];

const settingsNavItems: NavItem[] = [
  {
    title: "Settings",
    url: "/admin/settings",
    icon: Settings,
    permission: "settings.read",
  },
];

const roleLabels: Record<StaffRole, string> = {
  SUPER_ADMIN: "Super Admin",
  SUPPORT_AGENT: "Support Agent",
  BILLING_SUPPORT: "Billing Support",
};

function AdminSidebar() {
  const [location] = useLocation();
  const { user, logout, hasPermission } = useAdminAuth();

  const filteredMainNav = mainNavItems.filter(item => 
    !item.permission || hasPermission(item.permission)
  );

  const filteredSettingsNav = settingsNavItems.filter(item => 
    !item.permission || hasPermission(item.permission)
  );

  return (
    <Sidebar>
      <SidebarHeader className="border-b border-sidebar-border px-4 py-4">
        <Link href="/admin" className="flex items-center gap-2">
          <div className="flex items-center justify-center w-8 h-8 bg-primary rounded-md">
            <Shield className="w-4 h-4 text-primary-foreground" />
          </div>
          <span className="font-semibold text-lg text-sidebar-foreground">
            Admin Panel
          </span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Management</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {filteredMainNav.map((item) => {
                const isActive = location === item.url || 
                  (item.url !== "/admin" && location.startsWith(item.url));
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton 
                      asChild
                      data-active={isActive}
                      className={isActive ? "bg-sidebar-accent text-sidebar-accent-foreground border-l-4 border-l-primary" : ""}
                    >
                      <Link href={item.url} data-testid={`link-admin-nav-${item.title.toLowerCase().replace(/\s+/g, "-")}`}>
                        <item.icon className="w-4 h-4" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {filteredSettingsNav.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel>System</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {filteredSettingsNav.map((item) => {
                  const isActive = location === item.url || location.startsWith(item.url);
                  return (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton 
                        asChild
                        data-active={isActive}
                        className={isActive ? "bg-sidebar-accent text-sidebar-accent-foreground border-l-4 border-l-primary" : ""}
                      >
                        <Link href={item.url} data-testid={`link-admin-nav-${item.title.toLowerCase()}`}>
                          <item.icon className="w-4 h-4" />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border p-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <div className="text-sm font-medium truncate">
              {user?.name || user?.email}
            </div>
            <div className="text-xs text-muted-foreground truncate">
              {user?.email}
            </div>
            {user?.staffRole && (
              <Badge variant="outline" className="text-xs w-fit mt-1">
                {roleLabels[user.staffRole]}
              </Badge>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={logout}
            className="w-full justify-start gap-2"
            data-testid="button-admin-logout"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </Button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const style = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3rem",
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex min-h-screen w-full">
        <AdminSidebar />
        <div className="flex flex-col flex-1 min-w-0">
          <header className="flex items-center justify-between gap-2 p-3 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-40">
            <SidebarTrigger data-testid="button-admin-sidebar-toggle" />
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
