import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation, Link } from "wouter";
import { Tv, CheckCircle2, AlertCircle, Loader2, Link2, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import type { Screen } from "@shared/schema";

interface PairResponse {
  success: boolean;
  screenId: number;
  deviceId: string;
}

interface SubscriptionStatus {
  status: string;
  screenLimit: number;
  currentScreenCount: number;
}

export default function PairPage() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [code, setCode] = useState("");
  const [selectedScreenId, setSelectedScreenId] = useState<string>("");
  const [isPaired, setIsPaired] = useState(false);
  const [pairedScreen, setPairedScreen] = useState<Screen | null>(null);

  const { data: screens, isLoading: screensLoading } = useQuery<Screen[]>({
    queryKey: ["/api/screens"],
  });

  const { data: subscription, isLoading: subscriptionLoading } = useQuery<SubscriptionStatus>({
    queryKey: ["/api/subscription/status"],
  });

  // Check if user can pair (has active subscription and available screens)
  const isSubscriptionActive = subscription?.status === 'active' || subscription?.status === 'trialing';
  const hasAvailableScreens = (subscription?.screenLimit || 0) > (screens?.length || 0);
  const canPair = isSubscriptionActive && (hasAvailableScreens || (screens && screens.length > 0));

  const pairMutation = useMutation({
    mutationFn: async (data: { code: string; screenId?: number }) => {
      const res = await apiRequest("POST", "/api/devices/pair", data);
      return res.json() as Promise<PairResponse>;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/screens"] });
      const screen = screens?.find(s => s.id === data.screenId);
      setPairedScreen(screen || null);
      setIsPaired(true);
      toast({
        title: "Device linked successfully",
        description: "Your TV is now connected to the screen.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Linking failed",
        description: error.message || "Could not link the device. Please check the code and try again.",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = code.replace(/\s/g, "").toUpperCase();
    if (trimmedCode.length !== 6) {
      toast({
        title: "Invalid code",
        description: "Please enter the 6-digit code shown on your TV.",
        variant: "destructive",
      });
      return;
    }
    pairMutation.mutate({
      code: trimmedCode,
      screenId: selectedScreenId && selectedScreenId !== "auto" ? parseInt(selectedScreenId) : undefined,
    });
  };

  const formatCode = (value: string) => {
    const cleaned = value.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    return cleaned.slice(0, 6);
  };

  // Loading state
  if (screensLoading || subscriptionLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-background to-muted">
        <Card className="w-full max-w-md">
          <CardContent className="pt-8 pb-6">
            <div className="text-center space-y-4">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-muted-foreground" />
              <p className="text-muted-foreground">Loading...</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Paywall - no subscription
  if (!isSubscriptionActive) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-background to-muted">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center pb-2">
            <div className="w-14 h-14 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center mx-auto mb-3">
              <CreditCard className="w-7 h-7 text-amber-600" />
            </div>
            <CardTitle className="text-2xl">Subscription Required</CardTitle>
            <CardDescription>
              You need an active subscription to pair TV devices
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center space-y-4">
            <p className="text-sm text-muted-foreground">
              Subscribe to start displaying content on your TVs. Each subscription includes screen slots for your devices.
            </p>
          </CardContent>
          <CardFooter className="flex flex-col gap-2">
            <Link href="/subscription" className="w-full">
              <Button className="w-full" data-testid="button-subscribe">
                <CreditCard className="w-4 h-4 mr-2" />
                Subscribe Now
              </Button>
            </Link>
            <Link href="/screens" className="w-full">
              <Button variant="outline" className="w-full" data-testid="button-back-screens">
                Back to Screens
              </Button>
            </Link>
          </CardFooter>
        </Card>
      </div>
    );
  }

  // Paywall - no available screens
  if (!hasAvailableScreens && (!screens || screens.length === 0)) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-background to-muted">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center pb-2">
            <div className="w-14 h-14 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center mx-auto mb-3">
              <Tv className="w-7 h-7 text-amber-600" />
            </div>
            <CardTitle className="text-2xl">Screen Limit Reached</CardTitle>
            <CardDescription>
              You've used all your available screen slots
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center space-y-4">
            <p className="text-sm text-muted-foreground">
              Your plan includes {subscription?.screenLimit || 0} screens and you're currently using all of them. Add more screens to your subscription to pair additional TVs.
            </p>
          </CardContent>
          <CardFooter className="flex flex-col gap-2">
            <Link href="/subscription" className="w-full">
              <Button className="w-full" data-testid="button-add-screens">
                Add More Screens
              </Button>
            </Link>
            <Link href="/screens" className="w-full">
              <Button variant="outline" className="w-full" data-testid="button-back-screens">
                Back to Screens
              </Button>
            </Link>
          </CardFooter>
        </Card>
      </div>
    );
  }

  if (isPaired) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-background to-muted">
        <Card className="w-full max-w-md">
          <CardContent className="pt-8 pb-6">
            <div className="text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8 text-green-600" />
              </div>
              <div>
                <h2 className="text-xl font-semibold">TV Linked Successfully</h2>
                <p className="text-muted-foreground mt-1">
                  Your TV is now connected to "{pairedScreen?.name || "your screen"}".
                </p>
              </div>
              <div className="pt-4 space-y-2">
                <Button 
                  onClick={() => navigate("/screens")} 
                  className="w-full"
                  data-testid="button-go-to-screens"
                >
                  Go to Screens
                </Button>
                <Button 
                  variant="outline" 
                  onClick={() => {
                    setIsPaired(false);
                    setCode("");
                    setSelectedScreenId("");
                  }}
                  className="w-full"
                  data-testid="button-link-another"
                >
                  Link Another TV
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-background to-muted">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center pb-2">
          <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center mx-auto mb-3">
            <Tv className="w-7 h-7 text-primary" />
          </div>
          <CardTitle className="text-2xl">Link Your TV</CardTitle>
          <CardDescription>
            Enter the 6-digit code shown on your TV screen
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="code">Pairing Code</Label>
              <Input
                id="code"
                type="text"
                placeholder="ABC123"
                value={code}
                onChange={(e) => setCode(formatCode(e.target.value))}
                className="text-center text-2xl font-mono tracking-widest h-14"
                maxLength={6}
                autoComplete="off"
                autoFocus
                data-testid="input-pairing-code"
              />
              <p className="text-xs text-muted-foreground text-center">
                The code is displayed on your TV during setup
              </p>
            </div>

            {screens && screens.length > 0 && (
              <div className="space-y-2">
                <Label htmlFor="screen">Assign to Screen (optional)</Label>
                <Select value={selectedScreenId} onValueChange={setSelectedScreenId}>
                  <SelectTrigger id="screen" data-testid="select-screen">
                    <SelectValue placeholder="Create new screen automatically" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">Create new screen automatically</SelectItem>
                    {screens.map((screen) => (
                      <SelectItem key={screen.id} value={screen.id.toString()}>
                        {screen.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Choose an existing screen or let us create one for you
                </p>
              </div>
            )}

            {pairMutation.isError && (
              <div className="flex items-center gap-2 p-3 rounded-md bg-destructive/10 text-destructive text-sm">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>
                  {(pairMutation.error as Error)?.message || "Failed to link device. Please check the code and try again."}
                </span>
              </div>
            )}

            <Button
              type="submit"
              className="w-full"
              size="lg"
              disabled={code.length !== 6 || pairMutation.isPending}
              data-testid="button-link-tv"
            >
              {pairMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Linking...
                </>
              ) : (
                <>
                  <Link2 className="w-4 h-4 mr-2" />
                  Link TV
                </>
              )}
            </Button>
          </form>

          <div className="mt-6 pt-6 border-t">
            <h3 className="font-medium text-sm mb-3">How to find the code:</h3>
            <ol className="text-sm text-muted-foreground space-y-2">
              <li className="flex gap-2">
                <span className="font-medium text-foreground">1.</span>
                Open the Reputly TV app on your TV
              </li>
              <li className="flex gap-2">
                <span className="font-medium text-foreground">2.</span>
                The 6-digit code will appear on screen
              </li>
              <li className="flex gap-2">
                <span className="font-medium text-foreground">3.</span>
                Enter the code above to link your TV
              </li>
            </ol>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
