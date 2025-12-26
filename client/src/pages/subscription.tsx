import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { CreditCard, Check, ExternalLink, Loader2, Plus, Info, Sparkles, Monitor, Minus, AlertTriangle } from "lucide-react";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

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

type WizardStep = "quantity" | "billing" | "confirm";

export default function SubscriptionPage() {
  const { toast } = useToast();
  const [selectedBilling, setSelectedBilling] = useState<"monthly" | "yearly">("monthly");
  const [displayBilling, setDisplayBilling] = useState<"monthly" | "yearly">("monthly");
  
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<WizardStep>("quantity");
  const [screensToAdd, setScreensToAdd] = useState(1);
  const [wizardBilling, setWizardBilling] = useState<"monthly" | "yearly">("monthly");
  const [confirmChecked, setConfirmChecked] = useState(false);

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

  const addScreensMutation = useMutation({
    mutationFn: async ({ quantity, newPriceId }: { quantity: number; newPriceId?: string }) => {
      const response = await apiRequest("POST", "/api/subscription/add-screens", {
        quantity,
        newPriceId,
      });
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Screens Added",
        description: data.message,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/subscription/status"] });
      resetWizard();
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to add screens. Please try again.",
        variant: "destructive",
      });
    },
  });

  const resetWizard = () => {
    setWizardOpen(false);
    setWizardStep("quantity");
    setScreensToAdd(1);
    setConfirmChecked(false);
  };

  const openWizard = () => {
    setWizardBilling(isAnnualBilling ? "yearly" : "monthly");
    setScreensToAdd(1);
    setConfirmChecked(false);
    setWizardStep("quantity");
    setWizardOpen(true);
  };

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

  const monthlyPriceAmount = monthlyPrice?.unit_amount ? monthlyPrice.unit_amount / 100 : 0;
  const yearlyPriceAmount = yearlyPrice?.unit_amount ? yearlyPrice.unit_amount / 100 : 0;
  const yearlyMonthlyEquivalent = yearlyPriceAmount ? yearlyPriceAmount / 12 : 0;
  
  const hasMonthlyPricing = monthlyPriceAmount > 0;
  const hasAnnualPricing = yearlyPriceAmount > 0;
  const hasPricingData = hasMonthlyPricing;
  const hasFullPricingData = hasMonthlyPricing && hasAnnualPricing;
  
  const discountPercent = hasFullPricingData
    ? Math.round(((monthlyPriceAmount * 12 - yearlyPriceAmount) / (monthlyPriceAmount * 12)) * 100)
    : 0;
  
  const formatPrice = (amount: number): string => amount.toFixed(2);

  const isActive = subscriptionData?.status === "active" || subscriptionData?.status === "trialing";
  const hasSubscription = !!subscriptionData?.stripeSubscriptionId;
  const screenLimit = subscriptionData?.screenLimit || 0;
  const screensUsed = screensData?.length || 0;

  const currentInterval = subscriptionData?.subscription?._raw_data?.items?.data?.[0]?.price?.recurring?.interval;
  const isAnnualBilling = currentInterval === "year";

  const handleSubscribe = () => {
    const priceId = selectedBilling === "monthly" ? monthlyPrice?.id : yearlyPrice?.id;
    if (priceId) {
      checkoutMutation.mutate(priceId);
    }
  };

  const handleConfirmAddScreens = () => {
    if (!confirmChecked) return;
    
    const needsBillingChange = (wizardBilling === "yearly" && !isAnnualBilling) || 
                                (wizardBilling === "monthly" && isAnnualBilling);
    const newPriceId = needsBillingChange 
      ? (wizardBilling === "yearly" ? yearlyPrice?.id : monthlyPrice?.id)
      : undefined;
    
    addScreensMutation.mutate({ quantity: screensToAdd, newPriceId });
  };

  const wizardMonthlyTotal = screensToAdd * monthlyPriceAmount;
  const wizardYearlyTotal = screensToAdd * yearlyPriceAmount;
  const wizardYearlyMonthlyEquiv = wizardYearlyTotal / 12;
  const wizardSavings = (wizardMonthlyTotal * 12) - wizardYearlyTotal;

  const isLargeChange = screensToAdd > 5;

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
          {/* Billing Toggle for Display */}
          {hasFullPricingData && (
            <div className="flex items-center justify-center gap-4">
              <span className={`text-sm font-medium ${displayBilling === "monthly" ? "text-foreground" : "text-muted-foreground"}`}>
                Monthly
              </span>
              <Switch
                checked={displayBilling === "yearly"}
                onCheckedChange={(checked) => setDisplayBilling(checked ? "yearly" : "monthly")}
                data-testid="toggle-display-billing"
              />
              <span className={`text-sm font-medium ${displayBilling === "yearly" ? "text-foreground" : "text-muted-foreground"}`}>
                Annual
                {discountPercent > 0 && (
                  <Badge variant="secondary" className="ml-2 text-xs">Save {discountPercent}%</Badge>
                )}
              </span>
            </div>
          )}

          {/* Dynamic Pricing Table */}
          {hasPricingData && (
            <Card>
              <CardHeader className="text-center">
                <CardTitle>Per-Screen Pricing</CardTitle>
                <CardDescription>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-flex items-center gap-1 cursor-help">
                        What is a screen?
                        <Info className="h-3 w-3" />
                      </span>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs">
                      <p>A screen represents one TV or display device running Reputly Display.</p>
                    </TooltipContent>
                  </Tooltip>
                </CardDescription>
              </CardHeader>
              <CardContent className="text-center space-y-4">
                <div className="text-4xl font-bold" data-testid="text-display-price">
                  ${formatPrice(displayBilling === "monthly" ? monthlyPriceAmount : yearlyPriceAmount)}
                </div>
                <div className="text-muted-foreground">
                  per screen / {displayBilling === "monthly" ? "month" : "year"}
                </div>
                {displayBilling === "monthly" ? (
                  <div className="text-sm text-muted-foreground">
                    Billed monthly, cancel anytime
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Badge className="bg-green-500 hover:bg-green-500">Best value</Badge>
                    <div className="text-sm text-green-600 dark:text-green-400">
                      Save {discountPercent}% (equivalent to ${formatPrice(yearlyMonthlyEquivalent)}/month)
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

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
                <Button
                  onClick={openWizard}
                  disabled={!hasPricingData}
                  data-testid="button-add-screens"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add Screens
                </Button>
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
                Manage Billing
              </Button>
            </CardFooter>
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

      {/* Inactive subscription - show pricing */}
      {!isActive && product && hasPricingData && (
        <Card>
          <CardHeader className="text-center">
            <CardTitle className="text-2xl">Screen Subscription</CardTitle>
            <CardDescription>
              Subscribe to add screens to your digital signage network
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Billing Toggle */}
            {hasFullPricingData && (
              <div className="flex items-center justify-center gap-4">
                <span className={`text-sm font-medium ${selectedBilling === "monthly" ? "text-foreground" : "text-muted-foreground"}`}>
                  Monthly
                </span>
                <Switch
                  checked={selectedBilling === "yearly"}
                  onCheckedChange={(checked) => setSelectedBilling(checked ? "yearly" : "monthly")}
                  data-testid="toggle-selected-billing"
                />
                <span className={`text-sm font-medium ${selectedBilling === "yearly" ? "text-foreground" : "text-muted-foreground"}`}>
                  Annual
                  {discountPercent > 0 && (
                    <Badge variant="secondary" className="ml-2 text-xs">Save {discountPercent}%</Badge>
                  )}
                </span>
              </div>
            )}

            <div className="text-center space-y-2">
              <div className="text-4xl font-bold" data-testid="text-price">
                ${formatPrice(selectedBilling === "monthly" ? monthlyPriceAmount : yearlyPriceAmount)}
              </div>
              <div className="text-muted-foreground">
                per screen / {selectedBilling === "monthly" ? "month" : "year"}
              </div>
              {selectedBilling === "monthly" ? (
                <div className="text-sm text-muted-foreground">
                  Billed monthly, cancel anytime
                </div>
              ) : (
                <div className="space-y-1">
                  <Badge className="bg-green-500 hover:bg-green-500">Best value</Badge>
                  <div className="text-sm text-green-600 dark:text-green-400">
                    Save {discountPercent}% (equivalent to ${formatPrice(yearlyMonthlyEquivalent)}/month)
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 rounded-lg bg-muted/50 text-sm text-center">
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex items-center gap-1 cursor-help">
                    What is a screen?
                    <Info className="h-3 w-3" />
                  </span>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  <p>A screen represents one TV or display device running Reputly Display.</p>
                </TooltipContent>
              </Tooltip>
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

      {/* Add Screens Wizard Dialog */}
      <Dialog open={wizardOpen} onOpenChange={(open) => !open && resetWizard()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {wizardStep === "quantity" && "Add Screens"}
              {wizardStep === "billing" && "Choose Billing Frequency"}
              {wizardStep === "confirm" && "Confirm Screen Upgrade"}
            </DialogTitle>
            <DialogDescription>
              {wizardStep === "quantity" && "How many screens do you want to add?"}
              {wizardStep === "billing" && "Select your preferred billing cycle"}
              {wizardStep === "confirm" && "Review and confirm your upgrade"}
            </DialogDescription>
          </DialogHeader>

          {/* Step 1: Quantity */}
          {wizardStep === "quantity" && (
            <div className="space-y-6 py-4">
              <div className="flex items-center justify-center gap-4">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setScreensToAdd(Math.max(1, screensToAdd - 1))}
                  disabled={screensToAdd <= 1}
                  data-testid="button-decrease-screens"
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <div className="text-center min-w-[100px]">
                  <div className="text-4xl font-bold" data-testid="text-screens-to-add">{screensToAdd}</div>
                  <div className="text-sm text-muted-foreground">screen{screensToAdd !== 1 ? 's' : ''}</div>
                </div>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setScreensToAdd(Math.min(50, screensToAdd + 1))}
                  disabled={screensToAdd >= 50}
                  data-testid="button-increase-screens"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>

              <div className="p-4 rounded-lg bg-muted/50 space-y-2">
                <div className="text-sm font-medium">Live Summary</div>
                {hasMonthlyPricing && (
                  <div className="flex justify-between text-sm">
                    <span>Monthly:</span>
                    <span>{screensToAdd} x ${formatPrice(monthlyPriceAmount)} = <span className="font-medium">${formatPrice(wizardMonthlyTotal)}/month</span></span>
                  </div>
                )}
                {hasAnnualPricing && (
                  <div className="flex justify-between text-sm">
                    <span>Annual:</span>
                    <span>{screensToAdd} x ${formatPrice(yearlyPriceAmount)} = <span className="font-medium">${formatPrice(wizardYearlyTotal)}/year</span></span>
                  </div>
                )}
              </div>

              <div className="text-center text-sm text-muted-foreground">
                You are adding <span className="font-medium text-foreground">{screensToAdd} screen{screensToAdd !== 1 ? 's' : ''}</span>.
              </div>

              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={resetWizard}>
                  Cancel
                </Button>
                <Button onClick={() => setWizardStep("billing")} data-testid="button-wizard-next-quantity">
                  Next
                </Button>
              </div>
            </div>
          )}

          {/* Step 2: Billing Frequency */}
          {wizardStep === "billing" && hasFullPricingData && (
            <div className="space-y-6 py-4">
              <div className="grid grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setWizardBilling("monthly")}
                  className={`p-4 rounded-lg border-2 text-left transition-colors ${
                    wizardBilling === "monthly" 
                      ? "border-primary bg-primary/5" 
                      : "border-border hover-elevate"
                  }`}
                  data-testid="button-wizard-monthly"
                >
                  <div className="font-medium">Monthly</div>
                  <div className="text-2xl font-bold mt-2">${formatPrice(wizardMonthlyTotal)}</div>
                  <div className="text-sm text-muted-foreground">per month</div>
                  <div className="text-xs text-muted-foreground mt-2">
                    Total: ${formatPrice(wizardMonthlyTotal * 12)}/year
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setWizardBilling("yearly")}
                  className={`p-4 rounded-lg border-2 text-left transition-colors relative ${
                    wizardBilling === "yearly" 
                      ? "border-primary bg-primary/5" 
                      : "border-border hover-elevate"
                  }`}
                  data-testid="button-wizard-yearly"
                >
                  <Badge className="absolute -top-2 -right-2 bg-green-500 hover:bg-green-500 text-xs">
                    Save {discountPercent}%
                  </Badge>
                  <div className="font-medium">Annual</div>
                  <div className="text-2xl font-bold mt-2">${formatPrice(wizardYearlyTotal)}</div>
                  <div className="text-sm text-muted-foreground">per year</div>
                  <div className="text-xs text-green-600 dark:text-green-400 mt-2">
                    (~${formatPrice(wizardYearlyMonthlyEquiv)}/month)
                  </div>
                </button>
              </div>

              {wizardBilling === "yearly" && wizardSavings > 0 && (
                <div className="p-3 rounded-lg bg-green-500/10 border border-green-500/20 text-center">
                  <span className="text-green-700 dark:text-green-400 font-medium">
                    You save ${formatPrice(wizardSavings)} per year with annual billing!
                  </span>
                </div>
              )}

              <div className="flex justify-between gap-3">
                <Button variant="outline" onClick={() => setWizardStep("quantity")}>
                  Back
                </Button>
                <Button onClick={() => setWizardStep("confirm")} data-testid="button-wizard-next-billing">
                  Next
                </Button>
              </div>
            </div>
          )}

          {/* Step 3: Confirmation */}
          {wizardStep === "confirm" && (
            <div className="space-y-6 py-4">
              {/* Large change warning */}
              {isLargeChange && (
                <div className="p-4 rounded-lg bg-yellow-500/10 border border-yellow-500/20 flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <div className="font-medium text-yellow-700 dark:text-yellow-400">Large change</div>
                    <div className="text-sm text-muted-foreground">
                      This is a large change. Please review carefully.
                    </div>
                  </div>
                </div>
              )}

              {/* Summary Box */}
              <div className="p-4 rounded-lg bg-muted/50 space-y-3">
                <div className="text-sm font-medium">Summary</div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Current screens:</span>
                    <span className="font-medium">{screenLimit}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Screens to add:</span>
                    <span className="font-medium">+{screensToAdd}</span>
                  </div>
                  <div className="flex justify-between border-t pt-2">
                    <span className="text-muted-foreground">New total screens:</span>
                    <span className="font-bold text-lg">{screenLimit + screensToAdd}</span>
                  </div>
                </div>
              </div>

              {/* Billing Summary */}
              <div className="p-4 rounded-lg border space-y-3">
                <div className="text-sm font-medium">Billing Summary</div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Billing type:</span>
                    <span className="font-medium capitalize">{wizardBilling}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Additional charge:</span>
                    <span className="font-medium">
                      ${formatPrice(wizardBilling === "monthly" ? wizardMonthlyTotal : wizardYearlyTotal)}
                      /{wizardBilling === "monthly" ? "month" : "year"}
                    </span>
                  </div>
                  {wizardBilling === "yearly" && wizardSavings > 0 && (
                    <div className="flex justify-between text-green-600 dark:text-green-400">
                      <span>Annual savings:</span>
                      <span className="font-medium">${formatPrice(wizardSavings)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Confirmation Checkbox */}
              <div className="flex items-start gap-3 p-4 rounded-lg border">
                <Checkbox
                  id="confirm-upgrade"
                  checked={confirmChecked}
                  onCheckedChange={(checked) => setConfirmChecked(checked === true)}
                  data-testid="checkbox-confirm"
                />
                <Label htmlFor="confirm-upgrade" className="text-sm leading-relaxed cursor-pointer">
                  I understand this will increase my subscription cost.
                </Label>
              </div>

              <div className="flex justify-between gap-3">
                <Button variant="outline" onClick={() => setWizardStep("billing")}>
                  Back
                </Button>
                <Button
                  onClick={handleConfirmAddScreens}
                  disabled={!confirmChecked || addScreensMutation.isPending}
                  data-testid="button-confirm-add-screens"
                >
                  {addScreensMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : null}
                  Confirm & Add Screens
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
