import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Tv, ArrowRight, Check, Loader2, Copy, ExternalLink, CreditCard, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

interface SetupStep {
  number: number;
  title: string;
  description: string;
  isComplete: boolean;
}

interface SubscriptionStatus {
  status: string;
  screenLimit: number;
  stripeSubscriptionId: string | null;
}

interface DashboardStats {
  totalScreens: number;
}

export default function SetupPage() {
  const { user, isLoading: authLoading } = useAuth();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [screenName, setScreenName] = useState("");
  const [createdScreen, setCreatedScreen] = useState<{ id: number; token: string; name: string } | null>(null);
  const [currentStep, setCurrentStep] = useState(1);

  const { data: subscriptionData, isLoading: subLoading } = useQuery<SubscriptionStatus>({
    queryKey: ["/api/subscription/status"],
    enabled: !!user,
  });

  const { data: dashboardData, isLoading: dashLoading } = useQuery<DashboardStats>({
    queryKey: ["/api/dashboard"],
    enabled: !!user,
  });

  const isActive = subscriptionData?.status === "active" || subscriptionData?.status === "trialing";
  const screenLimit = subscriptionData?.screenLimit ?? 0;
  const usedScreens = dashboardData?.totalScreens ?? 0;
  const canAddScreen = isActive && usedScreens < screenLimit;

  const createScreenMutation = useMutation({
    mutationFn: async (name: string) => {
      const response = await apiRequest("POST", "/api/screens", { name });
      return response.json();
    },
    onSuccess: (data) => {
      setCreatedScreen(data);
      setCurrentStep(2);
      queryClient.invalidateQueries({ queryKey: ["/api/screens"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      toast({
        title: "Screen created",
        description: "Your screen is ready. Enter the code on your TV.",
      });
    },
    onError: (error: any) => {
      if (error.message?.includes("subscription")) {
        toast({
          title: "Subscription required",
          description: "Please subscribe to add more screens.",
          variant: "destructive",
        });
        navigate("/subscription");
      } else {
        toast({
          title: "Error",
          description: error.message || "Failed to create screen",
          variant: "destructive",
        });
      }
    },
  });

  const handleCreateScreen = () => {
    if (!screenName.trim()) {
      toast({
        title: "Name required",
        description: "Please enter a name for your screen",
        variant: "destructive",
      });
      return;
    }
    createScreenMutation.mutate(screenName.trim());
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({
      title: "Copied",
      description: "Code copied to clipboard",
    });
  };

  const playerUrl = createdScreen 
    ? `${window.location.origin}/p/${createdScreen.token}`
    : "";

  const dataLoading = authLoading || (user && (subLoading || dashLoading));

  if (dataLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-b from-background to-muted/20">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
              <Tv className="h-6 w-6 text-primary" />
            </div>
            <CardTitle className="text-2xl">Set Up Your Display</CardTitle>
            <CardDescription>
              Sign in or create an account to connect your screen
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button 
              className="w-full" 
              onClick={() => navigate("/login?redirect=/setup")}
              data-testid="button-signin-setup"
            >
              Sign In
            </Button>
            <Button 
              variant="outline" 
              className="w-full"
              onClick={() => navigate("/register?redirect=/setup")}
              data-testid="button-register-setup"
            >
              Create Account
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const steps: SetupStep[] = [
    {
      number: 1,
      title: "Create a Screen",
      description: "Give your display a name to identify it",
      isComplete: currentStep > 1,
    },
    {
      number: 2,
      title: "Enter the Code",
      description: "Enter the screen code shown on your TV",
      isComplete: currentStep > 2,
    },
    {
      number: 3,
      title: "Add Content",
      description: "Upload media and create your playlist",
      isComplete: false,
    },
  ];

  return (
    <div className="min-h-screen p-4 md:p-8 bg-gradient-to-b from-background to-muted/20">
      <div className="max-w-2xl mx-auto space-y-8">
        <div className="text-center space-y-2">
          <div className="mx-auto w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
            <Tv className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold" data-testid="heading-setup">Set Up Your Display</h1>
          <p className="text-muted-foreground max-w-md mx-auto">
            Follow these steps to connect your Fire TV or Android device to Reputly Display
          </p>
        </div>

        <div className="flex justify-center gap-4">
          {steps.map((step, index) => (
            <div key={step.number} className="flex items-center">
              <div 
                className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-medium ${
                  step.isComplete 
                    ? 'bg-primary text-primary-foreground' 
                    : currentStep === step.number
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground'
                }`}
              >
                {step.isComplete ? <Check className="h-5 w-5" /> : step.number}
              </div>
              {index < steps.length - 1 && (
                <div className={`w-12 h-0.5 mx-2 ${
                  step.isComplete ? 'bg-primary' : 'bg-muted'
                }`} />
              )}
            </div>
          ))}
        </div>

        {currentStep === 1 && (
          <Card>
            <CardHeader>
              <CardTitle>Step 1: Create a Screen</CardTitle>
              <CardDescription>
                Give your display a name so you can identify it later. This could be the location or purpose of the screen.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!isActive || screenLimit === 0 ? (
                <div className="text-center py-4">
                  <div className="mx-auto w-12 h-12 rounded-full bg-amber-500/10 flex items-center justify-center mb-4">
                    <AlertTriangle className="h-6 w-6 text-amber-500" />
                  </div>
                  <p className="font-medium mb-2">Subscription Required</p>
                  <p className="text-sm text-muted-foreground mb-4">
                    Subscribe to add screens and start displaying content on your devices.
                  </p>
                  <Button onClick={() => navigate("/subscription")} data-testid="button-subscribe-setup">
                    <CreditCard className="h-4 w-4 mr-2" />
                    Subscribe Now
                  </Button>
                </div>
              ) : usedScreens >= screenLimit ? (
                <div className="text-center py-4">
                  <div className="mx-auto w-12 h-12 rounded-full bg-amber-500/10 flex items-center justify-center mb-4">
                    <AlertTriangle className="h-6 w-6 text-amber-500" />
                  </div>
                  <p className="font-medium mb-2">Screen Limit Reached</p>
                  <p className="text-sm text-muted-foreground mb-4">
                    You've used all {screenLimit} screens in your plan. Upgrade to add more screens.
                  </p>
                  <Button onClick={() => navigate("/subscription")} data-testid="button-upgrade-setup">
                    Upgrade Plan
                  </Button>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="screen-name">Screen Name</Label>
                    <Input
                      id="screen-name"
                      placeholder="e.g., Lobby Display, Window Screen"
                      value={screenName}
                      onChange={(e) => setScreenName(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleCreateScreen()}
                      data-testid="input-screen-name"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {usedScreens} of {screenLimit} screens used
                  </p>
                  <Button 
                    className="w-full"
                    onClick={handleCreateScreen}
                    disabled={createScreenMutation.isPending}
                    data-testid="button-create-screen"
                  >
                    {createScreenMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : null}
                    Create Screen
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        )}

        {currentStep === 2 && createdScreen && (
          <Card>
            <CardHeader>
              <CardTitle>Step 2: Enter the Code on Your TV</CardTitle>
              <CardDescription>
                On your Fire TV or Android device, open the Reputly TV app and enter this code
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="text-center py-4">
                <div className="inline-flex items-center gap-2 bg-muted px-6 py-4 rounded-lg">
                  <span 
                    className="text-4xl font-mono font-bold tracking-widest"
                    data-testid="text-screen-code"
                  >
                    {createdScreen.token}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => copyToClipboard(createdScreen.token)}
                    data-testid="button-copy-code"
                  >
                    <Copy className="h-5 w-5" />
                  </Button>
                </div>
              </div>

              <div className="bg-muted/50 rounded-lg p-4 space-y-2">
                <p className="text-sm font-medium">Alternatively, open this URL on your device:</p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-xs bg-background p-2 rounded overflow-x-auto" data-testid="text-player-url">
                    {playerUrl}
                  </code>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => copyToClipboard(playerUrl)}
                    data-testid="button-copy-url"
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="flex gap-4">
                <Button 
                  variant="outline"
                  className="flex-1"
                  onClick={() => navigate(`/screens/${createdScreen.id}`)}
                  data-testid="button-manage-screen"
                >
                  <ExternalLink className="h-4 w-4 mr-2" />
                  Manage Screen
                </Button>
                <Button 
                  className="flex-1"
                  onClick={() => setCurrentStep(3)}
                  data-testid="button-next-step"
                >
                  Next: Add Content
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {currentStep === 3 && createdScreen && (
          <Card>
            <CardHeader>
              <CardTitle>Step 3: Add Your Content</CardTitle>
              <CardDescription>
                Upload images and videos to display on your screen
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-muted-foreground">
                Your screen "{createdScreen.name}" is ready! Now you can:
              </p>
              <ul className="space-y-2 text-sm">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-primary" />
                  Upload images and videos to your media library
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-primary" />
                  Add media to your screen's playlist
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-primary" />
                  Set up scheduling to control when content displays
                </li>
              </ul>

              <div className="flex gap-4 pt-4">
                <Button 
                  variant="outline"
                  className="flex-1"
                  onClick={() => navigate("/media")}
                  data-testid="button-go-media"
                >
                  Upload Media
                </Button>
                <Button 
                  className="flex-1"
                  onClick={() => navigate(`/screens/${createdScreen.id}`)}
                  data-testid="button-go-screen"
                >
                  Manage Playlist
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="text-center">
          <Button 
            variant="ghost" 
            onClick={() => navigate("/")}
            data-testid="button-back-dashboard"
          >
            Back to Dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}
