import { useQuery } from "@tanstack/react-query";
import { useParams, Link } from "wouter";
import { ArrowLeft, Mail, Building2, Monitor, CreditCard, Calendar, Shield } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { format } from "date-fns";

interface UserDetail {
  id: number;
  email: string;
  name: string | null;
  role: string;
  organizationId: number | null;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  organization?: {
    id: number;
    name: string;
    subscriptionStatus: string;
    screenLimit: number;
    stripeCustomerId: string | null;
    stripeSubscriptionId: string | null;
  };
  screensCount: number;
}

export default function AdminUserDetailPage() {
  const params = useParams<{ id: string }>();
  const userId = params.id;

  const { data: user, isLoading } = useQuery<UserDetail>({
    queryKey: ["/api/admin/users", userId],
    enabled: !!userId,
  });

  const getStatusBadge = (status: string | undefined) => {
    switch (status) {
      case "active":
        return <Badge variant="default">Active</Badge>;
      case "trialing":
        return <Badge variant="outline" className="border-blue-500 text-blue-500">Trial</Badge>;
      case "past_due":
        return <Badge variant="destructive">Past Due</Badge>;
      case "canceled":
        return <Badge variant="secondary">Canceled</Badge>;
      default:
        return <Badge variant="secondary">Inactive</Badge>;
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="p-6">
        <div className="text-center py-12">
          <h2 className="text-2xl font-bold mb-2">User not found</h2>
          <p className="text-muted-foreground mb-4">The user you're looking for doesn't exist.</p>
          <Link href="/admin/users">
            <Button>Back to Users</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/admin/users">
          <Button variant="ghost" size="icon" data-testid="button-back-users">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{user.name || user.email}</h1>
          <p className="text-muted-foreground">{user.email}</p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Mail className="w-4 h-4" />
              Email Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant={user.emailVerified ? "default" : "secondary"}>
              {user.emailVerified ? "Verified" : "Unverified"}
            </Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Shield className="w-4 h-4" />
              Role
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant="outline" className="capitalize">{user.role}</Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              Last Login
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-sm">
              {user.lastLoginAt ? format(new Date(user.lastLoginAt), "PPpp") : "Never"}
            </span>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList>
          <TabsTrigger value="overview" data-testid="tab-overview">Overview</TabsTrigger>
          <TabsTrigger value="subscription" data-testid="tab-subscription">Subscription</TabsTrigger>
          <TabsTrigger value="screens" data-testid="tab-screens">Screens</TabsTrigger>
          <TabsTrigger value="support" data-testid="tab-support">Support</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="w-5 h-5" />
                Organization
              </CardTitle>
            </CardHeader>
            <CardContent>
              {user.organization ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Name</span>
                    <span className="font-medium">{user.organization.name}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Status</span>
                    {getStatusBadge(user.organization.subscriptionStatus)}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Screen Limit</span>
                    <span>{user.organization.screenLimit}</span>
                  </div>
                </div>
              ) : (
                <p className="text-muted-foreground">No organization assigned</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Account Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Created</span>
                <span>{format(new Date(user.createdAt), "PPP")}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">User ID</span>
                <Badge variant="outline" className="font-mono">{user.id}</Badge>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="subscription">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="w-5 h-5" />
                Subscription Details
              </CardTitle>
              <CardDescription>Billing and subscription information</CardDescription>
            </CardHeader>
            <CardContent>
              {user.organization ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Status</span>
                    {getStatusBadge(user.organization.subscriptionStatus)}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Screen Limit</span>
                    <span>{user.organization.screenLimit}</span>
                  </div>
                  {user.organization.stripeCustomerId && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Stripe Customer</span>
                      <Badge variant="outline" className="font-mono text-xs">
                        {user.organization.stripeCustomerId}
                      </Badge>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-muted-foreground">No subscription</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="screens">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Monitor className="w-5 h-5" />
                Screens
              </CardTitle>
              <CardDescription>
                {user.screensCount} screen{user.screensCount !== 1 ? "s" : ""} registered
              </CardDescription>
            </CardHeader>
            <CardContent>
              {user.screensCount > 0 ? (
                <Link href={`/admin/screens?organizationId=${user.organizationId}`}>
                  <Button variant="outline">View Screens</Button>
                </Link>
              ) : (
                <p className="text-muted-foreground">No screens registered</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="support">
          <Card>
            <CardHeader>
              <CardTitle>Support History</CardTitle>
              <CardDescription>View support tickets for this user</CardDescription>
            </CardHeader>
            <CardContent>
              <Link href={`/admin/tickets?userId=${user.id}`}>
                <Button variant="outline">View Tickets</Button>
              </Link>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
