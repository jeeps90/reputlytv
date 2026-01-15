import { useState, useEffect, useCallback } from "react";
import { useLocation, Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Monitor, Check, ChevronRight, ArrowLeft, CreditCard, Tv, Upload, Loader2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { nanoid } from "nanoid";

type OnboardingStep = "welcome" | "screens" | "account" | "payment" | "device" | "complete";

const MONTHLY_PRICE = 9.99;
const ANNUAL_PRICE = 7.50;

const accountSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  password: z.string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Must contain an uppercase letter")
    .regex(/[a-z]/, "Must contain a lowercase letter")
    .regex(/[0-9]/, "Must contain a number"),
  confirmPassword: z.string(),
  businessName: z.string().min(2, "Business name must be at least 2 characters"),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

type AccountFormData = z.infer<typeof accountSchema>;

function getSessionId(): string {
  const stored = sessionStorage.getItem("onboarding_session_id");
  if (stored) return stored;
  const newId = nanoid();
  sessionStorage.setItem("onboarding_session_id", newId);
  return newId;
}

async function trackOnboardingEvent(
  eventType: string, 
  sessionId: string, 
  metadata?: Record<string, unknown>
) {
  try {
    await apiRequest("POST", "/api/onboarding/track", {
      sessionId,
      eventType,
      metadata: metadata ? JSON.stringify(metadata) : undefined,
    });
  } catch (e) {
    console.error("Failed to track onboarding event:", e);
  }
}

function StepIndicator({ currentStep, steps }: { currentStep: OnboardingStep; steps: OnboardingStep[] }) {
  const currentIndex = steps.indexOf(currentStep);
  
  return (
    <div className="flex items-center justify-center gap-2 mb-8">
      {steps.map((step, index) => (
        <div key={step} className="flex items-center">
          <div 
            className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
              index < currentIndex 
                ? "bg-green-500 text-white" 
                : index === currentIndex 
                  ? "bg-blue-600 text-white ring-4 ring-blue-100" 
                  : "bg-gray-100 text-gray-400"
            }`}
          >
            {index < currentIndex ? <Check size={16} /> : index + 1}
          </div>
          {index < steps.length - 1 && (
            <div className={`w-8 h-0.5 ${index < currentIndex ? "bg-green-500" : "bg-gray-200"}`} />
          )}
        </div>
      ))}
    </div>
  );
}

function WelcomeStep({ onNext, sessionId }: { onNext: () => void; sessionId: string }) {
  useEffect(() => {
    trackOnboardingEvent("start_page_viewed", sessionId);
  }, [sessionId]);

  return (
    <div className="text-center space-y-8">
      <div className="flex justify-center">
        <div className="flex items-center justify-center w-20 h-20 bg-blue-600 rounded-3xl shadow-xl shadow-blue-500/20">
          <Monitor className="w-10 h-10 text-white" />
        </div>
      </div>
      
      <div className="space-y-4">
        <h1 className="text-4xl font-black text-gray-900 tracking-tight">
          Set up your ExiBit in minutes
        </h1>
        <p className="text-lg text-gray-600 max-w-md mx-auto">
          Transform any TV into a powerful digital signage display. Let's get your first screen up and running.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-4 max-w-md mx-auto text-center">
        {[
          { icon: <Tv size={24} />, label: "Choose screens" },
          { icon: <CreditCard size={24} />, label: "Subscribe" },
          { icon: <Upload size={24} />, label: "Upload content" },
        ].map((item, i) => (
          <div key={i} className="p-4 rounded-2xl bg-gray-50">
            <div className="text-blue-600 flex justify-center mb-2">{item.icon}</div>
            <div className="text-xs font-bold text-gray-500 uppercase tracking-wider">{item.label}</div>
          </div>
        ))}
      </div>

      <div className="space-y-4">
        <Button 
          size="lg" 
          onClick={onNext}
          className="shadow-xl shadow-blue-500/20"
          data-testid="button-get-started"
        >
          Get Started <ChevronRight className="ml-2" />
        </Button>
        
        <div className="text-sm text-gray-500">
          Already have an account?{" "}
          <Link href="/app/login" className="text-blue-600 font-bold hover:underline" data-testid="link-sign-in">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}

function ScreensStep({ 
  onNext, 
  screenCount, 
  setScreenCount,
  billingInterval,
  setBillingInterval,
  sessionId 
}: { 
  onNext: () => void; 
  screenCount: number;
  setScreenCount: (count: number) => void;
  billingInterval: "monthly" | "annual";
  setBillingInterval: (interval: "monthly" | "annual") => void;
  sessionId: string;
}) {
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customCount, setCustomCount] = useState("");
  
  const pricePerScreen = billingInterval === "annual" ? ANNUAL_PRICE : MONTHLY_PRICE;
  const monthlyTotal = screenCount * pricePerScreen;
  const annualSavings = screenCount * (MONTHLY_PRICE - ANNUAL_PRICE) * 12;

  const handleContinue = () => {
    trackOnboardingEvent("screen_count_selected", sessionId, { 
      screenCount, 
      billingInterval,
      monthlyTotal 
    });
    onNext();
  };

  const handleCustomSubmit = () => {
    const num = parseInt(customCount);
    if (num > 0 && num <= 100) {
      setScreenCount(num);
      setShowCustomInput(false);
      setCustomCount("");
    }
  };

  return (
    <div className="space-y-8">
      <div className="text-center space-y-4">
        <h2 className="text-3xl font-black text-gray-900 tracking-tight">
          How many screens do you need?
        </h2>
        <p className="text-gray-600 max-w-md mx-auto">
          Start with what you need. You can always add more screens later.
        </p>
      </div>

      <div className="flex justify-center gap-4 mb-6">
        <Button
          type="button"
          variant={billingInterval === "monthly" ? "default" : "outline"}
          onClick={() => setBillingInterval("monthly")}
          className="rounded-full"
          data-testid="button-billing-monthly"
        >
          Monthly
        </Button>
        <Button
          type="button"
          variant={billingInterval === "annual" ? "default" : "outline"}
          onClick={() => setBillingInterval("annual")}
          className="rounded-full"
          data-testid="button-billing-annual"
        >
          Annual
          <span className="bg-green-500 text-white text-[10px] px-2 py-0.5 rounded-full font-bold ml-2">
            SAVE 25%
          </span>
        </Button>
      </div>

      <div className="grid grid-cols-5 gap-3 max-w-lg mx-auto">
        {[1, 2, 3, 5, 10].map((count) => (
          <Button
            key={count}
            type="button"
            variant={screenCount === count ? "default" : "outline"}
            onClick={() => setScreenCount(count)}
            className={`aspect-square text-xl font-black ${
              screenCount === count ? "ring-4 ring-blue-100" : ""
            }`}
            data-testid={`button-screen-count-${count}`}
          >
            {count}
          </Button>
        ))}
      </div>
      
      {showCustomInput ? (
        <div className="flex items-center justify-center gap-2 max-w-xs mx-auto">
          <Input
            type="number"
            min="1"
            max="100"
            value={customCount}
            onChange={(e) => setCustomCount(e.target.value)}
            placeholder="1-100"
            className="h-10 text-center"
            autoFocus
            data-testid="input-custom-screens"
          />
          <Button
            type="button"
            size="sm"
            onClick={handleCustomSubmit}
            disabled={!customCount || parseInt(customCount) < 1 || parseInt(customCount) > 100}
            data-testid="button-confirm-custom"
          >
            <Check size={16} />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => { setShowCustomInput(false); setCustomCount(""); }}
          >
            Cancel
          </Button>
        </div>
      ) : (
        <div className="text-center text-sm text-gray-500">
          Need more than 10 screens?{" "}
          <button 
            type="button"
            className="text-blue-600 font-bold"
            onClick={() => setShowCustomInput(true)}
            data-testid="button-custom-screens"
          >
            Enter custom amount
          </button>
        </div>
      )}

      <Card className="bg-gradient-to-br from-blue-50 to-white border-blue-100">
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm text-gray-500 font-bold uppercase tracking-wider">
                {screenCount} {screenCount === 1 ? "Screen" : "Screens"} × ${pricePerScreen.toFixed(2)}/mo
              </div>
              <div className="text-3xl font-black text-gray-900">
                ${monthlyTotal.toFixed(2)}
                <span className="text-lg text-gray-400 font-medium">/month</span>
              </div>
              {billingInterval === "annual" && (
                <div className="text-sm text-green-600 font-bold mt-1">
                  Save ${annualSavings.toFixed(2)}/year with annual billing
                </div>
              )}
            </div>
            <div className="text-right">
              <div className="text-[10px] text-blue-600 font-bold uppercase tracking-widest">
                14-day free trial
              </div>
              <div className="text-xs text-gray-400 font-medium mt-1">
                Cancel anytime
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Button 
        size="lg"
        onClick={handleContinue}
        className="w-full shadow-xl shadow-blue-500/20"
        data-testid="button-continue-to-account"
      >
        Continue <ChevronRight className="ml-2" />
      </Button>
    </div>
  );
}

function AccountStep({ 
  onNext, 
  sessionId,
  screenCount,
  billingInterval
}: { 
  onNext: () => void; 
  sessionId: string;
  screenCount: number;
  billingInterval: "monthly" | "annual";
}) {
  const { toast } = useToast();
  const { checkAuth } = useAuth();
  const [isLoading, setIsLoading] = useState(false);

  const form = useForm<AccountFormData>({
    resolver: zodResolver(accountSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      businessName: "",
    },
  });

  const onSubmit = async (data: AccountFormData) => {
    setIsLoading(true);
    try {
      await apiRequest("POST", "/api/auth/register", {
        name: data.name,
        email: data.email,
        password: data.password,
        organizationName: data.businessName,
      });
      
      await checkAuth();
      
      await trackOnboardingEvent("account_created", sessionId, {
        screenCount,
        billingInterval,
      });
      
      toast({
        title: "Account created!",
        description: "Now let's set up your subscription.",
      });
      
      onNext();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to create account";
      toast({
        title: "Registration failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="text-center space-y-4">
        <h2 className="text-3xl font-black text-gray-900 tracking-tight">
          Create your account
        </h2>
        <p className="text-gray-600">
          Enter your details to get started with ExiBit
        </p>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-bold text-gray-500 uppercase tracking-widest">Your Name</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="John Smith"
                      className="h-12 rounded-xl border-gray-200"
                      data-testid="input-name"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="businessName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-bold text-gray-500 uppercase tracking-widest">Business Name</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Acme Corp"
                      className="h-12 rounded-xl border-gray-200"
                      data-testid="input-business-name"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-xs font-bold text-gray-500 uppercase tracking-widest">Email</FormLabel>
                <FormControl>
                  <Input
                    type="email"
                    placeholder="you@company.com"
                    className="h-12 rounded-xl border-gray-200"
                    data-testid="input-email"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-bold text-gray-500 uppercase tracking-widest">Password</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      placeholder="••••••••"
                      className="h-12 rounded-xl border-gray-200"
                      data-testid="input-password"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-bold text-gray-500 uppercase tracking-widest">Confirm Password</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      placeholder="••••••••"
                      className="h-12 rounded-xl border-gray-200"
                      data-testid="input-confirm-password"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <Button 
            type="submit"
            size="lg"
            disabled={isLoading}
            className="w-full shadow-xl shadow-blue-500/20"
            data-testid="button-create-account"
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                Creating account...
              </>
            ) : (
              <>Create Account & Continue</>
            )}
          </Button>
        </form>
      </Form>

      <p className="text-[11px] text-gray-400 text-center">
        By creating an account, you agree to our Terms of Service and Privacy Policy.
      </p>
    </div>
  );
}

function PaymentStep({ 
  screenCount, 
  billingInterval,
  sessionId,
  onSuccess
}: { 
  screenCount: number; 
  billingInterval: "monthly" | "annual";
  sessionId: string;
  onSuccess: () => void;
}) {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const initiatePayment = async () => {
    setIsLoading(true);
    try {
      await trackOnboardingEvent("payment_initiated", sessionId, { screenCount, billingInterval });
      
      const response = await apiRequest("POST", "/api/onboarding/checkout", {
        screenCount,
        billingInterval,
        sessionId,
      }) as { checkoutUrl?: string };
      
      if (response?.checkoutUrl) {
        window.location.href = response.checkoutUrl;
      } else {
        throw new Error("No checkout URL returned");
      }
    } catch (error) {
      console.error("Payment initiation failed:", error);
      toast({
        title: "Payment Error",
        description: "Failed to initiate payment. Please try again.",
        variant: "destructive",
      });
      setIsLoading(false);
    }
  };

  const pricePerScreen = billingInterval === "annual" ? ANNUAL_PRICE : MONTHLY_PRICE;
  const monthlyTotal = screenCount * pricePerScreen;

  return (
    <div className="space-y-8">
      <div className="text-center space-y-4">
        <h2 className="text-3xl font-black text-gray-900 tracking-tight">
          Start your 14-day free trial
        </h2>
        <p className="text-gray-600 max-w-md mx-auto">
          You won't be charged until after your trial ends. Cancel anytime.
        </p>
      </div>

      <Card className="bg-gradient-to-br from-blue-600 to-indigo-700 text-white border-0">
        <CardContent className="p-8">
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-white/20 pb-4">
              <div>
                <div className="text-blue-100 text-sm font-bold uppercase tracking-widest">Subscription</div>
                <div className="text-2xl font-black">ExiBit CMS</div>
              </div>
              <div className="text-right">
                <div className="text-blue-100 text-xs font-bold uppercase tracking-widest">Billing</div>
                <div className="font-bold capitalize">{billingInterval}</div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-blue-100">{screenCount} {screenCount === 1 ? "Screen" : "Screens"}</span>
                <span>${pricePerScreen.toFixed(2)}/screen/mo</span>
              </div>
              <div className="flex justify-between font-bold text-lg">
                <span>Monthly Total</span>
                <span>${monthlyTotal.toFixed(2)}</span>
              </div>
              {billingInterval === "annual" && (
                <div className="flex justify-between text-sm text-blue-100">
                  <span>Billed annually</span>
                  <span>${(monthlyTotal * 12).toFixed(2)}/year</span>
                </div>
              )}
            </div>

            <div className="bg-white/10 rounded-xl p-4 text-center">
              <div className="text-sm font-bold">14-Day Free Trial</div>
              <div className="text-xs text-blue-100 mt-1">Your card will be charged after the trial ends</div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Button 
        size="lg"
        onClick={initiatePayment}
        disabled={isLoading}
        className="w-full shadow-xl shadow-blue-500/20"
        data-testid="button-start-trial"
      >
        {isLoading ? (
          <>
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            Redirecting to payment...
          </>
        ) : (
          <>
            <CreditCard className="mr-2" />
            Start Free Trial
          </>
        )}
      </Button>

      <div className="flex items-center justify-center gap-6 text-xs text-gray-400">
        <span>Secure payment via Stripe</span>
        <span>Cancel anytime</span>
        <span>No hidden fees</span>
      </div>
    </div>
  );
}

function DeviceStep({ sessionId, onComplete }: { sessionId: string; onComplete: () => void }) {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [serialNumber, setSerialNumber] = useState("");
  const [screenName, setScreenName] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleRegisterDevice = async () => {
    if (!serialNumber.trim()) {
      toast({
        title: "Serial number required",
        description: "Please enter your device serial number.",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    try {
      await apiRequest("POST", "/api/onboarding/register-device", {
        serialNumber: serialNumber.trim(),
        screenName: screenName.trim() || "My First Screen",
        sessionId,
      });

      await trackOnboardingEvent("device_registered", sessionId, {
        serialNumber: serialNumber.trim(),
        screenName: screenName.trim() || "My First Screen",
      });

      toast({
        title: "Device registered!",
        description: "Your ExiBit device is now connected.",
      });

      onComplete();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to register device";
      toast({
        title: "Registration failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSkip = () => {
    toast({
      title: "Skipped device registration",
      description: "You can register your device later from the dashboard.",
    });
    onComplete();
  };

  return (
    <div className="space-y-8">
      <div className="text-center space-y-4">
        <h2 className="text-3xl font-black text-gray-900 tracking-tight">
          Register your device
        </h2>
        <p className="text-gray-600 max-w-md mx-auto">
          Enter the serial number from your ExiBit Signage Stick to connect it to your account.
        </p>
      </div>

      <Card>
        <CardContent className="p-6 space-y-4">
          <div>
            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">
              Device Serial Number
            </label>
            <Input
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="e.g., EXB-2024-XXXXX"
              className="h-12 rounded-xl border-gray-200"
              data-testid="input-serial-number"
            />
            <p className="text-xs text-gray-400 mt-2">
              Find this on the back of your device or on the packaging.
            </p>
          </div>

          <div>
            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">
              Screen Name (Optional)
            </label>
            <Input
              value={screenName}
              onChange={(e) => setScreenName(e.target.value)}
              placeholder="e.g., Lobby Display, Front Window"
              className="h-12 rounded-xl border-gray-200"
              data-testid="input-screen-name"
            />
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <Button 
          size="lg"
          onClick={handleRegisterDevice}
          disabled={isLoading}
          className="w-full shadow-xl shadow-blue-500/20"
          data-testid="button-register-device"
        >
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Registering...
            </>
          ) : (
            "Register Device"
          )}
        </Button>
        
        <Button 
          variant="ghost"
          size="lg"
          onClick={handleSkip}
          className="w-full h-12 text-gray-500"
          data-testid="button-skip-device"
        >
          Skip for now
        </Button>
      </div>
    </div>
  );
}

function CompleteStep({ sessionId }: { sessionId: string }) {
  const [, setLocation] = useLocation();

  useEffect(() => {
    trackOnboardingEvent("first_content_uploaded", sessionId);
  }, [sessionId]);

  return (
    <div className="text-center space-y-8">
      <div className="flex justify-center">
        <div className="flex items-center justify-center w-20 h-20 bg-green-500 rounded-full shadow-xl shadow-green-500/20">
          <Check className="w-10 h-10 text-white" />
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-3xl font-black text-gray-900 tracking-tight">
          You're all set!
        </h2>
        <p className="text-gray-600 max-w-md mx-auto">
          Your account is ready. Now let's upload your first content to display on your screens.
        </p>
      </div>

      <div className="space-y-3">
        <Button 
          size="lg"
          onClick={() => setLocation("/app/media")}
          className="w-full shadow-xl shadow-blue-500/20"
          data-testid="button-upload-content"
        >
          <Upload className="mr-2" />
          Upload Your First Content
        </Button>
        
        <Button 
          variant="outline"
          size="lg"
          onClick={() => setLocation("/app/dashboard")}
          className="w-full"
          data-testid="button-go-to-dashboard"
        >
          Go to Dashboard
        </Button>
      </div>
    </div>
  );
}

export default function OnboardingPage() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [step, setStep] = useState<OnboardingStep>("welcome");
  const [screenCount, setScreenCount] = useState(3);
  const [billingInterval, setBillingInterval] = useState<"monthly" | "annual">("monthly");
  const sessionId = getSessionId();

  const steps: OnboardingStep[] = ["welcome", "screens", "account", "payment", "device", "complete"];

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const success = urlParams.get("success");
    const paymentSessionId = urlParams.get("session_id");
    
    if (success === "true" && paymentSessionId) {
      trackOnboardingEvent("payment_completed", sessionId, { stripeSessionId: paymentSessionId });
      setStep("device");
      window.history.replaceState({}, "", "/start");
    }
  }, [sessionId]);

  useEffect(() => {
    if (step === "account" && isAuthenticated && !authLoading) {
      setStep("payment");
    }
  }, [isAuthenticated, authLoading, step]);

  if (authLoading && step !== "welcome") {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  const goBack = () => {
    const currentIndex = steps.indexOf(step);
    if (currentIndex > 0) {
      setStep(steps[currentIndex - 1]);
    }
  };

  const goNext = () => {
    const currentIndex = steps.indexOf(step);
    if (currentIndex < steps.length - 1) {
      setStep(steps[currentIndex + 1]);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden" style={{ backgroundColor: "#fdfdfd" }}>
      <div className="fixed inset-0 bg-gradient-to-br from-white to-blue-50/30 -z-30" />
      <div className="fixed w-[600px] h-[600px] rounded-full bg-blue-400/10 blur-[80px] -top-[200px] -left-[200px] -z-20" />
      <div className="fixed w-[600px] h-[600px] rounded-full bg-purple-400/10 blur-[80px] -bottom-[200px] -right-[200px] -z-20" />
      
      {step !== "welcome" && step !== "complete" && (
        <button
          onClick={goBack}
          className="absolute top-6 left-6 flex items-center gap-2 text-gray-500 hover:text-blue-600 transition-colors font-medium text-sm"
          data-testid="button-go-back"
        >
          <ArrowLeft size={16} />
          Back
        </button>
      )}

      <div className="w-full max-w-lg">
        {step !== "welcome" && step !== "complete" && (
          <StepIndicator currentStep={step} steps={steps.filter(s => s !== "welcome" && s !== "complete")} />
        )}

        <Card className="shadow-2xl border-0 bg-white/80 backdrop-blur-md">
          <CardContent className="p-8">
            {step === "welcome" && (
              <WelcomeStep onNext={goNext} sessionId={sessionId} />
            )}
            {step === "screens" && (
              <ScreensStep 
                onNext={goNext} 
                screenCount={screenCount}
                setScreenCount={setScreenCount}
                billingInterval={billingInterval}
                setBillingInterval={setBillingInterval}
                sessionId={sessionId}
              />
            )}
            {step === "account" && (
              <AccountStep 
                onNext={goNext} 
                sessionId={sessionId}
                screenCount={screenCount}
                billingInterval={billingInterval}
              />
            )}
            {step === "payment" && (
              <PaymentStep 
                screenCount={screenCount}
                billingInterval={billingInterval}
                sessionId={sessionId}
                onSuccess={goNext}
              />
            )}
            {step === "device" && (
              <DeviceStep 
                sessionId={sessionId}
                onComplete={goNext}
              />
            )}
            {step === "complete" && (
              <CompleteStep sessionId={sessionId} />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
