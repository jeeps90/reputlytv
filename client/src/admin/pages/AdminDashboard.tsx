import { useQuery } from "@tanstack/react-query";
import { Users, Monitor, CreditCard, DollarSign, Activity, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

interface DashboardStats {
  totalUsers: number;
  totalScreens: number;
  activeSubscriptions: number;
  monthlyRecurringRevenue: number;
  onlineScreens: number;
  trialUsers: number;
  openTickets: number;
}

function StatCard({ 
  title, 
  value, 
  description, 
  icon: Icon, 
  isLoading 
}: { 
  title: string; 
  value: string | number; 
  description?: string; 
  icon: typeof Users; 
  isLoading: boolean;
}) {
  if (isLoading) {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-4" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-8 w-20 mb-1" />
          <Skeleton className="h-3 w-32" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold" data-testid={`stat-${title.toLowerCase().replace(/\s+/g, "-")}`}>
          {value}
        </div>
        {description && (
          <p className="text-xs text-muted-foreground">{description}</p>
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminDashboard() {
  const { data: stats, isLoading } = useQuery<DashboardStats>({
    queryKey: ["/api/admin/dashboard"],
  });

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 0,
    }).format(amount);
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground">
            Overview of your digital signage platform
          </p>
        </div>
        <Badge variant="outline" className="gap-1">
          <Activity className="w-3 h-3" />
          Live
        </Badge>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Users"
          value={stats?.totalUsers ?? 0}
          description="Registered customers"
          icon={Users}
          isLoading={isLoading}
        />
        <StatCard
          title="Total Screens"
          value={stats?.totalScreens ?? 0}
          description={`${stats?.onlineScreens ?? 0} currently online`}
          icon={Monitor}
          isLoading={isLoading}
        />
        <StatCard
          title="Active Subscriptions"
          value={stats?.activeSubscriptions ?? 0}
          description={`${stats?.trialUsers ?? 0} in trial`}
          icon={CreditCard}
          isLoading={isLoading}
        />
        <StatCard
          title="Monthly Revenue"
          value={formatCurrency(stats?.monthlyRecurringRevenue ?? 0)}
          description="Recurring revenue"
          icon={DollarSign}
          isLoading={isLoading}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5" />
              Quick Stats
            </CardTitle>
            <CardDescription>Platform health indicators</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Open Support Tickets</span>
              <Badge variant={stats?.openTickets && stats.openTickets > 0 ? "destructive" : "secondary"}>
                {stats?.openTickets ?? 0}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Screens Online Rate</span>
              <Badge variant="outline">
                {stats?.totalScreens ? Math.round((stats.onlineScreens / stats.totalScreens) * 100) : 0}%
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Trial Conversion</span>
              <Badge variant="outline">
                {stats?.totalUsers && stats.trialUsers ? Math.round(((stats.totalUsers - stats.trialUsers) / stats.totalUsers) * 100) : 0}%
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>Latest platform events</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-center h-32 text-muted-foreground text-sm">
              Activity feed coming soon
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
