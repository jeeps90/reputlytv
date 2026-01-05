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
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden" style={{ fontFamily: "'Inter', sans-serif", backgroundColor: "#fdfdfd" }}>
      {/* Background effects matching landing page */}
      <div className="fixed inset-0 bg-gradient-to-br from-white to-blue-50/30 -z-30" />
      <div className="fixed w-[600px] h-[600px] rounded-full bg-blue-400/10 blur-[80px] -top-[200px] -left-[200px] -z-20" />
      <div className="fixed w-[600px] h-[600px] rounded-full bg-purple-400/10 blur-[80px] -bottom-[200px] -right-[200px] -z-20" />

      <Card className="w-full max-w-md shadow-2xl border-0 bg-white/80 backdrop-blur-md">
        <CardHeader className="text-center space-y-4 pb-2">
          <div className="flex justify-center">
            {isVerifying ? (
              <div className="flex items-center justify-center w-16 h-16 bg-blue-600 rounded-2xl shadow-lg shadow-blue-500/20">
                <Loader2 className="h-8 w-8 text-white animate-spin" />
              </div>
            ) : verified ? (
              <div className="flex items-center justify-center w-16 h-16 bg-green-500 rounded-2xl shadow-lg shadow-green-500/20">
                <CheckCircle2 className="h-8 w-8 text-white" />
              </div>
            ) : (
              <div className="flex items-center justify-center w-16 h-16 bg-gray-400 rounded-2xl shadow-lg shadow-gray-400/20">
                <CheckCircle2 className="h-8 w-8 text-white" />
              </div>
            )}
          </div>
          <div>
            <CardTitle className="text-3xl font-black text-gray-900 tracking-tight" data-testid="heading-subscription-success">
              {isVerifying
                ? "Activating Your Subscription..."
                : verified
                ? "Welcome to ExiBit!"
                : "Subscription Processing"}
            </CardTitle>
            <CardDescription className="mt-2 text-gray-500 font-medium text-base">
              {isVerifying
                ? "Please wait while we confirm your payment."
                : verified
                ? "Your subscription is now active. Create your first screen to start displaying content."
                : "Your subscription may take a moment to activate. Check your subscription page for status."}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="pt-6 space-y-4">
          {!isVerifying && verified && (
            <Button
              onClick={() => setLocation("/app/screens")}
              className="w-full h-14 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-lg shadow-xl shadow-blue-500/20 transition-all active:scale-[0.98]"
              data-testid="button-create-first-screen"
            >
              <Monitor className="mr-2 h-5 w-5" />
              Create Your First Screen
            </Button>
          )}
          {!isVerifying && (
            <Button
              variant={verified ? "outline" : "default"}
              onClick={() => setLocation("/app/dashboard")}
              className={`w-full h-14 rounded-2xl font-bold text-lg transition-all active:scale-[0.98] ${
                !verified 
                  ? "bg-blue-600 hover:bg-blue-700 text-white shadow-xl shadow-blue-500/20" 
                  : "border-2 border-gray-200 hover:bg-gray-50"
              }`}
              data-testid="button-go-to-dashboard"
            >
              Go to Dashboard
              <ArrowRight className="ml-2 h-5 w-5" />
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
