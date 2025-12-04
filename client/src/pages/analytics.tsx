import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { 
  Monitor, ImageIcon, PlayCircle, Activity, 
  TrendingUp, Clock, Wifi, WifiOff 
} from "lucide-react";

interface AnalyticsSummary {
  totalScreens: number;
  onlineScreens: number;
  offlineScreens: number;
  totalMediaItems: number;
  totalPlaybackEvents: number;
  playbackEventsToday: number;
  screenUptimePercent: number;
  topMedia: { mediaId: number; filenameOriginal: string; playCount: number }[];
}

function StatCard({
  title,
  value,
  icon: Icon,
  description,
  trend,
  testId,
}: {
  title: string;
  value: string | number;
  icon: React.ComponentType<{ className?: string }>;
  description?: string;
  trend?: { value: number; label: string };
  testId: string;
}) {
  return (
    <Card className="hover-elevate" data-testid={testId}>
      <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-bold" data-testid={`${testId}-value`}>
          {value}
        </div>
        {description && (
          <p className="text-xs text-muted-foreground mt-1">{description}</p>
        )}
        {trend && (
          <div className="flex items-center gap-1 mt-2">
            <TrendingUp className="h-3 w-3 text-primary" />
            <span className="text-xs text-primary font-medium">
              +{trend.value} {trend.label}
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ScreenStatusCard({ 
  online, 
  offline, 
  uptimePercent 
}: { 
  online: number; 
  offline: number; 
  uptimePercent: number;
}) {
  const total = online + offline;
  
  return (
    <Card data-testid="card-screen-status">
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <Activity className="h-5 w-5 text-primary" />
          Screen Status
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wifi className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium">Online</span>
          </div>
          <span className="text-2xl font-bold text-primary" data-testid="text-screens-online">
            {online}
          </span>
        </div>
        
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <WifiOff className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium">Offline</span>
          </div>
          <span className="text-2xl font-bold text-muted-foreground" data-testid="text-screens-offline">
            {offline}
          </span>
        </div>
        
        <div className="pt-4 border-t">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-muted-foreground">Current Uptime</span>
            <span className="text-sm font-bold" data-testid="text-uptime-percent">
              {uptimePercent}%
            </span>
          </div>
          <Progress 
            value={uptimePercent} 
            className="h-2"
            data-testid="progress-uptime"
          />
          <p className="text-xs text-muted-foreground mt-2">
            {total > 0 
              ? `${online} of ${total} screens currently active`
              : "No screens configured yet"
            }
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function TopMediaCard({ 
  topMedia 
}: { 
  topMedia: { mediaId: number; filenameOriginal: string; playCount: number }[];
}) {
  const maxPlayCount = topMedia.length > 0 ? topMedia[0].playCount : 1;
  
  return (
    <Card data-testid="card-top-media">
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-primary" />
          Top Performing Content
        </CardTitle>
      </CardHeader>
      <CardContent>
        {topMedia.length > 0 ? (
          <div className="space-y-4">
            {topMedia.map((item, index) => (
              <div key={item.mediaId} className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-muted-foreground w-5">
                      {index + 1}
                    </span>
                    <span 
                      className="text-sm font-medium truncate max-w-[180px]"
                      title={item.filenameOriginal}
                      data-testid={`text-top-media-name-${item.mediaId}`}
                    >
                      {item.filenameOriginal}
                    </span>
                  </div>
                  <span 
                    className="text-sm text-muted-foreground"
                    data-testid={`text-top-media-plays-${item.mediaId}`}
                  >
                    {item.playCount} plays
                  </span>
                </div>
                <Progress 
                  value={(item.playCount / maxPlayCount) * 100} 
                  className="h-1.5"
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8">
            <PlayCircle className="h-12 w-12 mx-auto mb-3 text-muted-foreground opacity-50" />
            <p className="text-sm text-muted-foreground">
              No playback data yet
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Content analytics will appear after screens start playing
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Card key={i}>
            <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-4" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-16 mb-2" />
              <Skeleton className="h-3 w-32" />
            </CardContent>
          </Card>
        ))}
      </div>
      
      <div className="grid gap-6 grid-cols-1 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-32" />
          </CardHeader>
          <CardContent className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-2 w-full" />
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-40" />
          </CardHeader>
          <CardContent className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-2 w-full" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  const { data: summary, isLoading } = useQuery<AnalyticsSummary>({
    queryKey: ["/api/analytics/summary"],
    refetchInterval: 30000,
  });

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="heading-analytics">
          Analytics Dashboard
        </h1>
        <p className="text-muted-foreground mt-1">
          Monitor screen performance and content engagement
        </p>
      </div>

      {isLoading ? (
        <LoadingSkeleton />
      ) : summary ? (
        <>
          <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Total Screens"
              value={summary.totalScreens}
              icon={Monitor}
              description={`${summary.onlineScreens} online, ${summary.offlineScreens} offline`}
              testId="card-total-screens"
            />
            <StatCard
              title="Media Library"
              value={summary.totalMediaItems}
              icon={ImageIcon}
              description="Images and videos uploaded"
              testId="card-total-media"
            />
            <StatCard
              title="Total Plays"
              value={summary.totalPlaybackEvents}
              icon={PlayCircle}
              description="All-time playback events"
              testId="card-total-plays"
            />
            <StatCard
              title="Plays Today"
              value={summary.playbackEventsToday}
              icon={Clock}
              description="Content displayed today"
              trend={summary.playbackEventsToday > 0 ? { 
                value: summary.playbackEventsToday, 
                label: "today" 
              } : undefined}
              testId="card-plays-today"
            />
          </div>

          <div className="grid gap-6 grid-cols-1 lg:grid-cols-2">
            <ScreenStatusCard
              online={summary.onlineScreens}
              offline={summary.offlineScreens}
              uptimePercent={summary.screenUptimePercent}
            />
            <TopMediaCard topMedia={summary.topMedia} />
          </div>
          
          <Card className="border-dashed" data-testid="card-analytics-info">
            <CardContent className="pt-6">
              <h3 className="font-semibold mb-3">How Analytics Work</h3>
              <div className="grid gap-4 grid-cols-1 md:grid-cols-3">
                <div>
                  <h4 className="text-sm font-medium mb-1">Screen Monitoring</h4>
                  <p className="text-xs text-muted-foreground">
                    Screens send heartbeats every 30 seconds. If no heartbeat is received within 2 minutes, the screen is marked offline.
                  </p>
                </div>
                <div>
                  <h4 className="text-sm font-medium mb-1">Playback Tracking</h4>
                  <p className="text-xs text-muted-foreground">
                    Each time content starts playing on a screen, a playback event is recorded with the media ID and timestamp.
                  </p>
                </div>
                <div>
                  <h4 className="text-sm font-medium mb-1">Content Performance</h4>
                  <p className="text-xs text-muted-foreground">
                    Top performing content shows which media items are played most frequently across all your screens.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      ) : (
        <div className="text-center py-12">
          <Activity className="h-16 w-16 mx-auto mb-4 text-muted-foreground opacity-50" />
          <h2 className="text-xl font-semibold mb-2">No Analytics Data</h2>
          <p className="text-muted-foreground">
            Analytics will appear once you have screens and content configured.
          </p>
        </div>
      )}
    </div>
  );
}
