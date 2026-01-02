import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link } from "wouter";
import { Plus, Monitor, MoreVertical, Pencil, Trash2, Copy, ExternalLink, Wifi, WifiOff, Lock, CreditCard, Tv } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { getPlayerUrl } from "@/lib/playerUrl";
import type { Screen } from "@shared/schema";

interface SubscriptionStatus {
  status: string;
  screenLimit: number;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
}

function UpgradeModal({ 
  open, 
  onOpenChange,
  currentScreens,
  screenLimit
}: { 
  open: boolean; 
  onOpenChange: (open: boolean) => void;
  currentScreens: number;
  screenLimit: number;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
              <Lock className="w-6 h-6 text-amber-600" />
            </div>
            <div>
              <DialogTitle>Screen Limit Reached</DialogTitle>
              <DialogDescription className="mt-1">
                Your plan includes {screenLimit} screen{screenLimit !== 1 ? 's' : ''}.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="bg-muted/50 rounded-lg p-4">
            <p className="text-sm text-muted-foreground mb-2">To add another screen:</p>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold">$5</span>
              <span className="text-muted-foreground">per screen / month</span>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Each screen represents one TV or display device. You can add or remove screens anytime from your billing settings.
          </p>
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Link href="/subscription">
            <Button data-testid="button-add-screen-upgrade">
              <CreditCard className="w-4 h-4 mr-2" />
              Add Screen ($5/month)
            </Button>
          </Link>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const screenFormSchema = z.object({
  name: z.string().min(1, "Name is required").max(100, "Name must be less than 100 characters"),
  description: z.string().max(500, "Description must be less than 500 characters").optional(),
  isActive: z.boolean().default(true),
});

type ScreenFormData = z.infer<typeof screenFormSchema>;

function ScreenCard({ screen, canEdit }: { screen: Screen; canEdit: boolean }) {
  const { toast } = useToast();
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);

  const playerUrl = getPlayerUrl(screen.token);

  const copyPlayerUrl = () => {
    navigator.clipboard.writeText(playerUrl);
    toast({
      title: "Copied!",
      description: "Player URL copied to clipboard",
    });
  };

  const deleteMutation = useMutation({
    mutationFn: () => apiRequest("DELETE", `/api/screens/${screen.id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/screens"] });
      toast({
        title: "Screen deleted",
        description: "The screen has been deleted successfully.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete the screen.",
        variant: "destructive",
      });
    },
  });

  return (
    <>
      <Card className="hover-elevate" data-testid={`card-screen-${screen.id}`}>
        <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3">
          <div className="flex items-start gap-3 flex-1 min-w-0">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
              screen.isActive ? 'bg-primary/10' : 'bg-muted'
            }`}>
              <Monitor className={`w-5 h-5 ${
                screen.isActive ? 'text-primary' : 'text-muted-foreground'
              }`} />
            </div>
            <div className="min-w-0 flex-1">
              <CardTitle className="text-lg truncate" data-testid={`text-screen-name-${screen.id}`}>
                {screen.name}
              </CardTitle>
              {screen.description && (
                <CardDescription className="mt-1 line-clamp-2">
                  {screen.description}
                </CardDescription>
              )}
            </div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" data-testid={`button-screen-menu-${screen.id}`}>
                <MoreVertical className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {canEdit && (
                <DropdownMenuItem onClick={() => setShowEditDialog(true)}>
                  <Pencil className="w-4 h-4 mr-2" />
                  Edit
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={copyPlayerUrl}>
                <Copy className="w-4 h-4 mr-2" />
                Copy Player URL
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={playerUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="w-4 h-4 mr-2" />
                  Open Player
                </a>
              </DropdownMenuItem>
              {canEdit && (
                <DropdownMenuItem
                  className="text-destructive"
                  onClick={() => setShowDeleteDialog(true)}
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Delete
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge 
              variant={screen.isActive ? "default" : "secondary"}
              className="gap-1.5"
            >
              <span className={`w-1.5 h-1.5 rounded-full ${
                screen.isActive ? 'bg-primary-foreground' : 'bg-muted-foreground'
              }`} />
              {screen.isActive ? 'Active' : 'Inactive'}
            </Badge>
            <Badge 
              variant={screen.isOnline ? "default" : "outline"}
              className={`gap-1.5 ${screen.isOnline ? 'bg-green-500/10 text-green-600 dark:text-green-400 border-green-500/30' : ''}`}
            >
              {screen.isOnline ? (
                <Wifi className="w-3 h-3" />
              ) : (
                <WifiOff className="w-3 h-3" />
              )}
              {screen.isOnline ? 'Online' : 'Offline'}
            </Badge>
            <Badge variant="outline" className="font-mono text-xs">
              {screen.token}
            </Badge>
          </div>
          <div className="mt-4">
            <Link href={`/screens/${screen.id}`}>
              <Button variant="outline" size="sm" className="w-full" data-testid={`button-manage-screen-${screen.id}`}>
                Manage Screen
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Screen</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{screen.name}"? This action cannot be undone.
              All playlist assignments and schedule rules for this screen will also be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteMutation.mutate()}
              className="bg-destructive text-destructive-foreground"
              data-testid="button-confirm-delete"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <EditScreenDialog
        screen={screen}
        open={showEditDialog}
        onOpenChange={setShowEditDialog}
      />
    </>
  );
}

function EditScreenDialog({ 
  screen, 
  open, 
  onOpenChange 
}: { 
  screen: Screen; 
  open: boolean; 
  onOpenChange: (open: boolean) => void;
}) {
  const { toast } = useToast();
  
  const form = useForm<ScreenFormData>({
    resolver: zodResolver(screenFormSchema),
    defaultValues: {
      name: screen.name,
      description: screen.description || "",
      isActive: screen.isActive,
    },
  });

  const updateMutation = useMutation({
    mutationFn: (data: ScreenFormData) =>
      apiRequest("PATCH", `/api/screens/${screen.id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/screens"] });
      toast({
        title: "Screen updated",
        description: "The screen has been updated successfully.",
      });
      onOpenChange(false);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update the screen.",
        variant: "destructive",
      });
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Screen</DialogTitle>
          <DialogDescription>
            Update the screen details below.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit((data) => updateMutation.mutate(data))} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Lobby Display" data-testid="input-edit-screen-name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description (optional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Main lobby Samsung display"
                      className="resize-none"
                      data-testid="input-edit-screen-description"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between rounded-lg border p-4">
                  <div className="space-y-0.5">
                    <FormLabel className="text-base">Active</FormLabel>
                    <p className="text-sm text-muted-foreground">
                      Enable or disable this screen
                    </p>
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      data-testid="switch-edit-screen-active"
                    />
                  </FormControl>
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={updateMutation.isPending}
                data-testid="button-save-screen"
              >
                {updateMutation.isPending ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function CreateScreenDialog({ 
  open, 
  onOpenChange 
}: { 
  open: boolean; 
  onOpenChange: (open: boolean) => void;
}) {
  const { toast } = useToast();
  
  const form = useForm<ScreenFormData>({
    resolver: zodResolver(screenFormSchema),
    defaultValues: {
      name: "",
      description: "",
      isActive: true,
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: ScreenFormData) =>
      apiRequest("POST", "/api/screens", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/screens"] });
      toast({
        title: "Screen created",
        description: "The new screen has been created successfully.",
      });
      form.reset();
      onOpenChange(false);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create the screen.",
        variant: "destructive",
      });
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add New Screen</DialogTitle>
          <DialogDescription>
            Create a new display screen to show your content.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit((data) => createMutation.mutate(data))} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Lobby Display" data-testid="input-new-screen-name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description (optional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Main lobby Samsung display"
                      className="resize-none"
                      data-testid="input-new-screen-description"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between rounded-lg border p-4">
                  <div className="space-y-0.5">
                    <FormLabel className="text-base">Active</FormLabel>
                    <p className="text-sm text-muted-foreground">
                      Enable this screen immediately
                    </p>
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      data-testid="switch-new-screen-active"
                    />
                  </FormControl>
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={createMutation.isPending}
                data-testid="button-create-screen"
              >
                {createMutation.isPending ? "Creating..." : "Create Screen"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export default function ScreensPage() {
  const { user } = useAuth();
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  
  // Allow admin, editor, and customer (org owner) to manage screens
  const canEdit = user?.role === "admin" || user?.role === "editor" || user?.role === "customer";

  const { data: screens, isLoading } = useQuery<Screen[]>({
    queryKey: ["/api/screens"],
  });

  const { data: subscription, isLoading: subscriptionLoading } = useQuery<SubscriptionStatus>({
    queryKey: ["/api/subscription/status"],
  });

  const screenCount = screens?.length ?? 0;
  const screenLimit = subscription?.screenLimit ?? 0;
  const isAtLimit = screenCount >= screenLimit;
  const isSubscribed = subscription?.status === "active" || subscription?.status === "trialing";
  const isDataReady = !subscriptionLoading && subscription !== undefined;
  
  // Admin users are exempt from all subscription requirements
  const isAdmin = user?.role === "admin";

  const handleAddScreen = () => {
    // Admin users can always add screens without subscription
    if (isAdmin) {
      setShowCreateDialog(true);
      return;
    }
    
    // Wait for subscription data before making decisions
    if (!isDataReady) return;
    
    if (!isSubscribed) {
      // Redirect to subscription page if not subscribed
      window.location.href = "/subscription";
      return;
    }
    if (isAtLimit) {
      setShowUpgradeModal(true);
    } else {
      setShowCreateDialog(true);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="heading-screens">Screens</h1>
          <p className="text-muted-foreground mt-1">
            {canEdit ? "Manage your digital display screens" : "View your digital display screens"}
            {!isAdmin && isSubscribed && screenLimit > 0 && (
              <span className="ml-2 text-xs">
                ({screenCount} of {screenLimit} used)
              </span>
            )}
          </p>
        </div>
        {canEdit && (
          <div className="flex items-center gap-2">
            <Link href="/pair">
              <Button 
                variant="outline"
                data-testid="button-link-tv"
              >
                <Tv className="w-4 h-4 mr-2" />
                Link TV
              </Button>
            </Link>
            <Button 
              onClick={handleAddScreen} 
              disabled={!isAdmin && !isDataReady}
              data-testid="button-add-screen"
            >
              <Plus className="w-4 h-4 mr-2" />
              {!isAdmin && subscriptionLoading ? "Loading..." : "Add Screen"}
            </Button>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardHeader>
                <div className="flex items-start gap-3">
                  <Skeleton className="w-10 h-10 rounded-lg" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-5 w-32" />
                    <Skeleton className="h-4 w-full" />
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex gap-2">
                  <Skeleton className="h-5 w-16" />
                  <Skeleton className="h-5 w-20" />
                </div>
                <Skeleton className="h-9 w-full mt-4" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : screens?.length === 0 ? (
        <Card className="p-12">
          <div className="text-center">
            <Monitor className="w-16 h-16 mx-auto mb-4 text-muted-foreground opacity-50" />
            <h2 className="text-xl font-semibold mb-2">No screens yet</h2>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Create your first screen to start displaying content on your TV or display.
            </p>
            {canEdit && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                  <Link href="/pair">
                    <Button 
                      size="lg"
                      data-testid="button-link-first-tv"
                    >
                      <Tv className="w-4 h-4 mr-2" />
                      Link TV Screen
                    </Button>
                  </Link>
                  <span className="text-muted-foreground">or</span>
                  <Button 
                    onClick={handleAddScreen} 
                    disabled={!isDataReady}
                    size="lg"
                    variant="outline"
                    data-testid="button-add-first-screen"
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    {subscriptionLoading ? "Loading..." : "Create Manually"}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Link your TV using the code shown on screen, or create a screen manually.
                </p>
              </div>
            )}
          </div>
        </Card>
      ) : (
        <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          {screens?.map((screen) => (
            <ScreenCard key={screen.id} screen={screen} canEdit={canEdit} />
          ))}
        </div>
      )}

      <CreateScreenDialog
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
      />
      
      <UpgradeModal
        open={showUpgradeModal}
        onOpenChange={setShowUpgradeModal}
        currentScreens={screenCount}
        screenLimit={screenLimit}
      />
    </div>
  );
}
