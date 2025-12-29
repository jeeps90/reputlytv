import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, Link } from "wouter";
import { format, formatDistanceToNow, differenceInHours, differenceInSeconds } from "date-fns";
import {
  ArrowLeft, Activity, AlertCircle, Clock, RefreshCw,
  ChevronDown, ChevronRight, Monitor, Smartphone, Upload, Copy
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import type { ScreenLog, ScreenHealthStatus, ScreenLogLevel, ScreenLogEventType } from "@shared/schema";
import { screenLogLevels, screenLogEventTypes } from "@shared/schema";

interface DiagnosticsSummary {
  screen: {
    id: number;
    name: string;
    token: string;
    isOnline: boolean;
    isPaired: boolean;
  };
  lastHeartbeat: string | null;
  appVersion: string | null;
  deviceModel: string | null;
  androidVersion: string | null;
  lastPlaybackSnapshot: string | null;
  lastPlaybackSnapshotAt: string | null;
  diagnosticsRequestedAt: string | null;
  recentErrors: ScreenLog[];
  healthStatus: ScreenHealthStatus;
}

interface PlaybackSnapshotData {
  currentItemIndex?: number;
  totalItems?: number;
  mediaType?: string;
  timerActive?: boolean;
  offlineMode?: boolean;
  lastTransitionAt?: string;
  cachedFiles?: number;
  missingFiles?: number;
  [key: string]: unknown;
}

function maskToken(token: string): string {
  if (token.length <= 4) return token;
  return "****" + token.slice(-4);
}

function getPlaybackStatus(lastHeartbeat: string | null, isOnline: boolean): string {
  if (!lastHeartbeat) return "Unknown";
  if (!isOnline) return "Inactive";
  return "Active";
}

function isDeviceLinked(lastHeartbeat: string | null): boolean {
  if (!lastHeartbeat) return false;
  const hoursSinceHeartbeat = differenceInHours(new Date(), new Date(lastHeartbeat));
  return hoursSinceHeartbeat <= 24;
}

function HealthStatusBadge({ 
  status, 
  lastHeartbeat, 
  recentErrorCount, 
  isOnline 
}: { 
  status: ScreenHealthStatus;
  lastHeartbeat: string | null;
  recentErrorCount: number;
  isOnline: boolean;
}) {
  const variants: Record<ScreenHealthStatus, { variant: "default" | "secondary" | "destructive"; className: string }> = {
    HEALTHY: { variant: "default", className: "bg-green-500 hover:bg-green-600" },
    ATTENTION: { variant: "secondary", className: "bg-amber-500 text-white hover:bg-amber-600" },
    ERROR: { variant: "destructive", className: "" },
  };
  
  const { variant, className } = variants[status];
  
  const lastSeenText = lastHeartbeat 
    ? `Last seen: ${formatDistanceToNow(new Date(lastHeartbeat), { addSuffix: false })} ago`
    : "Last seen: Never";
  
  const errorsText = recentErrorCount > 0 
    ? `Recent errors: ${recentErrorCount}` 
    : "No recent errors";
  
  const playbackText = `Playback: ${getPlaybackStatus(lastHeartbeat, isOnline)}`;
  
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" className="cursor-default" data-testid="badge-health-status-wrapper">
          <Badge variant={variant} className={className} data-testid="badge-health-status">
            {status}
          </Badge>
        </button>
      </TooltipTrigger>
      <TooltipContent data-testid="tooltip-health-status">
        <div className="text-sm space-y-1">
          <p>{lastSeenText}</p>
          <p>{errorsText}</p>
          <p>{playbackText}</p>
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

function LogLevelBadge({ level }: { level: ScreenLogLevel }) {
  const config: Record<ScreenLogLevel, { variant: "default" | "secondary" | "destructive"; className: string }> = {
    INFO: { variant: "secondary", className: "" },
    WARN: { variant: "secondary", className: "bg-amber-500 text-white hover:bg-amber-600" },
    ERROR: { variant: "destructive", className: "" },
  };
  
  const { variant, className } = config[level];
  
  return (
    <Badge variant={variant} className={className}>
      {level}
    </Badge>
  );
}

function ExpandablePayload({ payload }: { payload: string | null }) {
  const [isOpen, setIsOpen] = useState(false);
  
  if (!payload) {
    return <span className="text-muted-foreground text-sm">-</span>;
  }
  
  let parsedPayload: unknown;
  let isJson = false;
  try {
    parsedPayload = JSON.parse(payload);
    isJson = true;
  } catch {
    parsedPayload = payload;
  }
  
  const displayPayload = isJson ? JSON.stringify(parsedPayload, null, 2) : payload;
  const preview = payload.length > 50 ? payload.slice(0, 50) + "..." : payload;
  
  if (payload.length <= 50) {
    return <code className="text-xs bg-muted px-1 py-0.5 rounded">{payload}</code>;
  }
  
  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <CollapsibleTrigger asChild>
        <Button variant="ghost" size="sm" className="h-auto p-0 font-normal" data-testid="button-expand-payload">
          <code className="text-xs bg-muted px-1 py-0.5 rounded mr-1">{preview}</code>
          {isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <pre className="text-xs bg-muted p-2 rounded mt-1 overflow-auto max-h-48 whitespace-pre-wrap break-all">
          {displayPayload}
        </pre>
      </CollapsibleContent>
    </Collapsible>
  );
}

function PlaybackSnapshotCard({ snapshot, snapshotAt }: { snapshot: string | null; snapshotAt: string | null }) {
  const [isRawOpen, setIsRawOpen] = useState(false);
  
  if (!snapshot) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Activity className="w-4 h-4" />
            Last Playback Snapshot
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">
            No playback snapshot yet. Request diagnostics upload or wait for the next playback cycle.
          </p>
        </CardContent>
      </Card>
    );
  }
  
  let parsedSnapshot: PlaybackSnapshotData | null = null;
  try {
    parsedSnapshot = JSON.parse(snapshot) as PlaybackSnapshotData;
  } catch {
    parsedSnapshot = null;
  }
  
  const renderStructuredData = () => {
    if (!parsedSnapshot || typeof parsedSnapshot !== 'object') {
      return null;
    }
    
    const rows: { label: string; value: string }[] = [];
    
    if (parsedSnapshot.currentItemIndex !== undefined || parsedSnapshot.totalItems !== undefined) {
      const current = parsedSnapshot.currentItemIndex !== undefined ? parsedSnapshot.currentItemIndex + 1 : "?";
      const total = parsedSnapshot.totalItems !== undefined ? parsedSnapshot.totalItems : "?";
      rows.push({ label: "Current item", value: `${current} / ${total}` });
    }
    
    if (parsedSnapshot.mediaType !== undefined) {
      const mediaType = parsedSnapshot.mediaType === "video" ? "Video" : parsedSnapshot.mediaType === "image" ? "Image" : String(parsedSnapshot.mediaType);
      rows.push({ label: "Media type", value: mediaType });
    }
    
    if (parsedSnapshot.timerActive !== undefined) {
      rows.push({ label: "Timer active", value: parsedSnapshot.timerActive ? "Yes" : "No" });
    }
    
    if (parsedSnapshot.offlineMode !== undefined) {
      rows.push({ label: "Offline mode", value: parsedSnapshot.offlineMode ? "Active" : "Inactive" });
    }
    
    if (parsedSnapshot.lastTransitionAt !== undefined) {
      try {
        const transitionTime = new Date(parsedSnapshot.lastTransitionAt);
        const secondsAgo = differenceInSeconds(new Date(), transitionTime);
        rows.push({ label: "Last transition", value: `${secondsAgo} seconds ago` });
      } catch {
        rows.push({ label: "Last transition", value: "Unknown" });
      }
    }
    
    if (parsedSnapshot.cachedFiles !== undefined) {
      rows.push({ label: "Cached files", value: String(parsedSnapshot.cachedFiles) });
    }
    
    if (parsedSnapshot.missingFiles !== undefined) {
      rows.push({ label: "Missing files", value: String(parsedSnapshot.missingFiles) });
    }
    
    if (rows.length === 0) {
      return null;
    }
    
    return (
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm mb-4" data-testid="snapshot-structured-data">
        {rows.map((row, idx) => (
          <div key={idx} className="flex justify-between">
            <span className="text-muted-foreground">{row.label}:</span>
            <span className="font-medium">{row.value}</span>
          </div>
        ))}
      </div>
    );
  };
  
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle className="text-base flex items-center gap-2">
            <Activity className="w-4 h-4" />
            Last Playback Snapshot
          </CardTitle>
          {snapshotAt && (
            <span className="text-xs text-muted-foreground">
              {formatDistanceToNow(new Date(snapshotAt), { addSuffix: true })}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {renderStructuredData()}
        
        <Collapsible open={isRawOpen} onOpenChange={setIsRawOpen}>
          <CollapsibleTrigger asChild>
            <Button variant="outline" size="sm" className="w-full justify-between" data-testid="button-toggle-snapshot">
              <span>{isRawOpen ? "Hide" : "Show"} raw JSON</span>
              {isRawOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <pre className="text-xs bg-muted p-3 rounded mt-2 overflow-auto max-h-64 whitespace-pre-wrap break-all">
              {parsedSnapshot ? JSON.stringify(parsedSnapshot, null, 2) : snapshot}
            </pre>
          </CollapsibleContent>
        </Collapsible>
      </CardContent>
    </Card>
  );
}

export default function ScreenDiagnosticsPage() {
  const { id } = useParams<{ id: string }>();
  const screenId = parseInt(id || "0");
  const { toast } = useToast();
  
  const [levelFilter, setLevelFilter] = useState<string>("WARN");
  const [eventTypeFilter, setEventTypeFilter] = useState<string>("all");
  const [limitFilter, setLimitFilter] = useState<number>(50);
  const [sinceDate, setSinceDate] = useState<Date | undefined>(new Date(Date.now() - 60 * 60 * 1000));
  const [diagnosticsRequested, setDiagnosticsRequested] = useState(false);
  
  const buildLogsQueryKey = () => {
    const params = new URLSearchParams();
    params.set("limit", String(limitFilter));
    if (levelFilter !== "all") params.set("level", levelFilter);
    if (eventTypeFilter !== "all") params.set("eventType", eventTypeFilter);
    if (sinceDate) params.set("since", sinceDate.toISOString());
    return ["/api/admin/screens", screenId, "logs", params.toString()];
  };
  
  const { data: diagnostics, isLoading: isLoadingDiagnostics, refetch: refetchDiagnostics } = useQuery<DiagnosticsSummary>({
    queryKey: ["/api/admin/screens", screenId, "diagnostics"],
  });
  
  const { data: logs, isLoading: isLoadingLogs, refetch: refetchLogs } = useQuery<ScreenLog[]>({
    queryKey: buildLogsQueryKey(),
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set("limit", String(limitFilter));
      if (levelFilter !== "all") params.set("level", levelFilter);
      if (eventTypeFilter !== "all") params.set("eventType", eventTypeFilter);
      if (sinceDate) params.set("since", sinceDate.toISOString());
      
      const res = await fetch(`/api/admin/screens/${screenId}/logs?${params.toString()}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch logs");
      return res.json();
    },
  });
  
  const requestDiagnosticsMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/admin/screens/${screenId}/request-diagnostics-upload`);
      return res.json();
    },
    onSuccess: (data) => {
      setDiagnosticsRequested(true);
      toast({
        title: "Diagnostics requested",
        description: data.message || "The TV device will upload logs on next sync.",
      });
      refetchDiagnostics();
    },
    onError: (error) => {
      toast({
        title: "Request failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });
  
  const handleCopyDiagnosticsSummary = async () => {
    if (!diagnostics) return;
    
    const lastSeenText = diagnostics.lastHeartbeat 
      ? formatDistanceToNow(new Date(diagnostics.lastHeartbeat), { addSuffix: false }) + " ago"
      : "Never";
    
    let offlineModeText = "Unknown";
    if (diagnostics.lastPlaybackSnapshot) {
      try {
        const snapshot = JSON.parse(diagnostics.lastPlaybackSnapshot) as PlaybackSnapshotData;
        if (snapshot.offlineMode !== undefined) {
          offlineModeText = snapshot.offlineMode ? "Active" : "Inactive";
        }
      } catch {}
    }
    
    const lastErrorText = diagnostics.recentErrors.length > 0 
      ? `${diagnostics.recentErrors[0].eventType} - ${format(new Date(diagnostics.recentErrors[0].timestamp), "MMM d, HH:mm")}`
      : "None";
    
    const summary = `Screen: ${diagnostics.screen.name} (ID ${diagnostics.screen.id})
Status: ${diagnostics.screen.isOnline ? "Online" : "Offline"}
Health: ${diagnostics.healthStatus}
Last seen: ${lastSeenText}
App version: ${diagnostics.appVersion || "Unknown"}
Device: ${diagnostics.deviceModel || "Unknown"}
Offline mode: ${offlineModeText}
Last error: ${lastErrorText}`;

    try {
      await navigator.clipboard.writeText(summary);
      toast({
        title: "Copied to clipboard",
        description: "Diagnostics summary copied successfully.",
      });
    } catch (err) {
      toast({
        title: "Copy failed",
        description: "Could not copy to clipboard.",
        variant: "destructive",
      });
    }
  };
  
  const handleRefresh = () => {
    refetchDiagnostics();
    refetchLogs();
  };
  
  if (isLoadingDiagnostics) {
    return (
      <div className="p-6 space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="w-10 h-10" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-48" />
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }
  
  if (!diagnostics) {
    return (
      <div className="p-6">
        <Card className="p-12 text-center">
          <Monitor className="w-16 h-16 mx-auto mb-4 text-muted-foreground opacity-50" />
          <h2 className="text-xl font-semibold mb-2">Screen not found</h2>
          <p className="text-muted-foreground mb-6">
            The screen you're looking for doesn't exist or has been deleted.
          </p>
          <Link href="/screens">
            <Button data-testid="button-back-to-screens">Back to Screens</Button>
          </Link>
        </Card>
      </div>
    );
  }
  
  const isOnline = diagnostics.screen.isOnline;
  const deviceLinked = isDeviceLinked(diagnostics.lastHeartbeat);
  
  const renderRequestDiagnosticsButton = () => {
    const buttonContent = (
      <Button
        onClick={() => requestDiagnosticsMutation.mutate()}
        disabled={requestDiagnosticsMutation.isPending || !isOnline || diagnosticsRequested}
        data-testid="button-request-diagnostics"
      >
        <Upload className="w-4 h-4 mr-2" />
        {requestDiagnosticsMutation.isPending 
          ? "Requesting..." 
          : diagnosticsRequested 
            ? "Requested — waiting for device..." 
            : "Request Diagnostics Upload"}
      </Button>
    );
    
    if (!isOnline) {
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <span>{buttonContent}</span>
          </TooltipTrigger>
          <TooltipContent data-testid="tooltip-offline-diagnostics">
            Device offline — diagnostics will upload when it reconnects
          </TooltipContent>
        </Tooltip>
      );
    }
    
    return buttonContent;
  };
  
  return (
    <div className="p-6 space-y-6">
      <div className="flex items-start gap-4 flex-wrap">
        <Link href={`/screens/${screenId}`}>
          <Button variant="ghost" size="icon" data-testid="button-back">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold" data-testid="heading-screen-diagnostics">
              {diagnostics.screen.name} - Diagnostics
            </h1>
            <HealthStatusBadge 
              status={diagnostics.healthStatus}
              lastHeartbeat={diagnostics.lastHeartbeat}
              recentErrorCount={diagnostics.recentErrors.length}
              isOnline={isOnline}
            />
          </div>
          <p className="text-muted-foreground mt-1" data-testid="text-screen-info">
            Screen ID: {diagnostics.screen.id} • Token: {maskToken(diagnostics.screen.token)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={handleRefresh}
            disabled={isLoadingDiagnostics || isLoadingLogs}
            data-testid="button-refresh"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${(isLoadingDiagnostics || isLoadingLogs) ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button
            variant="outline"
            onClick={handleCopyDiagnosticsSummary}
            data-testid="button-copy-summary"
          >
            <Copy className="w-4 h-4 mr-2" />
            Copy Summary
          </Button>
          {renderRequestDiagnosticsButton()}
        </div>
      </div>
      
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Smartphone className="w-4 h-4" />
              Device Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-muted-foreground">Status</p>
                <div className="flex items-center gap-2 mt-1">
                  <span className={`w-2 h-2 rounded-full ${isOnline ? "bg-green-500" : "bg-gray-400"}`} />
                  <span>{isOnline ? "Online" : "Offline"}</span>
                </div>
              </div>
              <div>
                <p className="text-muted-foreground">Device Linked</p>
                <p className="mt-1" data-testid="text-device-linked">{deviceLinked ? "Yes" : "No"}</p>
              </div>
              <div>
                <p className="text-muted-foreground">App Version</p>
                {diagnostics.appVersion ? (
                  <p className="mt-1 font-mono text-xs" data-testid="text-app-version">{diagnostics.appVersion}</p>
                ) : (
                  <p className="mt-1 text-muted-foreground text-xs italic" data-testid="text-app-version">Awaiting diagnostics</p>
                )}
              </div>
              <div>
                <p className="text-muted-foreground">Device Model</p>
                {diagnostics.deviceModel ? (
                  <p className="mt-1" data-testid="text-device-model">{diagnostics.deviceModel}</p>
                ) : (
                  <p className="mt-1 text-muted-foreground text-xs italic" data-testid="text-device-model">Awaiting diagnostics</p>
                )}
              </div>
              <div>
                <p className="text-muted-foreground">Android Version</p>
                {diagnostics.androidVersion ? (
                  <p className="mt-1" data-testid="text-android-version">{diagnostics.androidVersion}</p>
                ) : (
                  <p className="mt-1 text-muted-foreground text-xs italic" data-testid="text-android-version">Awaiting diagnostics</p>
                )}
              </div>
              <div>
                <p className="text-muted-foreground">Last Heartbeat</p>
                <p className="mt-1" data-testid="text-last-heartbeat">
                  {diagnostics.lastHeartbeat
                    ? formatDistanceToNow(new Date(diagnostics.lastHeartbeat), { addSuffix: true })
                    : "-"}
                </p>
              </div>
            </div>
            {diagnostics.diagnosticsRequestedAt && (
              <div className="pt-2 border-t">
                <p className="text-xs text-amber-600 flex items-center gap-1" data-testid="text-diagnostics-requested">
                  <Clock className="w-3 h-3" />
                  Diagnostics upload requested {formatDistanceToNow(new Date(diagnostics.diagnosticsRequestedAt), { addSuffix: true })}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              Recent Errors (last 24 hours)
            </CardTitle>
          </CardHeader>
          <CardContent>
            {diagnostics.recentErrors.length === 0 ? (
              <p className="text-muted-foreground text-sm" data-testid="text-no-errors">No errors in the last 24 hours</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-auto">
                {diagnostics.recentErrors.map((error) => (
                  <div key={error.id} className="text-sm border-l-2 border-destructive pl-2 py-1" data-testid={`error-item-${error.id}`}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className="text-xs">{error.eventType}</Badge>
                      <span className="text-xs text-muted-foreground">
                        {format(new Date(error.timestamp), "MMM d, HH:mm:ss")}
                      </span>
                    </div>
                    {error.payload && (
                      <p className="text-xs text-muted-foreground mt-1 truncate">{error.payload}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      
      <PlaybackSnapshotCard
        snapshot={diagnostics.lastPlaybackSnapshot}
        snapshotAt={diagnostics.lastPlaybackSnapshotAt}
      />
      
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <CardTitle className="text-lg">Device Logs</CardTitle>
              <CardDescription>View and filter device logs</CardDescription>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Select value={levelFilter} onValueChange={setLevelFilter}>
                <SelectTrigger className="w-32" data-testid="select-level-filter">
                  <SelectValue placeholder="Level" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Levels</SelectItem>
                  <SelectItem value="WARN">WARN & ERROR</SelectItem>
                  {screenLogLevels.map((level) => (
                    <SelectItem key={level} value={level}>{level} only</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              <Select value={eventTypeFilter} onValueChange={setEventTypeFilter}>
                <SelectTrigger className="w-44" data-testid="select-event-type-filter">
                  <SelectValue placeholder="Event Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Events</SelectItem>
                  {screenLogEventTypes.map((type) => (
                    <SelectItem key={type} value={type}>{type}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-36" data-testid="button-since-filter">
                    <Clock className="w-4 h-4 mr-2" />
                    {sinceDate ? format(sinceDate, "MMM d, HH:mm") : "Since..."}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="end">
                  <Calendar
                    mode="single"
                    selected={sinceDate}
                    onSelect={setSinceDate}
                    disabled={(date) => date > new Date()}
                    initialFocus
                  />
                  {sinceDate && (
                    <div className="p-2 border-t">
                      <Button variant="ghost" size="sm" className="w-full" onClick={() => setSinceDate(undefined)} data-testid="button-clear-date">
                        Clear
                      </Button>
                    </div>
                  )}
                </PopoverContent>
              </Popover>
              
              <Select value={String(limitFilter)} onValueChange={(v) => setLimitFilter(parseInt(v))}>
                <SelectTrigger className="w-24" data-testid="select-limit-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="25">25</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                  <SelectItem value="200">200</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoadingLogs ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : !logs || logs.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground" data-testid="empty-logs-state">
              <Activity className="w-10 h-10 mx-auto mb-3 opacity-50" />
              <p className="text-sm">No logs available yet.</p>
              <p className="text-xs mt-1">Request diagnostics upload or wait for the device to report activity.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-40">Timestamp</TableHead>
                    <TableHead className="w-20">Level</TableHead>
                    <TableHead className="w-48">Event Type</TableHead>
                    <TableHead>Payload</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log.id} data-testid={`log-row-${log.id}`}>
                      <TableCell className="text-xs font-mono whitespace-nowrap">
                        {format(new Date(log.timestamp), "MMM d, HH:mm:ss")}
                      </TableCell>
                      <TableCell>
                        <LogLevelBadge level={log.level} />
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">{log.eventType}</Badge>
                      </TableCell>
                      <TableCell>
                        <ExpandablePayload payload={log.payload} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
