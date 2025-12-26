import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { CheckCircle2, Loader2, ArrowRight, Monitor } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";

export default function SubscriptionSuccessPage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [isVerifying, setIsVerifying] = useState(true);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    const verifySubscription = async () => {
      const urlParams = new URLSearchParams(window.location.search);
      const sessionId = urlParams.get("session_id");

      if (!sessionId) {
        toast({
          title: "Error",
          description: "No session ID found. Please contact support if you were charged.",
          variant: "destructive",
        });
        setIsVerifying(false);
        return;
      }

      try {
        const response = await fetch(`/api/subscription/verify-session?session_id=${sessionId}`, {
          credentials: "include",
        });

        if (response.ok) {
          setVerified(true);
          queryClient.invalidateQueries({ queryKey: ["/api/subscription/status"] });
          queryClient.invalidateQueries({ queryKey: ["/api/user"] });
          toast({
            title: "Success!",
            description: "Your subscription is now active.",
          });
        } else {
          const data = await response.json();
          toast({
            title: "Verification Issue",
            description: data.message || "Could not verify subscription. It may take a moment to activate.",
            variant: "destructive",
          });
        }
      } catch (error) {
        toast({
          title: "Error",
          description: "Failed to verify subscription. Please check your subscription page.",
          variant: "destructive",
        });
      } finally {
        setIsVerifying(false);
      }
    };

    verifySubscription();
  }, [toast]);

  return (
    <div className="container max-w-lg py-16">
      <Card className="text-center">
        <CardHeader className="pb-4">
          {isVerifying ? (
            <Loader2 className="h-16 w-16 mx-auto text-primary animate-spin" />
          ) : verified ? (
            <CheckCircle2 className="h-16 w-16 mx-auto text-green-500" />
          ) : (
            <CheckCircle2 className="h-16 w-16 mx-auto text-muted-foreground" />
          )}
          <CardTitle className="text-2xl mt-4" data-testid="heading-subscription-success">
            {isVerifying
              ? "Activating Your Subscription..."
              : verified
              ? "Welcome to Reputly Display!"
              : "Subscription Processing"}
          </CardTitle>
          <CardDescription className="text-base">
            {isVerifying
              ? "Please wait while we confirm your payment."
              : verified
              ? "Your subscription is now active. Create your first screen to start displaying content."
              : "Your subscription may take a moment to activate. Check your subscription page for status."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!isVerifying && verified && (
            <Button
              onClick={() => setLocation("/screens")}
              className="w-full"
              data-testid="button-create-first-screen"
            >
              <Monitor className="mr-2 h-4 w-4" />
              Create Your First Screen
            </Button>
          )}
          {!isVerifying && (
            <Button
              variant={verified ? "outline" : "default"}
              onClick={() => setLocation("/dashboard")}
              className="w-full"
              data-testid="button-go-to-dashboard"
            >
              Go to Dashboard
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
