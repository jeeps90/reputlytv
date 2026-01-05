import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Star, Upload, CheckCircle, Clock, XCircle, Gift, ExternalLink } from "lucide-react";

const MARKETPLACES = [
  { value: "amazon.com", label: "Amazon.com (USA)" },
  { value: "amazon.co.uk", label: "Amazon.co.uk (UK)" },
  { value: "amazon.de", label: "Amazon.de (Germany)" },
  { value: "amazon.fr", label: "Amazon.fr (France)" },
  { value: "amazon.es", label: "Amazon.es (Spain)" },
  { value: "amazon.it", label: "Amazon.it (Italy)" },
  { value: "amazon.ca", label: "Amazon.ca (Canada)" },
  { value: "amazon.com.au", label: "Amazon.com.au (Australia)" },
  { value: "other", label: "Other" },
];

export default function ReviewRewardPage() {
  const { user, isLoading: authLoading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    marketplace: "",
    orderId: "",
    reviewUrl: "",
    rating: "",
    reviewText: "",
    screenshotUrl: "",
  });
  const [uploading, setUploading] = useState(false);

  const { data: rewardStatus, isLoading: statusLoading } = useQuery<{
    enabled: boolean;
    months: number;
    hasApprovedClaim: boolean;
    hasPendingClaim: boolean;
    rejectedClaim: { id: number; rejectionReason: string } | null;
    approvedClaim: { awardedMonths: number; approvedAt: string } | null;
  }>({
    queryKey: ["/api/review-rewards/status"],
    enabled: !!user,
  });

  const submitMutation = useMutation({
    mutationFn: (data: typeof formData) => 
      apiRequest("POST", "/api/review-rewards/claim", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/review-rewards/status"] });
      toast({
        title: "Claim submitted!",
        description: "We'll review your submission and get back to you within 1-2 business days.",
      });
      setStep(4);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to submit claim",
        variant: "destructive",
      });
    },
  });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast({
        title: "Invalid file",
        description: "Please upload an image file (PNG, JPG, etc.)",
        variant: "destructive",
      });
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast({
        title: "File too large",
        description: "Please upload an image smaller than 10MB",
        variant: "destructive",
      });
      return;
    }

    setUploading(true);
    try {
      const formDataUpload = new FormData();
      formDataUpload.append("file", file);
      
      const response = await fetch("/api/upload", {
        method: "POST",
        body: formDataUpload,
      });

      if (!response.ok) throw new Error("Upload failed");
      
      const result = await response.json();
      setFormData(prev => ({ ...prev, screenshotUrl: result.url }));
      toast({
        title: "Screenshot uploaded!",
        description: "Your screenshot has been uploaded successfully.",
      });
    } catch {
      toast({
        title: "Upload failed",
        description: "Failed to upload screenshot. Please try again.",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  if (authLoading || statusLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-emerald-100 dark:from-gray-900 dark:to-gray-800">
        <div className="animate-pulse text-lg">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-emerald-100 dark:from-gray-900 dark:to-gray-800 p-4">
        <Card className="max-w-md w-full">
          <CardHeader className="text-center">
            <div className="mx-auto w-16 h-16 bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center mb-4">
              <Gift className="w-8 h-8 text-green-600 dark:text-green-400" />
            </div>
            <CardTitle>Claim Your Free Membership</CardTitle>
            <CardDescription>
              Log in or create an account to claim your free months by leaving an Amazon review.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button 
              className="w-full" 
              onClick={() => setLocation("/login?redirect=/reward/amazon-review")}
              data-testid="button-login"
            >
              Log In
            </Button>
            <Button 
              variant="outline" 
              className="w-full"
              onClick={() => setLocation("/register?redirect=/reward/amazon-review")}
              data-testid="button-register"
            >
              Create Account
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!rewardStatus?.enabled) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-emerald-100 dark:from-gray-900 dark:to-gray-800 p-4">
        <Card className="max-w-md w-full">
          <CardHeader className="text-center">
            <CardTitle>Program Unavailable</CardTitle>
            <CardDescription>
              The review reward program is not currently available. Please check back later.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button 
              className="w-full" 
              onClick={() => setLocation("/app/dashboard")}
              data-testid="button-go-dashboard"
            >
              Go to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (rewardStatus.hasApprovedClaim && rewardStatus.approvedClaim) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-emerald-100 dark:from-gray-900 dark:to-gray-800 p-4">
        <Card className="max-w-md w-full">
          <CardHeader className="text-center">
            <div className="mx-auto w-16 h-16 bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center mb-4">
              <CheckCircle className="w-8 h-8 text-green-600 dark:text-green-400" />
            </div>
            <CardTitle>Reward Already Claimed!</CardTitle>
            <CardDescription>
              You've already received your {rewardStatus.approvedClaim.awardedMonths} month{rewardStatus.approvedClaim.awardedMonths > 1 ? 's' : ''} free membership.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button 
              className="w-full" 
              onClick={() => setLocation("/app/dashboard")}
              data-testid="button-go-dashboard"
            >
              Go to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (rewardStatus.hasPendingClaim) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-emerald-100 dark:from-gray-900 dark:to-gray-800 p-4">
        <Card className="max-w-md w-full">
          <CardHeader className="text-center">
            <div className="mx-auto w-16 h-16 bg-yellow-100 dark:bg-yellow-900 rounded-full flex items-center justify-center mb-4">
              <Clock className="w-8 h-8 text-yellow-600 dark:text-yellow-400" />
            </div>
            <CardTitle>Claim Pending Review</CardTitle>
            <CardDescription>
              Your review claim is being processed. We'll email you once it's been verified (usually within 1-2 business days).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button 
              className="w-full" 
              onClick={() => setLocation("/app/dashboard")}
              data-testid="button-go-dashboard"
            >
              Go to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (rewardStatus.rejectedClaim) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-emerald-100 dark:from-gray-900 dark:to-gray-800 p-4">
        <Card className="max-w-md w-full">
          <CardHeader className="text-center">
            <div className="mx-auto w-16 h-16 bg-red-100 dark:bg-red-900 rounded-full flex items-center justify-center mb-4">
              <XCircle className="w-8 h-8 text-red-600 dark:text-red-400" />
            </div>
            <CardTitle>Claim Not Approved</CardTitle>
            <CardDescription>
              Your previous claim was not approved: {rewardStatus.rejectedClaim.rejectionReason}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground text-center">
              If you believe this was a mistake, please contact support@exibit.ai
            </p>
            <Button 
              className="w-full" 
              onClick={() => setLocation("/app/dashboard")}
              data-testid="button-go-dashboard"
            >
              Go to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (step === 4) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-emerald-100 dark:from-gray-900 dark:to-gray-800 p-4">
        <Card className="max-w-md w-full">
          <CardHeader className="text-center">
            <div className="mx-auto w-16 h-16 bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center mb-4">
              <CheckCircle className="w-8 h-8 text-green-600 dark:text-green-400" />
            </div>
            <CardTitle>Claim Submitted!</CardTitle>
            <CardDescription>
              Thank you! We'll verify your review and email you once your free months have been applied.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button 
              className="w-full" 
              onClick={() => setLocation("/app/dashboard")}
              data-testid="button-go-dashboard"
            >
              Go to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-emerald-100 dark:from-gray-900 dark:to-gray-800 p-4 py-12">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200 px-4 py-2 rounded-full text-sm font-medium mb-4">
            <Gift className="w-4 h-4" />
            Limited Time Offer
          </div>
          <h1 className="text-3xl font-bold mb-2">
            Get {rewardStatus.months} Month{rewardStatus.months > 1 ? 's' : ''} Free!
          </h1>
          <p className="text-muted-foreground">
            Leave an Amazon review for Exibit TV Player and receive free membership
          </p>
        </div>

        <div className="flex justify-center mb-8">
          <div className="flex items-center gap-2">
            {[1, 2, 3].map((s) => (
              <div key={s} className="flex items-center">
                <div 
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                    step >= s 
                      ? 'bg-green-600 text-white' 
                      : 'bg-gray-200 dark:bg-gray-700 text-gray-500'
                  }`}
                >
                  {s}
                </div>
                {s < 3 && (
                  <div className={`w-12 h-1 ${step > s ? 'bg-green-600' : 'bg-gray-200 dark:bg-gray-700'}`} />
                )}
              </div>
            ))}
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              {step === 1 && "Step 1: Leave Your Review"}
              {step === 2 && "Step 2: Take a Screenshot"}
              {step === 3 && "Step 3: Upload Your Proof"}
            </CardTitle>
            <CardDescription>
              {step === 1 && "Visit Amazon and leave a review for Exibit TV Player"}
              {step === 2 && "Take a screenshot showing your review is visible"}
              {step === 3 && "Upload your screenshot and submit your claim"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {step === 1 && (
              <div className="space-y-6">
                <div className="bg-muted p-4 rounded-lg">
                  <h4 className="font-medium mb-2">Instructions:</h4>
                  <ol className="list-decimal list-inside space-y-2 text-sm text-muted-foreground">
                    <li>Go to Amazon and find "Exibit TV Player" or the Fire TV Stick you purchased</li>
                    <li>Write an honest review about your experience</li>
                    <li>Submit your review on Amazon</li>
                    <li>Come back here and continue to the next step</li>
                  </ol>
                </div>
                <div className="flex gap-4">
                  <a 
                    href="https://www.amazon.com/gp/css/order-history" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="flex-1"
                  >
                    <Button variant="outline" className="w-full gap-2">
                      <ExternalLink className="w-4 h-4" />
                      Go to Amazon Orders
                    </Button>
                  </a>
                </div>
                <Button 
                  className="w-full" 
                  onClick={() => setStep(2)}
                  data-testid="button-next-step"
                >
                  I've Left My Review - Continue
                </Button>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-6">
                <div className="bg-muted p-4 rounded-lg">
                  <h4 className="font-medium mb-2">Instructions:</h4>
                  <ol className="list-decimal list-inside space-y-2 text-sm text-muted-foreground">
                    <li>Navigate to your review on Amazon</li>
                    <li>Take a screenshot showing your review text and star rating</li>
                    <li>Make sure your username is visible in the screenshot</li>
                  </ol>
                </div>
                <div className="flex items-center gap-2 p-4 border rounded-lg">
                  <Star className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                  <Star className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                  <Star className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                  <Star className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                  <Star className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                  <span className="text-sm text-muted-foreground ml-2">
                    5-star reviews are appreciated but not required!
                  </span>
                </div>
                <div className="flex gap-4">
                  <Button variant="outline" onClick={() => setStep(1)}>
                    Back
                  </Button>
                  <Button 
                    className="flex-1" 
                    onClick={() => setStep(3)}
                    data-testid="button-next-step"
                  >
                    I Have My Screenshot - Continue
                  </Button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-6">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="marketplace">Amazon Marketplace *</Label>
                    <Select
                      value={formData.marketplace}
                      onValueChange={(value) => setFormData(prev => ({ ...prev, marketplace: value }))}
                    >
                      <SelectTrigger data-testid="select-marketplace">
                        <SelectValue placeholder="Select marketplace" />
                      </SelectTrigger>
                      <SelectContent>
                        {MARKETPLACES.map((m) => (
                          <SelectItem key={m.value} value={m.value}>
                            {m.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="orderId">Order ID (optional)</Label>
                    <Input
                      id="orderId"
                      placeholder="e.g., 123-4567890-1234567"
                      value={formData.orderId}
                      onChange={(e) => setFormData(prev => ({ ...prev, orderId: e.target.value }))}
                      data-testid="input-order-id"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="reviewUrl">Review Link (optional)</Label>
                    <Input
                      id="reviewUrl"
                      placeholder="https://amazon.com/..."
                      value={formData.reviewUrl}
                      onChange={(e) => setFormData(prev => ({ ...prev, reviewUrl: e.target.value }))}
                      data-testid="input-review-url"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Your Rating (optional)</Label>
                    <div className="flex gap-2">
                      {[1, 2, 3, 4, 5].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, rating: String(r) }))}
                          className="focus:outline-none"
                          data-testid={`button-rating-${r}`}
                        >
                          <Star 
                            className={`w-8 h-8 transition-colors ${
                              parseInt(formData.rating) >= r 
                                ? 'text-yellow-500 fill-yellow-500' 
                                : 'text-gray-300 dark:text-gray-600'
                            }`} 
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="reviewText">Review Summary (optional)</Label>
                    <Textarea
                      id="reviewText"
                      placeholder="Paste your review text here..."
                      value={formData.reviewText}
                      onChange={(e) => setFormData(prev => ({ ...prev, reviewText: e.target.value }))}
                      className="min-h-[100px]"
                      data-testid="input-review-text"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="screenshot">Screenshot of Your Review *</Label>
                    <div className="border-2 border-dashed rounded-lg p-6 text-center">
                      {formData.screenshotUrl ? (
                        <div className="space-y-2">
                          <img 
                            src={formData.screenshotUrl} 
                            alt="Screenshot preview" 
                            className="max-h-48 mx-auto rounded"
                          />
                          <Button 
                            variant="outline" 
                            size="sm"
                            onClick={() => setFormData(prev => ({ ...prev, screenshotUrl: "" }))}
                          >
                            Remove
                          </Button>
                        </div>
                      ) : (
                        <label className="cursor-pointer">
                          <div className="flex flex-col items-center gap-2">
                            <Upload className="w-8 h-8 text-muted-foreground" />
                            <span className="text-sm text-muted-foreground">
                              {uploading ? "Uploading..." : "Click to upload screenshot"}
                            </span>
                          </div>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={handleFileUpload}
                            disabled={uploading}
                            data-testid="input-screenshot"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex gap-4">
                  <Button variant="outline" onClick={() => setStep(2)}>
                    Back
                  </Button>
                  <Button 
                    className="flex-1" 
                    onClick={() => submitMutation.mutate(formData)}
                    disabled={!formData.marketplace || !formData.screenshotUrl || submitMutation.isPending}
                    data-testid="button-submit-claim"
                  >
                    {submitMutation.isPending ? "Submitting..." : "Submit Claim"}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
