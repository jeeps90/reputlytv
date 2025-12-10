import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { CheckCircle, XCircle, Clock, Image, ExternalLink, Settings } from "lucide-react";
import { format } from "date-fns";

interface ReviewClaim {
  id: number;
  userId: number;
  organizationId: number | null;
  status: "pending" | "approved" | "rejected";
  marketplace: string;
  orderId: string | null;
  reviewUrl: string | null;
  rating: number | null;
  reviewText: string | null;
  screenshotUrl: string;
  requestedMonths: number;
  awardedMonths: number | null;
  notesAdmin: string | null;
  approvedAt: string | null;
  approvedByUserId: number | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
  userEmail: string | null;
}

export default function AdminReviewRewardsPage() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("pending");
  const [selectedClaim, setSelectedClaim] = useState<ReviewClaim | null>(null);
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [imagePreviewOpen, setImagePreviewOpen] = useState(false);

  const { data: config } = useQuery<{ enabled: boolean; months: number }>({
    queryKey: ["/api/admin/review-rewards/config"],
  });

  const { data: claims = [], isLoading } = useQuery<ReviewClaim[]>({
    queryKey: ["/api/admin/review-rewards", activeTab !== "all" ? activeTab : undefined],
  });

  const updateConfigMutation = useMutation({
    mutationFn: (data: { enabled?: boolean; months?: number }) =>
      apiRequest("POST", "/api/admin/review-rewards/config", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/review-rewards/config"] });
      toast({ title: "Settings updated" });
    },
  });

  const approveMutation = useMutation({
    mutationFn: (claimId: number) =>
      apiRequest("POST", `/api/admin/review-rewards/${claimId}/approve`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/review-rewards"] });
      toast({ title: "Claim approved", description: "The user has been notified via email." });
      setSelectedClaim(null);
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to approve claim", variant: "destructive" });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ claimId, reason }: { claimId: number; reason: string }) =>
      apiRequest("POST", `/api/admin/review-rewards/${claimId}/reject`, { reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/review-rewards"] });
      toast({ title: "Claim rejected", description: "The user has been notified via email." });
      setSelectedClaim(null);
      setRejectDialogOpen(false);
      setRejectionReason("");
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to reject claim", variant: "destructive" });
    },
  });

  const filteredClaims = claims.filter(c => {
    if (activeTab === "all") return true;
    return c.status === activeTab;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return <Badge variant="outline" className="gap-1"><Clock className="w-3 h-3" />Pending</Badge>;
      case "approved":
        return <Badge className="gap-1 bg-green-600"><CheckCircle className="w-3 h-3" />Approved</Badge>;
      case "rejected":
        return <Badge variant="destructive" className="gap-1"><XCircle className="w-3 h-3" />Rejected</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Review Rewards</h1>
          <p className="text-muted-foreground">Manage Amazon review reward claims</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings className="w-5 h-5" />
            Program Settings
          </CardTitle>
          <CardDescription>Configure the review reward program</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Enable Review Rewards</Label>
              <p className="text-sm text-muted-foreground">Allow users to claim free months for reviews</p>
            </div>
            <Switch
              checked={config?.enabled ?? false}
              onCheckedChange={(checked) => updateConfigMutation.mutate({ enabled: checked })}
              data-testid="switch-enable-rewards"
            />
          </div>
          <div className="flex items-center gap-4">
            <div className="space-y-0.5 flex-1">
              <Label>Reward Months</Label>
              <p className="text-sm text-muted-foreground">Number of free months to award</p>
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min="1"
                max="12"
                value={config?.months ?? 1}
                onChange={(e) => updateConfigMutation.mutate({ months: parseInt(e.target.value) })}
                className="w-20"
                data-testid="input-reward-months"
              />
              <span className="text-sm text-muted-foreground">months</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Claims</CardTitle>
          <CardDescription>
            {claims.filter(c => c.status === "pending").length} pending claims
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="mb-4">
              <TabsTrigger value="pending" data-testid="tab-pending">
                Pending ({claims.filter(c => c.status === "pending").length})
              </TabsTrigger>
              <TabsTrigger value="approved" data-testid="tab-approved">
                Approved ({claims.filter(c => c.status === "approved").length})
              </TabsTrigger>
              <TabsTrigger value="rejected" data-testid="tab-rejected">
                Rejected ({claims.filter(c => c.status === "rejected").length})
              </TabsTrigger>
              <TabsTrigger value="all" data-testid="tab-all">
                All ({claims.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value={activeTab} className="mt-0">
              {isLoading ? (
                <div className="text-center py-8 text-muted-foreground">Loading...</div>
              ) : filteredClaims.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No {activeTab === "all" ? "" : activeTab} claims found
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredClaims.map((claim) => (
                    <div 
                      key={claim.id} 
                      className="border rounded-lg p-4 hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-2">
                            {getStatusBadge(claim.status)}
                            <span className="text-sm text-muted-foreground">
                              {format(new Date(claim.createdAt), "MMM d, yyyy 'at' h:mm a")}
                            </span>
                          </div>
                          <p className="font-medium truncate">{claim.userEmail || `User #${claim.userId}`}</p>
                          <p className="text-sm text-muted-foreground">
                            {claim.marketplace} {claim.orderId && `- Order: ${claim.orderId}`}
                          </p>
                          {claim.rating && (
                            <div className="flex items-center gap-1 mt-1">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <span 
                                  key={i} 
                                  className={`text-lg ${i < claim.rating! ? 'text-yellow-500' : 'text-gray-300'}`}
                                >
                                  ★
                                </span>
                              ))}
                            </div>
                          )}
                          {claim.rejectionReason && (
                            <p className="text-sm text-red-600 mt-2">
                              Rejection: {claim.rejectionReason}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedClaim(claim);
                              setImagePreviewOpen(true);
                            }}
                            data-testid={`button-view-screenshot-${claim.id}`}
                          >
                            <Image className="w-4 h-4 mr-1" />
                            View
                          </Button>
                          {claim.status === "pending" && (
                            <>
                              <Button
                                size="sm"
                                onClick={() => approveMutation.mutate(claim.id)}
                                disabled={approveMutation.isPending}
                                data-testid={`button-approve-${claim.id}`}
                              >
                                <CheckCircle className="w-4 h-4 mr-1" />
                                Approve
                              </Button>
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={() => {
                                  setSelectedClaim(claim);
                                  setRejectDialogOpen(true);
                                }}
                                data-testid={`button-reject-${claim.id}`}
                              >
                                <XCircle className="w-4 h-4 mr-1" />
                                Reject
                              </Button>
                            </>
                          )}
                          {claim.reviewUrl && (
                            <a href={claim.reviewUrl} target="_blank" rel="noopener noreferrer">
                              <Button variant="ghost" size="sm">
                                <ExternalLink className="w-4 h-4" />
                              </Button>
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <Dialog open={imagePreviewOpen} onOpenChange={setImagePreviewOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Review Screenshot</DialogTitle>
            <DialogDescription>
              {selectedClaim?.userEmail} - {selectedClaim?.marketplace}
            </DialogDescription>
          </DialogHeader>
          {selectedClaim?.screenshotUrl && (
            <img 
              src={selectedClaim.screenshotUrl} 
              alt="Review screenshot" 
              className="w-full rounded-lg"
            />
          )}
          {selectedClaim?.reviewText && (
            <div className="bg-muted p-4 rounded-lg">
              <p className="text-sm font-medium mb-1">Review Text:</p>
              <p className="text-sm text-muted-foreground">{selectedClaim.reviewText}</p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Claim</DialogTitle>
            <DialogDescription>
              Please provide a reason for rejecting this claim. This will be shared with the user.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="rejection-reason">Rejection Reason</Label>
              <Textarea
                id="rejection-reason"
                placeholder="e.g., Screenshot does not show a valid review, Review appears to be for a different product..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                className="min-h-[100px]"
                data-testid="input-rejection-reason"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (selectedClaim && rejectionReason) {
                  rejectMutation.mutate({ claimId: selectedClaim.id, reason: rejectionReason });
                }
              }}
              disabled={!rejectionReason || rejectMutation.isPending}
              data-testid="button-confirm-reject"
            >
              {rejectMutation.isPending ? "Rejecting..." : "Reject Claim"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
