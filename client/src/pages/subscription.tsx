import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { CreditCard, Check, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface SubscriptionStatus {
  status: string;
  screenLimit: number;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  subscription: any;
}

interface Product {
  id: string;
  name: string;
  description: string;
  prices: {
    id: string;
    unit_amount: number;
    currency: string;
    recurring: {
      interval: string;
    };
  }[];
}

export default function SubscriptionPage() {
  const { toast } = useToast();
  const [selectedBilling, setSelectedBilling] = useState<"monthly" | "yearly">("monthly");

  const { data: subscriptionData, isLoading: statusLoading } = useQuery<SubscriptionStatus>({
    queryKey: ["/api/subscription/status"],
  });

  const { data: productsData, isLoading: productsLoading } = useQuery<{ products: Product[] }>({
    queryKey: ["/api/subscription/products"],
  });

  const checkoutMutation = useMutation({
    mutationFn: async (priceId: string) => {
      const response = await apiRequest("POST", "/api/subscription/checkout", {
        priceId,
        quantity: 1,
      });
      return response.json();
    },
    onSuccess: (data) => {
      if (data.url) {
        window.location.href = data.url;
      }
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create checkout session. Please try again.",
        variant: "destructive",
      });
    },
  });

  const portalMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/subscription/portal", {});
      return response.json();
    },
    onSuccess: (data) => {
      if (data.url) {
        window.location.href = data.url;
      }
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to open billing portal. Please try again.",
        variant: "destructive",
      });
    },
  });

  if (statusLoading || productsLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const product = productsData?.products?.[0];
  const monthlyPrice = product?.prices?.find(p => p.recurring?.interval === "month");
  const yearlyPrice = product?.prices?.find(p => p.recurring?.interval === "year");

  const isActive = subscriptionData?.status === "active" || subscriptionData?.status === "trialing";
  const hasSubscription = !!subscriptionData?.stripeSubscriptionId;

  const handleSubscribe = () => {
    const priceId = selectedBilling === "monthly" ? monthlyPrice?.id : yearlyPrice?.id;
    if (priceId) {
      checkoutMutation.mutate(priceId);
    }
  };

  return (
    <div className="container max-w-4xl py-8 space-y-8">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold" data-testid="heading-subscription">Subscription</h1>
        <p className="text-muted-foreground">
          Manage your Reputly Display subscription
        </p>
      </div>

      {hasSubscription && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="h-5 w-5" />
                  Current Subscription
                </CardTitle>
                <CardDescription className="mt-1">
                  Your subscription status and limits
                </CardDescription>
              </div>
              <Badge
                variant={isActive ? "default" : "secondary"}
                className={isActive ? "bg-green-500 hover:bg-green-500" : ""}
                data-testid="badge-subscription-status"
              >
                {subscriptionData?.status || "Inactive"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-lg bg-muted/50">
                <div className="text-sm text-muted-foreground">Screen Limit</div>
                <div className="text-2xl font-bold" data-testid="text-screen-limit">
                  {subscriptionData?.screenLimit || 0}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-muted/50">
                <div className="text-sm text-muted-foreground">Status</div>
                <div className="text-2xl font-bold capitalize">
                  {subscriptionData?.status || "No Subscription"}
                </div>
              </div>
            </div>
          </CardContent>
          <CardFooter>
            <Button
              variant="outline"
              onClick={() => portalMutation.mutate()}
              disabled={portalMutation.isPending}
              data-testid="button-manage-subscription"
            >
              {portalMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <ExternalLink className="h-4 w-4 mr-2" />
              )}
              Manage Subscription
            </Button>
          </CardFooter>
        </Card>
      )}

      {!isActive && product && (
        <Card>
          <CardHeader className="text-center">
            <CardTitle className="text-2xl">Screen Subscription</CardTitle>
            <CardDescription>
              Subscribe to add screens to your digital signage network
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex justify-center gap-2">
              <Button
                variant={selectedBilling === "monthly" ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedBilling("monthly")}
                data-testid="button-billing-monthly"
              >
                Monthly
              </Button>
              <Button
                variant={selectedBilling === "yearly" ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedBilling("yearly")}
                data-testid="button-billing-yearly"
              >
                Yearly
                <Badge variant="secondary" className="ml-2 text-xs">Save 17%</Badge>
              </Button>
            </div>

            <div className="text-center">
              <div className="text-4xl font-bold" data-testid="text-price">
                ${selectedBilling === "monthly"
                  ? (monthlyPrice?.unit_amount || 500) / 100
                  : (yearlyPrice?.unit_amount || 5000) / 100}
              </div>
              <div className="text-muted-foreground">
                per screen / {selectedBilling === "monthly" ? "month" : "year"}
              </div>
            </div>

            <ul className="space-y-3">
              {[
                "Unlimited media uploads",
                "Time-based scheduling",
                "Real-time screen monitoring",
                "Analytics and reporting",
                "Android TV app included",
                "Priority support",
              ].map((feature) => (
                <li key={feature} className="flex items-center gap-2">
                  <Check className="h-5 w-5 text-green-500 flex-shrink-0" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            <Button
              className="w-full"
              size="lg"
              onClick={handleSubscribe}
              disabled={checkoutMutation.isPending}
              data-testid="button-subscribe"
            >
              {checkoutMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Subscribe Now
            </Button>
          </CardContent>
        </Card>
      )}

      {isActive && (
        <Card className="bg-primary/5 border-primary/20">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                <Check className="h-5 w-5 text-primary" />
              </div>
              <div>
                <div className="font-medium">Your subscription is active</div>
                <div className="text-sm text-muted-foreground">
                  You can manage your subscription, add screens, or cancel anytime.
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
