import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { CreditCard, Check, ExternalLink, Loader2, Plus, Info, Sparkles, Monitor } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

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

  const { data: screensData } = useQuery<any[]>({
    queryKey: ["/api/screens"],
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

  const addScreenMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/subscription/add-screen", {});
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Screen Added",
        description: data.message,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/subscription/status"] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to add screen. Please try again.",
        variant: "destructive",
      });
    },
  });

  const switchBillingMutation = useMutation({
    mutationFn: async (newPriceId: string) => {
      const response = await apiRequest("POST", "/api/subscription/switch-billing", {
        newPriceId,
      });
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Billing Updated",
        description: data.message,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/subscription/status"] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to switch billing. Please try again.",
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

  // Calculate prices from Stripe data (in cents, convert to dollars)
  // Prices come from Stripe - use 0 as safe default for rendering
  const monthlyPriceAmount = monthlyPrice?.unit_amount ? monthlyPrice.unit_amount / 100 : 0;
  const yearlyPriceAmount = yearlyPrice?.unit_amount ? yearlyPrice.unit_amount / 100 : 0;
  const yearlyMonthlyEquivalent = yearlyPriceAmount ? yearlyPriceAmount / 12 : 0;
  
  // Check if we have valid pricing data from Stripe (both monthly and annual required for full functionality)
  const hasMonthlyPricing = monthlyPriceAmount > 0;
  const hasAnnualPricing = yearlyPriceAmount > 0;
  const hasPricingData = hasMonthlyPricing; // At minimum need monthly for core functionality
  const hasFullPricingData = hasMonthlyPricing && hasAnnualPricing; // Both needed for annual upsell
  
  // Calculate discount percentage (only if both prices exist and are non-zero)
  const discountPercent = hasFullPricingData
    ? Math.round(((monthlyPriceAmount * 12 - yearlyPriceAmount) / (monthlyPriceAmount * 12)) * 100)
    : 0;
  
  // Helper to format price safely - only returns formatted string if positive
  const formatPrice = (amount: number): string => amount.toFixed(2);

  const isActive = subscriptionData?.status === "active" || subscriptionData?.status === "trialing";
  const hasSubscription = !!subscriptionData?.stripeSubscriptionId;
  const screenLimit = subscriptionData?.screenLimit || 0;
  const screensUsed = screensData?.length || 0;

  // Detect current billing interval from subscription
  const currentInterval = subscriptionData?.subscription?._raw_data?.items?.data?.[0]?.price?.recurring?.interval;
  const isAnnualBilling = currentInterval === "year";

  const handleSubscribe = () => {
    const priceId = selectedBilling === "monthly" ? monthlyPrice?.id : yearlyPrice?.id;
    if (priceId) {
      checkoutMutation.mutate(priceId);
    }
  };

  const handleSwitchToAnnual = () => {
    if (yearlyPrice?.id) {
      switchBillingMutation.mutate(yearlyPrice.id);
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

      {/* Active subscription management */}
      {hasSubscription && isActive && (
        <>
          {/* Your Subscription Card */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <CreditCard className="h-5 w-5" />
                    Your Subscription
                  </CardTitle>
                  <CardDescription className="mt-1">
                    Manage your screens and billing
                  </CardDescription>
                </div>
                <Badge
                  variant="default"
                  className="bg-green-500 hover:bg-green-500"
                  data-testid="badge-subscription-status"
                >
                  Active
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Screens Section */}
              <div className="p-4 rounded-lg bg-muted/50 space-y-3">
                <div className="flex items-center gap-2">
                  <Monitor className="h-5 w-5 text-muted-foreground" />
                  <span className="font-medium">Screens</span>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Info className="h-4 w-4 text-muted-foreground cursor-help" />
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs">
                      <p>A screen represents one TV, monitor, or display device running Reputly Display.</p>
                    </TooltipContent>
                  </Tooltip>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold" data-testid="text-screen-count">{screenLimit}</span>
                  <span className="text-muted-foreground">screen{screenLimit !== 1 ? 's' : ''} included</span>
                </div>
                <div className="text-sm text-muted-foreground">
                  {screensUsed} of {screenLimit} in use
                </div>
                {hasPricingData && (
                  <div className="pt-2 border-t border-border/50">
                    <div className="text-sm">
                      <span className="font-medium">${formatPrice(isAnnualBilling ? yearlyMonthlyEquivalent : monthlyPriceAmount)}</span>
                      <span className="text-muted-foreground"> / screen / month</span>
                      {isAnnualBilling && (
                        <Badge variant="secondary" className="ml-2 text-xs">Billed annually</Badge>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Add Screens Action */}
              <div className="p-4 rounded-lg border border-dashed border-border space-y-3">
                <div className="font-medium">Add more screens</div>
                <p className="text-sm text-muted-foreground">
                  Add as many screens as you need. You're charged per screen.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button
                    onClick={() => addScreenMutation.mutate()}
                    disabled={addScreenMutation.isPending || !hasPricingData}
                    data-testid="button-add-screen"
                  >
                    {addScreenMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <Plus className="h-4 w-4 mr-2" />
                    )}
                    {hasPricingData 
                      ? `Add Screen ($${formatPrice(isAnnualBilling ? yearlyMonthlyEquivalent : monthlyPriceAmount)}/mo)`
                      : "Add Screen"
                    }
                  </Button>
                  {!isAnnualBilling && discountPercent > 0 && hasFullPricingData && (
                    <Button
                      variant="outline"
                      onClick={handleSwitchToAnnual}
                      disabled={switchBillingMutation.isPending}
                      data-testid="button-switch-annual"
                    >
                      {switchBillingMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      ) : (
                        <Sparkles className="h-4 w-4 mr-2" />
                      )}
                      Switch to Annual & Save {discountPercent}%
                    </Button>
                  )}
                </div>
              </div>

              {/* Annual Billing Upsell (only show if on monthly, discount exists, and full pricing available) */}
              {!isAnnualBilling && discountPercent > 0 && hasFullPricingData && (
                <div className="p-4 rounded-lg bg-green-500/10 border border-green-500/20 space-y-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-green-600" />
                    <span className="font-medium text-green-700 dark:text-green-400">
                      Save {discountPercent}% with Annual Billing
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Pay yearly and get {discountPercent}% off every screen.
                  </p>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <div className="text-muted-foreground">Monthly</div>
                      <div className="font-medium">${formatPrice(monthlyPriceAmount)} / screen / month</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Annual</div>
                      <div className="font-medium text-green-600 dark:text-green-400">
                        ${formatPrice(yearlyPriceAmount)} / screen / year
                      </div>
                      <div className="text-xs text-muted-foreground">
                        (equivalent to ${formatPrice(yearlyMonthlyEquivalent)}/month)
                      </div>
                    </div>
                  </div>
                </div>
              )}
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
                Manage Billing
              </Button>
            </CardFooter>
          </Card>

          {/* Active subscription confirmation */}
          <Card className="bg-primary/5 border-primary/20">
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <Check className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <div className="font-medium">Your subscription is active</div>
                  <div className="text-sm text-muted-foreground">
                    You have {screenLimit} screen{screenLimit !== 1 ? 's' : ''} on your plan. Add more anytime.
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {/* Pricing unavailable error state */}
      {!isActive && product && !hasPricingData && (
        <Card className="border-orange-500/20 bg-orange-500/5">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-orange-500/10 flex items-center justify-center">
                <Info className="h-5 w-5 text-orange-600" />
              </div>
              <div>
                <div className="font-medium">Pricing temporarily unavailable</div>
                <div className="text-sm text-muted-foreground">
                  Unable to load pricing information. Please refresh the page or try again later.
                </div>
              </div>
            </div>
            <div className="mt-4">
              <Button
                variant="outline"
                onClick={() => window.location.reload()}
              >
                Refresh Page
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Inactive subscription - show pricing (only if pricing data available) */}
      {!isActive && product && hasPricingData && (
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
                {discountPercent > 0 && (
                  <Badge variant="secondary" className="ml-2 text-xs">Save {discountPercent}%</Badge>
                )}
              </Button>
            </div>

            <div className="text-center space-y-1">
              <div className="text-4xl font-bold" data-testid="text-price">
                ${formatPrice(selectedBilling === "monthly" ? monthlyPriceAmount : yearlyPriceAmount)}
              </div>
              <div className="text-muted-foreground">
                per screen / {selectedBilling === "monthly" ? "month" : "year"}
              </div>
              {selectedBilling === "yearly" && yearlyMonthlyEquivalent > 0 && (
                <div className="text-sm text-green-600 dark:text-green-400">
                  Equivalent to ${formatPrice(yearlyMonthlyEquivalent)}/month per screen
                </div>
              )}
            </div>

            <div className="p-3 rounded-lg bg-muted/50 text-sm text-center">
              <span className="font-medium">Your first screen is included.</span>
              <span className="text-muted-foreground"> Additional screens cost ${formatPrice(monthlyPriceAmount)}/month each.</span>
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

      {/* Has subscription but inactive */}
      {hasSubscription && !isActive && (
        <Card className="border-yellow-500/20 bg-yellow-500/5">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-yellow-500/10 flex items-center justify-center">
                <CreditCard className="h-5 w-5 text-yellow-600" />
              </div>
              <div>
                <div className="font-medium">Subscription needs attention</div>
                <div className="text-sm text-muted-foreground">
                  Your subscription status is: {subscriptionData?.status}. Please update your billing.
                </div>
              </div>
            </div>
            <div className="mt-4">
              <Button
                variant="outline"
                onClick={() => portalMutation.mutate()}
                disabled={portalMutation.isPending}
              >
                {portalMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <ExternalLink className="h-4 w-4 mr-2" />
                )}
                Update Billing
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
