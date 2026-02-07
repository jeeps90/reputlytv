import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, Link } from "wouter";
import { ArrowLeft, Monitor, Wifi, WifiOff, RefreshCw, Power, PowerOff, Building2, Smartphone, Bird } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { format } from "date-fns";

interface ScreenDetail {
  id: number;
  name: string;
  description: string | null;
  token: string;
  isActive: boolean;
  isOnline: boolean;
  isCanary: boolean;
  isPaired: boolean;
  pairedAt: string | null;
  lastHeartbeat: string | null;
  deviceId: string | null;
  deviceModel: string | null;
  androidVersion: string | null;
  appVersion: string | null;
  appVersionCode: number | null;
  kioskEnabled: boolean;
  preventSleep: boolean;
  rotation: number;
  organizationId: number | null;
  organization?: {
    id: number;
    name: string;
    subscriptionStatus: string;
  };
  createdAt: string;
}

export default function AdminScreenDetailPage() {
  const params = useParams<{ id: string }>();
  const screenId = params.id;
  const { toast } = useToast();

  const { data: screen, isLoading } = useQuery<ScreenDetail>({
    queryKey: ["/api/admin/screens", screenId],
    enabled: !!screenId,
  });

  const forceSyncMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", `/api/admin/screens/${screenId}/force-sync`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/screens", screenId] });
      toast({ title: "Force sync requested" });
    },
    onError: () => {
      toast({ title: "Failed to force sync", variant: "destructive" });
    },
  });

  const disableMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", `/api/admin/screens/${screenId}/disable`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/screens", screenId] });
      toast({ title: "Screen disabled" });
    },
    onError: () => {
      toast({ title: "Failed to disable screen", variant: "destructive" });
    },
  });

  const enableMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", `/api/admin/screens/${screenId}/enable`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/screens", screenId] });
      toast({ title: "Screen enabled" });
    },
    onError: () => {
      toast({ title: "Failed to enable screen", variant: "destructive" });
    },
  });

  const canaryMutation = useMutation({
    mutationFn: async (isCanary: boolean) => {
      await apiRequest("POST", `/api/admin/screens/${screenId}/canary`, { isCanary });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/screens", screenId] });
      toast({ title: screen?.isCanary ? "Canary status removed" : "Screen marked as canary" });
    },
    onError: () => {
      toast({ title: "Failed to update canary status", variant: "destructive" });
    },
  });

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

  if (!screen) {
    return (
      <div className="p-6">
        <div className="text-center py-12">
          <h2 className="text-2xl font-bold mb-2">Screen not found</h2>
          <p className="text-muted-foreground mb-4">The screen you're looking for doesn't exist.</p>
          <Link href="/admin/screens">
            <Button>Back to Screens</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/admin/screens">
            <Button variant="ghost" size="icon" data-testid="button-back-screens">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-3xl font-bold tracking-tight">{screen.name}</h1>
              {!screen.isActive && (
                <Badge variant="secondary">Disabled</Badge>
              )}
              {screen.isCanary && (
                <Badge variant="outline" className="text-amber-600 border-amber-600 dark:text-amber-400 dark:border-amber-400">Canary</Badge>
              )}
            </div>
            <p className="text-muted-foreground font-mono">{screen.token}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => forceSyncMutation.mutate()}
            disabled={forceSyncMutation.isPending || !screen.isOnline}
            data-testid="button-force-sync"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Force Sync
          </Button>
          {screen.isActive ? (
            <Button
              variant="destructive"
              onClick={() => disableMutation.mutate()}
              disabled={disableMutation.isPending}
              data-testid="button-disable-screen"
            >
              <PowerOff className="w-4 h-4 mr-2" />
              Disable
            </Button>
          ) : (
            <Button
              variant="default"
              onClick={() => enableMutation.mutate()}
              disabled={enableMutation.isPending}
              data-testid="button-enable-screen"
            >
              <Power className="w-4 h-4 mr-2" />
              Enable
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Status</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              {screen.isOnline ? (
                <Badge variant="default" className="gap-1">
                  <Wifi className="w-3 h-3" />
                  Online
                </Badge>
              ) : (
                <Badge variant="secondary" className="gap-1">
                  <WifiOff className="w-3 h-3" />
                  Offline
                </Badge>
              )}
              {screen.isPaired && (
                <Badge variant="outline">Paired</Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Last Seen</CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-sm">
              {screen.lastHeartbeat
                ? format(new Date(screen.lastHeartbeat), "PPpp")
                : "Never"}
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Paired</CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-sm">
              {screen.pairedAt
                ? format(new Date(screen.pairedAt), "PPP")
                : "Not paired"}
            </span>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="w-5 h-5" />
              Organization
            </CardTitle>
          </CardHeader>
          <CardContent>
            {screen.organization ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Name</span>
                  <span className="font-medium">{screen.organization.name}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Status</span>
                  <Badge variant="outline">{screen.organization.subscriptionStatus}</Badge>
                </div>
                <Link href={`/admin/users?organizationId=${screen.organization.id}`}>
                  <Button variant="outline" size="sm">View Organization</Button>
                </Link>
              </div>
            ) : (
              <p className="text-muted-foreground">No organization assigned</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Smartphone className="w-5 h-5" />
              Device Info
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Device Model</span>
              <span>{screen.deviceModel || "-"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Android Version</span>
              <span>{screen.androidVersion || "-"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">App Version</span>
              <span>{screen.appVersion || "-"}</span>
            </div>
            {screen.deviceId && (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Device ID</span>
                <Badge variant="outline" className="font-mono text-xs">
                  {screen.deviceId.slice(0, 12)}...
                </Badge>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Monitor className="w-5 h-5" />
            Screen Settings
          </CardTitle>
          <CardDescription>Configuration and settings for this screen</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Rotation</span>
              <Badge variant="outline">{screen.rotation}°</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Kiosk Mode</span>
              <Badge variant={screen.kioskEnabled ? "default" : "secondary"}>
                {screen.kioskEnabled ? "Enabled" : "Disabled"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Prevent Sleep</span>
              <Badge variant={screen.preventSleep ? "default" : "secondary"}>
                {screen.preventSleep ? "Enabled" : "Disabled"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Created</span>
              <span className="text-sm">{format(new Date(screen.createdAt), "PPP")}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground flex items-center gap-1">
                <Bird className="w-4 h-4" />
                Canary Device
              </span>
              <Switch
                checked={screen.isCanary}
                onCheckedChange={(checked) => canaryMutation.mutate(checked)}
                disabled={canaryMutation.isPending}
                data-testid="switch-canary"
              />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
