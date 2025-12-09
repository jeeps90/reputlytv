import { useQuery, useMutation } from "@tanstack/react-query";
import { Link } from "wouter";
import { 
  ArrowLeft, Plus, Trash2, Loader2, RefreshCw, AlertCircle, Check, X
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface AppVersion {
  id: number;
  versionCode: number;
  versionName: string;
  apkUrl: string;
  forceUpdate: boolean;
  releaseNotes: string | null;
  isActive: boolean;
  createdAt: string;
}

function CreateVersionDialog() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [versionCode, setVersionCode] = useState("");
  const [versionName, setVersionName] = useState("");
  const [apkUrl, setApkUrl] = useState("https://tv.reputly.ai/downloads/reputly-tv.apk");
  const [forceUpdate, setForceUpdate] = useState(false);
  const [releaseNotes, setReleaseNotes] = useState("");
  const [isActive, setIsActive] = useState(true);

  const createVersion = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", "/api/admin/app-versions", {
        versionCode: parseInt(versionCode),
        versionName,
        apkUrl,
        forceUpdate,
        releaseNotes: releaseNotes || null,
        isActive,
      });
    },
    onSuccess: () => {
      toast({
        title: "Version Created",
        description: "The new app version has been registered.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/app-versions"] });
      setOpen(false);
      resetForm();
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create version. Please try again.",
        variant: "destructive",
      });
    },
  });

  const resetForm = () => {
    setVersionCode("");
    setVersionName("");
    setApkUrl("https://tv.reputly.ai/downloads/reputly-tv.apk");
    setForceUpdate(false);
    setReleaseNotes("");
    setIsActive(true);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button data-testid="button-create-version">
          <Plus className="w-4 h-4 mr-2" />
          New Version
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Register App Version</DialogTitle>
          <DialogDescription>
            Add a new version for OTA updates. Devices will check this endpoint to determine if an update is available.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="versionCode">Version Code</Label>
              <Input
                id="versionCode"
                type="number"
                placeholder="7"
                value={versionCode}
                onChange={(e) => setVersionCode(e.target.value)}
                data-testid="input-version-code"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="versionName">Version Name</Label>
              <Input
                id="versionName"
                placeholder="1.6.0"
                value={versionName}
                onChange={(e) => setVersionName(e.target.value)}
                data-testid="input-version-name"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="apkUrl">APK Download URL</Label>
            <Input
              id="apkUrl"
              placeholder="https://tv.reputly.ai/downloads/reputly-tv.apk"
              value={apkUrl}
              onChange={(e) => setApkUrl(e.target.value)}
              data-testid="input-apk-url"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="releaseNotes">Release Notes</Label>
            <Textarea
              id="releaseNotes"
              placeholder="Bug fixes and performance improvements"
              value={releaseNotes}
              onChange={(e) => setReleaseNotes(e.target.value)}
              data-testid="input-release-notes"
            />
          </div>
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Force Update</Label>
              <p className="text-sm text-muted-foreground">
                Block playback until update is installed
              </p>
            </div>
            <Switch
              checked={forceUpdate}
              onCheckedChange={setForceUpdate}
              data-testid="switch-force-update"
            />
          </div>
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Active</Label>
              <p className="text-sm text-muted-foreground">
                Make this the latest available version
              </p>
            </div>
            <Switch
              checked={isActive}
              onCheckedChange={setIsActive}
              data-testid="switch-active"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button 
            onClick={() => createVersion.mutate()}
            disabled={!versionCode || !versionName || !apkUrl || createVersion.isPending}
            data-testid="button-submit-version"
          >
            {createVersion.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Create Version
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function AppUpdatesPage() {
  const { toast } = useToast();

  const { data: versions, isLoading } = useQuery<AppVersion[]>({
    queryKey: ["/api/admin/app-versions"],
  });

  const toggleActive = useMutation({
    mutationFn: async ({ id, isActive }: { id: number; isActive: boolean }) => {
      return apiRequest("PATCH", `/api/admin/app-versions/${id}`, { isActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/app-versions"] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update version status.",
        variant: "destructive",
      });
    },
  });

  const toggleForceUpdate = useMutation({
    mutationFn: async ({ id, forceUpdate }: { id: number; forceUpdate: boolean }) => {
      return apiRequest("PATCH", `/api/admin/app-versions/${id}`, { forceUpdate });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/app-versions"] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update force update status.",
        variant: "destructive",
      });
    },
  });

  const deleteVersion = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest("DELETE", `/api/admin/app-versions/${id}`);
    },
    onSuccess: () => {
      toast({
        title: "Version Deleted",
        description: "The app version has been removed.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/app-versions"] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete version.",
        variant: "destructive",
      });
    },
  });

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center gap-4">
        <Link href="/admin/reputly-tv">
          <Button variant="ghost" size="icon" data-testid="button-back">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-semibold">App Updates</h1>
          <p className="text-muted-foreground">
            Manage OTA updates for deployed Reputly TV devices
          </p>
        </div>
        <CreateVersionDialog />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <RefreshCw className="w-5 h-5" />
            Version History
          </CardTitle>
          <CardDescription>
            Registered app versions for OTA distribution. The highest active version code will be served to devices.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : versions && versions.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Version</TableHead>
                  <TableHead>Release Notes</TableHead>
                  <TableHead className="text-center">Force</TableHead>
                  <TableHead className="text-center">Active</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="w-[50px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {versions.map((version) => (
                  <TableRow key={version.id} data-testid={`row-version-${version.id}`}>
                    <TableCell>
                      <div className="font-medium">{version.versionName}</div>
                      <div className="text-sm text-muted-foreground">
                        Code: {version.versionCode}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[200px]">
                      <p className="text-sm truncate">
                        {version.releaseNotes || "—"}
                      </p>
                    </TableCell>
                    <TableCell className="text-center">
                      <Switch
                        checked={version.forceUpdate}
                        onCheckedChange={(checked) => 
                          toggleForceUpdate.mutate({ id: version.id, forceUpdate: checked })
                        }
                        data-testid={`switch-force-${version.id}`}
                      />
                    </TableCell>
                    <TableCell className="text-center">
                      <Switch
                        checked={version.isActive}
                        onCheckedChange={(checked) => 
                          toggleActive.mutate({ id: version.id, isActive: checked })
                        }
                        data-testid={`switch-active-${version.id}`}
                      />
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {formatDate(version.createdAt)}
                    </TableCell>
                    <TableCell>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" data-testid={`button-delete-${version.id}`}>
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete Version?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This will remove version {version.versionName} from the update registry. 
                              Devices will no longer be notified about this version.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => deleteVersion.mutate(version.id)}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-12">
              <AlertCircle className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium mb-2">No versions registered</h3>
              <p className="text-sm text-muted-foreground mb-4">
                Register your first app version to enable OTA updates for deployed devices.
              </p>
              <CreateVersionDialog />
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>How OTA Updates Work</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h4 className="font-medium flex items-center gap-2">
                <Check className="w-4 h-4 text-green-500" />
                Optional Updates
              </h4>
              <p className="text-sm text-muted-foreground">
                When Force Update is OFF, devices show a non-blocking banner. Users can choose to update later.
              </p>
            </div>
            <div className="space-y-2">
              <h4 className="font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-orange-500" />
                Forced Updates
              </h4>
              <p className="text-sm text-muted-foreground">
                When Force Update is ON, devices block playback until the update is installed. Use for critical fixes.
              </p>
            </div>
          </div>
          <div className="pt-4 border-t">
            <h4 className="font-medium mb-2">API Endpoint</h4>
            <code className="bg-muted px-2 py-1 rounded text-sm">
              GET /api/app-version
            </code>
            <p className="text-sm text-muted-foreground mt-2">
              Devices poll this endpoint on startup to check for available updates.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
