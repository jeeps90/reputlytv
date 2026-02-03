import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { CreditCard, Check, ExternalLink, Loader2, Plus, Info, Monitor, Minus, AlertTriangle, Settings } from "lucide-react";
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
import { Input } from "@/components/ui/input";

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

interface ProductsResponse {
  ok: boolean;
  products: Product[];
  reason?: string;
  missing?: string[];
  mode?: string;
  message?: string;
}

type WizardStep = "screens" | "select_screens" | "billing" | "confirm";

interface ScreenData {
  id: number;
  name: string;
  description?: string;
  isOnline?: boolean;
}

export default function SubscriptionPage() {
  const { toast } = useToast();
  const [selectedBilling, setSelectedBilling] = useState<"monthly" | "yearly">("monthly");
  const [displayBilling, setDisplayBilling] = useState<"monthly" | "yearly">("monthly");
  
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<WizardStep>("screens");
  const [targetScreens, setTargetScreens] = useState(1);
  const [wizardBilling, setWizardBilling] = useState<"monthly" | "yearly">("monthly");
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [screensToDelete, setScreensToDelete] = useState<number[]>([]);

  const { data: subscriptionData, isLoading: statusLoading } = useQuery<SubscriptionStatus>({
    queryKey: ["/api/subscription/status"],
  });

  const { data: productsData, isLoading: productsLoading, refetch: refetchProducts } = useQuery<ProductsResponse>({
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
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.stripeMessage || data.message || "Checkout failed");
      }
      return data;
    },
    onSuccess: (data) => {
      if (data.url) {
        window.location.href = data.url;
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create checkout session. Please try again.",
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

  const updateSubscriptionMutation = useMutation({
    mutationFn: async ({ targetQuantity, newPriceId, screensToDelete }: { targetQuantity?: number; newPriceId?: string; screensToDelete?: number[] }) => {
      const response = await apiRequest("POST", "/api/subscription/update", {
        targetQuantity,
        newPriceId,
        screensToDelete,
      });
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Subscription Updated",
        description: data.message,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/subscription/status"] });
      resetWizard();
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update subscription. Please try again.",
        variant: "destructive",
      });
    },
  });

  const resetWizard = () => {
    setWizardOpen(false);
    setWizardStep("screens");
    setTargetScreens(screenLimit || 1);
    setConfirmChecked(false);
    setScreensToDelete([]);
  };

  const openWizard = () => {
    setWizardBilling(isAnnualBilling ? "yearly" : "monthly");
    setTargetScreens(screenLimit || 1);
    setConfirmChecked(false);
    setWizardStep("screens");
    setWizardOpen(true);
  };

  if (statusLoading || productsLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Check for billing configuration error
  const billingConfigError = productsData?.ok === false;
  const billingConfigMode = productsData?.mode || 'unknown';
  const billingMissingEnvVars = productsData?.missing || [];

  // Show configuration error banner if billing is not configured
  if (billingConfigError) {
    return (
      <div className="container max-w-4xl py-8 space-y-8">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold" data-testid="heading-subscription">Subscription</h1>
          <p className="text-muted-foreground">
            Manage your Exibit subscription
          </p>
        </div>

        <Card className="border-orange-500/30 bg-orange-500/5">
          <CardContent className="pt-6">
            <div className="flex items-start gap-4">
              <div className="h-10 w-10 rounded-full bg-orange-500/10 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="h-5 w-5 text-orange-600" />
              </div>
              <div className="flex-1 space-y-3">
                <div>
                  <div className="font-medium text-lg">Billing Not Configured</div>
                  <div className="text-sm text-muted-foreground mt-1">
                    Billing isn't configured for <Badge variant="outline" className="mx-1">{billingConfigMode}</Badge> mode.
                  </div>
                </div>
                {billingMissingEnvVars.length > 0 && (
                  <div className="text-sm text-muted-foreground">
                    <span className="font-medium">Missing environment variables:</span>
                    <ul className="list-disc list-inside mt-1 space-y-1">
                      {billingMissingEnvVars.map((envVar, index) => (
                        <li key={index} className="text-xs font-mono">{envVar}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="pt-2">
                  <Button
                    variant="outline"
                    onClick={() => refetchProducts()}
                    data-testid="button-refresh-billing"
                  >
                    Refresh
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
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

  const isActive = subscriptionData?.status === "active";
  const hasSubscription = !!subscriptionData?.stripeSubscriptionId;
  const screenLimit = subscriptionData?.screenLimit || 0;
  const screensUsed = screensData?.length || 0;

  const currentInterval = subscriptionData?.subscription?._raw_data?.items?.data?.[0]?.price?.recurring?.interval;
  const isAnnualBilling = currentInterval === "year";

  const screenDelta = targetScreens - screenLimit;
  const isIncreasing = screenDelta > 0;
  const isReducing = screenDelta < 0;
  const isScreenChange = screenDelta !== 0;
  const isBillingChange = (wizardBilling === "yearly" && !isAnnualBilling) || 
                          (wizardBilling === "monthly" && isAnnualBilling);
  const hasAnyChange = isScreenChange || isBillingChange;

  // Allow reducing to 1 screen minimum - user will select screens to delete if target < screensUsed
  const minScreens = 1;
  const maxScreens = 50;

  const handleSubscribe = () => {
    const priceId = selectedBilling === "monthly" ? monthlyPrice?.id : yearlyPrice?.id;
    if (priceId) {
      checkoutMutation.mutate(priceId);
    }
  };

  const handleConfirmChanges = () => {
    if (!confirmChecked) return;
    
    const newPriceId = isBillingChange 
      ? (wizardBilling === "yearly" ? yearlyPrice?.id : monthlyPrice?.id)
      : undefined;
    
    // Pass screensToDelete if we're reducing and have selected screens
    updateSubscriptionMutation.mutate({ 
      targetQuantity: targetScreens, 
      newPriceId,
      screensToDelete: isReducing && screensToDelete.length > 0 ? screensToDelete : undefined,
    });
  };

  // Calculate how many screens need to be deleted for reduction
  // This is based on screens in use vs target, not plan limit vs target
  const screensToRemoveCount = isReducing ? Math.max(0, screensUsed - targetScreens) : 0;
  const hasExactScreensSelected = screensToDelete.length === screensToRemoveCount;
  const needsScreenSelection = screensToRemoveCount > 0;

  const toggleScreenForDeletion = (screenId: number) => {
    setScreensToDelete(prev => {
      if (prev.includes(screenId)) {
        // Always allow deselection
        return prev.filter(id => id !== screenId);
      } else {
        // Only allow selection if we haven't reached the limit
        if (prev.length < screensToRemoveCount) {
          return [...prev, screenId];
        }
        return prev;
      }
    });
  };

  const handleTargetScreensChange = (value: string) => {
    const num = parseInt(value, 10);
    if (!isNaN(num)) {
      setTargetScreens(Math.min(maxScreens, Math.max(minScreens, num)));
    }
  };

  const newTotalMonthly = targetScreens * monthlyPriceAmount;
  const newTotalYearly = targetScreens * yearlyPriceAmount;
  const currentTotalMonthly = screenLimit * monthlyPriceAmount;
  const currentTotalYearly = screenLimit * yearlyPriceAmount;

  const getChangeAmount = () => {
    if (wizardBilling === "monthly") {
      return newTotalMonthly - (isAnnualBilling ? (currentTotalYearly / 12) : currentTotalMonthly);
    } else {
      return newTotalYearly - (isAnnualBilling ? currentTotalYearly : (currentTotalMonthly * 12));
    }
  };

  const changeAmount = getChangeAmount();

  return (
    <div className="container max-w-4xl py-8 space-y-8">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold" data-testid="heading-subscription">Subscription</h1>
        <p className="text-muted-foreground">
          Manage your Exibit subscription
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
                      <p>A screen represents one TV or display device running Exibit.</p>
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
                      <p>A screen represents one TV, monitor, or display device running Exibit.</p>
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

              {/* Manage Subscription Action */}
              <div className="p-4 rounded-lg border border-dashed border-border space-y-3">
                <div className="font-medium">Manage your subscription</div>
                <p className="text-sm text-muted-foreground">
                  Add or reduce screens, or change your billing frequency.
                </p>
                <Button
                  onClick={openWizard}
                  disabled={!hasPricingData}
                  data-testid="button-manage-subscription-wizard"
                >
                  <Settings className="h-4 w-4 mr-2" />
                  Manage Subscription
                </Button>
              </div>
            </CardContent>
            <CardFooter>
              <Button
                variant="outline"
                onClick={() => portalMutation.mutate()}
                disabled={portalMutation.isPending}
                data-testid="button-manage-billing"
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
                  <p>A screen represents one TV or display device running Exibit.</p>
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

      {/* Manage Subscription Wizard Dialog */}
      <Dialog open={wizardOpen} onOpenChange={(open) => !open && resetWizard()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {wizardStep === "screens" && "Manage Screens"}
              {wizardStep === "select_screens" && "Select Screens to Remove"}
              {wizardStep === "billing" && "Billing Frequency"}
              {wizardStep === "confirm" && "Confirm Changes"}
            </DialogTitle>
            <DialogDescription>
              {wizardStep === "screens" && "Set your desired number of screens"}
              {wizardStep === "select_screens" && `Select ${screensToRemoveCount} screen${screensToRemoveCount !== 1 ? 's' : ''} to remove`}
              {wizardStep === "billing" && "Choose your billing cycle"}
              {wizardStep === "confirm" && "Review and confirm your changes"}
            </DialogDescription>
          </DialogHeader>

          {/* Step 1: Manage Screens */}
          {wizardStep === "screens" && (
            <div className="space-y-6 py-4">
              {/* Current status */}
              <div className="p-4 rounded-lg bg-muted/50 space-y-2">
                <div className="text-sm font-medium">Current Status</div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Screen limit:</span>
                  <span className="font-medium">{screenLimit} screen{screenLimit !== 1 ? 's' : ''}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Screens in use:</span>
                  <span className="font-medium">{screensUsed} screen{screensUsed !== 1 ? 's' : ''}</span>
                </div>
              </div>

              {/* Target input */}
              <div className="space-y-3">
                <Label htmlFor="target-screens" className="text-sm font-medium">
                  Target number of screens
                </Label>
                <div className="flex items-center justify-center gap-4">
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setTargetScreens(Math.max(minScreens, targetScreens - 1))}
                    disabled={targetScreens <= minScreens}
                    data-testid="button-decrease-target"
                  >
                    <Minus className="h-4 w-4" />
                  </Button>
                  <div className="text-center">
                    <Input
                      id="target-screens"
                      type="number"
                      min={minScreens}
                      max={maxScreens}
                      value={targetScreens}
                      onChange={(e) => handleTargetScreensChange(e.target.value)}
                      className="w-24 text-center text-2xl font-bold h-14"
                      data-testid="input-target-screens"
                    />
                    <div className="text-xs text-muted-foreground mt-1">
                      Min: {minScreens} / Max: {maxScreens}
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setTargetScreens(Math.min(maxScreens, targetScreens + 1))}
                    disabled={targetScreens >= maxScreens}
                    data-testid="button-increase-target"
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {/* Change indicator */}
              {isScreenChange && (
                <div className={`p-3 rounded-lg text-center ${
                  isIncreasing 
                    ? "bg-green-500/10 border border-green-500/20" 
                    : "bg-orange-500/10 border border-orange-500/20"
                }`}>
                  <span className={`font-medium ${
                    isIncreasing 
                      ? "text-green-700 dark:text-green-400" 
                      : "text-orange-700 dark:text-orange-400"
                  }`}>
                    {isIncreasing ? (
                      <>Adding {screenDelta} screen{screenDelta !== 1 ? 's' : ''}</>
                    ) : (
                      <>Reducing by {Math.abs(screenDelta)} screen{Math.abs(screenDelta) !== 1 ? 's' : ''}</>
                    )}
                  </span>
                </div>
              )}

              {/* Reduction warning */}
              {isReducing && (
                <div className="p-4 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-orange-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <div className="font-medium text-orange-700 dark:text-orange-400">Reducing screen limit</div>
                    <div className="text-sm text-muted-foreground">
                      You are reducing your screen limit. This cannot be undone immediately.
                    </div>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={resetWizard}>
                  Cancel
                </Button>
                <Button 
                  onClick={() => {
                    if (isReducing && needsScreenSelection) {
                      // If reducing and screens need to be deleted, go to select screens
                      setScreensToDelete([]);
                      setWizardStep("select_screens");
                    } else {
                      setWizardStep("billing");
                    }
                  }} 
                  data-testid="button-wizard-next-screens"
                >
                  Next
                </Button>
              </div>
            </div>
          )}

          {/* Step 1.5: Select Screens to Remove (only shown when reducing) */}
          {wizardStep === "select_screens" && (
            <div className="space-y-6 py-4">
              <div className="p-4 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-orange-600 flex-shrink-0 mt-0.5" />
                <div>
                  <div className="font-medium text-orange-700 dark:text-orange-400">
                    Select {screensToRemoveCount} screen{screensToRemoveCount !== 1 ? 's' : ''} to remove
                  </div>
                  <div className="text-sm text-muted-foreground">
                    These screens will be permanently deleted and their content will be unavailable.
                  </div>
                </div>
              </div>

              {/* Screen selection list */}
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {(screensData as ScreenData[] || []).map((screen) => (
                  <div
                    key={screen.id}
                    className={`p-3 rounded-lg border-2 flex items-center gap-3 cursor-pointer transition-colors ${
                      screensToDelete.includes(screen.id)
                        ? "border-orange-500 bg-orange-500/10"
                        : "border-border hover-elevate"
                    }`}
                    onClick={() => toggleScreenForDeletion(screen.id)}
                    data-testid={`screen-select-${screen.id}`}
                  >
                    <Checkbox
                      checked={screensToDelete.includes(screen.id)}
                      onCheckedChange={() => toggleScreenForDeletion(screen.id)}
                      className="pointer-events-none"
                    />
                    <div className="flex-1">
                      <div className="font-medium flex items-center gap-2">
                        <Monitor className="h-4 w-4" />
                        {screen.name}
                      </div>
                      {screen.description && (
                        <div className="text-sm text-muted-foreground">{screen.description}</div>
                      )}
                    </div>
                    {screen.isOnline && (
                      <Badge variant="secondary" className="text-xs">Online</Badge>
                    )}
                  </div>
                ))}
              </div>

              {/* Selection counter */}
              <div className={`text-sm text-center ${
                hasExactScreensSelected ? "text-green-600" : "text-muted-foreground"
              }`}>
                {screensToDelete.length} of {screensToRemoveCount} screen{screensToRemoveCount !== 1 ? 's' : ''} selected
                {hasExactScreensSelected && <Check className="inline h-4 w-4 ml-1" />}
              </div>

              <div className="flex justify-between gap-3">
                <Button variant="outline" onClick={() => setWizardStep("screens")}>
                  Back
                </Button>
                <Button 
                  onClick={() => setWizardStep("billing")} 
                  disabled={!hasExactScreensSelected}
                  data-testid="button-wizard-next-select"
                >
                  Next
                </Button>
              </div>
            </div>
          )}

          {/* Step 2: Billing Frequency */}
          {wizardStep === "billing" && (
            <div className="space-y-6 py-4">
              {/* Current billing indicator */}
              <div className="text-sm text-center text-muted-foreground">
                Currently on <span className="font-medium text-foreground">{isAnnualBilling ? "annual" : "monthly"}</span> billing
              </div>

              <div className="grid grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setWizardBilling("monthly")}
                  className={`p-4 rounded-lg border-2 text-left transition-colors relative ${
                    wizardBilling === "monthly" 
                      ? "border-primary bg-primary/5" 
                      : "border-border hover-elevate"
                  }`}
                  data-testid="button-wizard-monthly"
                >
                  {!isAnnualBilling && (
                    <Badge variant="secondary" className="absolute -top-2 -right-2 text-xs">
                      Current
                    </Badge>
                  )}
                  <div className="font-medium">Monthly</div>
                  <div className="text-2xl font-bold mt-2">${formatPrice(newTotalMonthly)}</div>
                  <div className="text-sm text-muted-foreground">per month</div>
                  <div className="text-xs text-muted-foreground mt-2">
                    {targetScreens} screen{targetScreens !== 1 ? 's' : ''} × ${formatPrice(monthlyPriceAmount)}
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
                  {isAnnualBilling ? (
                    <Badge variant="secondary" className="absolute -top-2 -right-2 text-xs">
                      Current
                    </Badge>
                  ) : (
                    <Badge className="absolute -top-2 -right-2 bg-green-500 hover:bg-green-500 text-xs">
                      Save {discountPercent}%
                    </Badge>
                  )}
                  <div className="font-medium">Annual</div>
                  <div className="text-2xl font-bold mt-2">${formatPrice(newTotalYearly)}</div>
                  <div className="text-sm text-muted-foreground">per year</div>
                  <div className="text-xs text-green-600 dark:text-green-400 mt-2">
                    (~${formatPrice(newTotalYearly / 12)}/month)
                  </div>
                </button>
              </div>

              {isBillingChange && (
                <div className={`p-3 rounded-lg text-center ${
                  wizardBilling === "yearly" 
                    ? "bg-green-500/10 border border-green-500/20" 
                    : "bg-muted/50 border"
                }`}>
                  <span className={`text-sm font-medium ${
                    wizardBilling === "yearly" 
                      ? "text-green-700 dark:text-green-400" 
                      : "text-foreground"
                  }`}>
                    Switching to {wizardBilling} billing
                  </span>
                </div>
              )}

              <div className="flex justify-between gap-3">
                <Button 
                  variant="outline" 
                  onClick={() => setWizardStep(isReducing && needsScreenSelection ? "select_screens" : "screens")}
                >
                  Back
                </Button>
                <Button 
                  onClick={() => setWizardStep("confirm")} 
                  disabled={!hasAnyChange}
                  data-testid="button-wizard-next-billing"
                >
                  {hasAnyChange ? "Next" : "No Changes"}
                </Button>
              </div>
            </div>
          )}

          {/* Step 3: Confirmation */}
          {wizardStep === "confirm" && (
            <div className="space-y-6 py-4">
              {/* Reduction warning with screens to delete */}
              {isReducing && screensToDelete.length > 0 && (
                <div className="p-4 rounded-lg bg-orange-500/10 border border-orange-500/20 space-y-3">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-orange-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <div className="font-medium text-orange-700 dark:text-orange-400">Screens to be deleted</div>
                      <div className="text-sm text-muted-foreground">
                        The following screens will be permanently deleted:
                      </div>
                    </div>
                  </div>
                  <div className="ml-8 space-y-1">
                    {screensToDelete.map(screenId => {
                      const screen = (screensData as ScreenData[] || []).find(s => s.id === screenId);
                      return screen ? (
                        <div key={screenId} className="flex items-center gap-2 text-sm text-orange-700 dark:text-orange-400">
                          <Monitor className="h-3 w-3" />
                          <span>{screen.name}</span>
                        </div>
                      ) : null;
                    })}
                  </div>
                </div>
              )}

              {/* Summary Box */}
              <div className="p-4 rounded-lg bg-muted/50 space-y-3">
                <div className="text-sm font-medium">Changes Summary</div>
                <div className="space-y-2 text-sm">
                  {/* Screen changes */}
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Current screens:</span>
                    <span className="font-medium">{screenLimit}</span>
                  </div>
                  {isScreenChange && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Change:</span>
                      <span className={`font-medium ${
                        isIncreasing 
                          ? "text-green-600 dark:text-green-400" 
                          : "text-orange-600 dark:text-orange-400"
                      }`}>
                        {isIncreasing ? "+" : ""}{screenDelta}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t pt-2">
                    <span className="text-muted-foreground">New total screens:</span>
                    <span className="font-bold text-lg">{targetScreens}</span>
                  </div>
                </div>
              </div>

              {/* Billing Summary */}
              <div className="p-4 rounded-lg border space-y-3">
                <div className="text-sm font-medium">Billing Summary</div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Billing frequency:</span>
                    <div className="flex items-center gap-2">
                      <span className="font-medium capitalize">{wizardBilling}</span>
                      {isBillingChange && (
                        <Badge variant="outline" className="text-xs">Changed</Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">New {wizardBilling} total:</span>
                    <span className="font-medium">
                      ${formatPrice(wizardBilling === "monthly" ? newTotalMonthly : newTotalYearly)}
                      /{wizardBilling === "monthly" ? "month" : "year"}
                    </span>
                  </div>
                  {changeAmount !== 0 && (
                    <div className={`flex justify-between ${
                      changeAmount > 0 
                        ? "text-foreground" 
                        : "text-green-600 dark:text-green-400"
                    }`}>
                      <span>{changeAmount > 0 ? "Additional cost:" : "Savings:"}</span>
                      <span className="font-medium">
                        {changeAmount > 0 ? "+" : "-"}${formatPrice(Math.abs(changeAmount))}
                        /{wizardBilling === "monthly" ? "month" : "year"}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Confirmation Checkbox */}
              <div className="flex items-start gap-3 p-4 rounded-lg border">
                <Checkbox
                  id="confirm-changes"
                  checked={confirmChecked}
                  onCheckedChange={(checked) => setConfirmChecked(checked === true)}
                  data-testid="checkbox-confirm"
                />
                <Label htmlFor="confirm-changes" className="text-sm leading-relaxed cursor-pointer">
                  {isReducing 
                    ? "I understand that reducing my screen limit cannot be undone immediately and will take effect at the end of my current billing period."
                    : "I understand this will update my subscription."}
                </Label>
              </div>

              <div className="flex justify-between gap-3">
                <Button variant="outline" onClick={() => setWizardStep("billing")}>
                  Back
                </Button>
                <Button
                  onClick={handleConfirmChanges}
                  disabled={!confirmChecked || updateSubscriptionMutation.isPending}
                  className={isReducing ? "bg-orange-600 hover:bg-orange-700" : ""}
                  data-testid="button-confirm-changes"
                >
                  {updateSubscriptionMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : null}
                  {isReducing ? "Confirm Reduction" : "Confirm Changes"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
