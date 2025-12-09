import { useQuery } from "@tanstack/react-query";
import { Monitor, ImageIcon, Clock, Activity, Wifi, CheckCircle2, Circle, ArrowRight, Upload, Tv, List } from "lucide-react";
import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import type { Screen, Media } from "@shared/schema";

interface DashboardStats {
  totalScreens: number;
  activeScreens: number;
  onlineScreens: number;
  totalMedia: number;
  screens: Screen[];
  media: Media[];
  hasScreenWithMedia: boolean;
}

interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  isComplete: boolean;
  link: string;
  icon: typeof Monitor;
}

function OnboardingChecklist({ 
  hasScreens, 
  hasMedia, 
  hasActiveScreen,
  isLoading 
}: { 
  hasScreens: boolean; 
  hasMedia: boolean; 
  hasActiveScreen: boolean;
  isLoading: boolean;
}) {
  const steps: OnboardingStep[] = [
    {
      id: "screen",
      title: "Create your first screen",
      description: "Set up a display to show your content",
      isComplete: hasScreens,
      link: "/screens",
      icon: Tv,
    },
    {
      id: "media",
      title: "Upload your content",
      description: "Add images or videos to your library",
      isComplete: hasMedia,
      link: "/media",
      icon: Upload,
    },
    {
      id: "playlist",
      title: "Add content to a screen",
      description: "Build your first playlist",
      isComplete: hasActiveScreen,
      link: "/screens",
      icon: List,
    },
  ];

  const completedCount = steps.filter(s => s.isComplete).length;
  const progressPercent = (completedCount / steps.length) * 100;
  const isComplete = completedCount === steps.length;

  if (isComplete) return null;

  return (
    <Card className="border-primary/20 bg-primary/5">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="text-lg font-semibold">Getting Started</CardTitle>
            <CardDescription className="mt-1">
              Complete these steps to start displaying content
            </CardDescription>
          </div>
          <div className="text-sm font-medium text-muted-foreground">
            {completedCount}/{steps.length}
          </div>
        </div>
        <Progress value={progressPercent} className="h-2 mt-3" />
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 w-full rounded-lg" />
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {steps.map((step) => (
              <Link key={step.id} href={step.link}>
                <div
                  className={`flex items-center gap-4 p-3 rounded-lg hover-elevate cursor-pointer ${
                    step.isComplete ? 'opacity-60' : ''
                  }`}
                  data-testid={`onboarding-step-${step.id}`}
                >
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                    step.isComplete ? 'bg-primary/10' : 'bg-muted'
                  }`}>
                    {step.isComplete ? (
                      <CheckCircle2 className="w-5 h-5 text-primary" />
                    ) : (
                      <step.icon className="w-5 h-5 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`font-medium ${step.isComplete ? 'line-through' : ''}`}>
                      {step.title}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {step.description}
                    </p>
                  </div>
                  {!step.isComplete && (
                    <ArrowRight className="w-4 h-4 text-muted-foreground" />
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function StatCard({
  title,
  value,
  icon: Icon,
  description,
  isLoading,
}: {
  title: string;
  value: number;
  icon: typeof Monitor;
  description: string;
  isLoading: boolean;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
        <Icon className="w-4 h-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-8 w-20" />
        ) : (
          <>
            <div className="text-3xl font-bold" data-testid={`stat-${title.toLowerCase().replace(/\s/g, '-')}`}>
              {value}
            </div>
            <p className="text-xs text-muted-foreground mt-1">{description}</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function RecentScreens({ screens, isLoading }: { screens: Screen[]; isLoading: boolean }) {
  return (
    <Card className="col-span-full lg:col-span-2">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-lg font-semibold">Recent Screens</CardTitle>
        <Link href="/screens">
          <Button variant="ghost" size="sm" data-testid="link-view-all-screens">
            View All
          </Button>
        </Link>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-4">
                <Skeleton className="w-10 h-10 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        ) : screens.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Monitor className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>No screens yet</p>
            <Link href="/screens">
              <Button variant="ghost" className="mt-2 text-primary" data-testid="link-add-first-screen">
                Add your first screen
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {screens.slice(0, 5).map((screen) => (
              <Link 
                key={screen.id} 
                href={`/screens/${screen.id}`}
                className="flex items-center gap-4 p-3 rounded-lg hover-elevate cursor-pointer"
              >
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                  screen.isActive ? 'bg-primary/10' : 'bg-muted'
                }`}>
                  <Monitor className={`w-5 h-5 ${
                    screen.isActive ? 'text-primary' : 'text-muted-foreground'
                  }`} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate" data-testid={`text-screen-name-${screen.id}`}>
                    {screen.name}
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`w-2 h-2 rounded-full ${
                      screen.isOnline ? 'bg-green-500' : 'bg-muted-foreground'
                    }`} />
                    <span className="text-xs text-muted-foreground">
                      {screen.isOnline ? 'Online' : 'Offline'}
                    </span>
                    <span className="text-xs text-muted-foreground font-mono">
                      {screen.token}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function RecentMedia({ media, isLoading }: { media: Media[]; isLoading: boolean }) {
  return (
    <Card className="col-span-full lg:col-span-1">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-lg font-semibold">Recent Media</CardTitle>
        <Link href="/media">
          <Button variant="ghost" size="sm" data-testid="link-view-all-media">
            View All
          </Button>
        </Link>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="grid grid-cols-2 gap-2">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="aspect-video rounded-lg" />
            ))}
          </div>
        ) : media.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <ImageIcon className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>No media yet</p>
            <Link href="/media">
              <Button variant="ghost" className="mt-2 text-primary" data-testid="link-upload-first-media">
                Upload your first media
              </Button>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {media.slice(0, 4).map((item) => (
              <div
                key={item.id}
                className="aspect-video rounded-lg overflow-hidden bg-muted relative group"
                data-testid={`media-thumbnail-${item.id}`}
              >
                {item.mimeType.startsWith("video/") ? (
                  <div className="w-full h-full flex items-center justify-center bg-muted">
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-8 h-8 rounded-full bg-background/80 flex items-center justify-center">
                        <div className="w-0 h-0 border-t-4 border-t-transparent border-l-6 border-l-foreground border-b-4 border-b-transparent ml-0.5" />
                      </div>
                    </div>
                    <span className="text-xs text-muted-foreground">Video</span>
                  </div>
                ) : (
                  <img
                    src={item.url}
                    alt={item.filenameOriginal}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const { data, isLoading } = useQuery<DashboardStats>({
    queryKey: ["/api/dashboard"],
  });

  const hasScreens = (data?.totalScreens ?? 0) > 0;
  const hasMedia = (data?.totalMedia ?? 0) > 0;
  const hasScreenWithMedia = data?.hasScreenWithMedia ?? false;
  const showOnboarding = !hasScreens || !hasMedia || !hasScreenWithMedia;

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="heading-dashboard">Dashboard</h1>
        <p className="text-muted-foreground mt-1">
          Overview of your digital signage system
        </p>
      </div>

      {showOnboarding && (
        <OnboardingChecklist
          hasScreens={hasScreens}
          hasMedia={hasMedia}
          hasActiveScreen={hasScreenWithMedia}
          isLoading={isLoading}
        />
      )}

      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Screens"
          value={data?.totalScreens ?? 0}
          icon={Monitor}
          description="Registered displays"
          isLoading={isLoading}
        />
        <StatCard
          title="Online Now"
          value={data?.onlineScreens ?? 0}
          icon={Wifi}
          description="Connected screens"
          isLoading={isLoading}
        />
        <StatCard
          title="Active Screens"
          value={data?.activeScreens ?? 0}
          icon={Activity}
          description="Currently enabled"
          isLoading={isLoading}
        />
        <StatCard
          title="Media Items"
          value={data?.totalMedia ?? 0}
          icon={ImageIcon}
          description="Images and videos"
          isLoading={isLoading}
        />
      </div>

      <div className="grid gap-6 grid-cols-1 lg:grid-cols-3">
        <RecentScreens screens={data?.screens ?? []} isLoading={isLoading} />
        <RecentMedia media={data?.media ?? []} isLoading={isLoading} />
      </div>
    </div>
  );
}
