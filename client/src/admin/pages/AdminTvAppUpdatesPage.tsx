import { useState, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { 
  Plus, Trash2, Loader2, AlertCircle, Upload, Smartphone, Clock, Copy, Download
} from "lucide-react";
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
import { Slider } from "@/components/ui/slider";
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
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface TvAppVersion {
  id: number;
  versionCode: number;
  versionName: string;
  apkUrl: string;
  releaseNotes: string | null;
  mandatory: boolean;
  isActive: boolean;
  rolloutPercentage: number;
  adoptionStats?: {
    installedCount: number;
    totalScreens: number;
    adoptionPercentage: number;
  };
  createdAt: string;
}

interface OtaStats {
  screensByVersion: { versionCode: number; count: number }[];
  failuresLast7Days: number;
  awaitingCheckIn: number;
}

function UploadVersionDialog({ onSuccess }: { onSuccess: () => void }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [versionCode, setVersionCode] = useState("");
  const [versionName, setVersionName] = useState("");
  const [releaseNotes, setReleaseNotes] = useState("");
  const [isMandatory, setIsMandatory] = useState(false);
  const [rolloutPercentage, setRolloutPercentage] = useState(100);
  const [apkFile, setApkFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetForm = () => {
    setVersionCode("");
    setVersionName("");
    setReleaseNotes("");
    setIsMandatory(false);
    setRolloutPercentage(100);
    setApkFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async () => {
    if (!apkFile || !versionCode || !versionName) {
      toast({
        title: "Missing required fields",
        description: "Please fill in all required fields and select an APK file.",
        variant: "destructive",
      });
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", apkFile);
      formData.append("versionCode", versionCode);
      formData.append("versionName", versionName);
      formData.append("releaseNotes", releaseNotes);
      formData.append("mandatory", String(isMandatory));
      formData.append("rolloutPercentage", String(rolloutPercentage));

      const response = await fetch("/api/admin/tv/app-versions", {
        method: "POST",
        body: formData,
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Upload failed");
      }

      toast({
        title: "Version uploaded",
        description: "The new TV app version has been uploaded successfully.",
      });
      setOpen(false);
      resetForm();
      onSuccess();
    } catch {
      toast({
        title: "Upload failed",
        description: "Failed to upload the APK. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.name.endsWith(".apk")) {
        toast({
          title: "Invalid file type",
          description: "Please select an APK file.",
          variant: "destructive",
        });
        return;
      }
      setApkFile(file);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button data-testid="button-upload-version">
          <Plus className="w-4 h-4 mr-2" />
          Upload Version
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Upload TV App Version</DialogTitle>
          <DialogDescription>
            Upload a new APK file and configure the version settings.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="apkFile">APK File *</Label>
            <div 
              className="border-2 border-dashed rounded-md p-4 text-center cursor-pointer hover-elevate"
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".apk"
                onChange={handleFileChange}
                className="hidden"
                data-testid="input-apk-file"
              />
              {apkFile ? (
                <div className="flex items-center justify-center gap-2">
                  <Smartphone className="w-5 h-5 text-primary" />
                  <span className="text-sm font-medium">{apkFile.name}</span>
                </div>
              ) : (
                <div className="space-y-1">
                  <Upload className="w-8 h-8 mx-auto text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">Click to select APK file</p>
                </div>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="versionCode">Version Code *</Label>
              <Input
                id="versionCode"
                type="number"
                placeholder="10"
                value={versionCode}
                onChange={(e) => setVersionCode(e.target.value)}
                data-testid="input-version-code"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="versionName">Version Name *</Label>
              <Input
                id="versionName"
                placeholder="2.0.0"
                value={versionName}
                onChange={(e) => setVersionName(e.target.value)}
                data-testid="input-version-name"
              />
            </div>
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
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Rollout Percentage</Label>
              <span className="text-sm font-medium">{rolloutPercentage}%</span>
            </div>
            <Slider
              value={[rolloutPercentage]}
              onValueChange={(value) => setRolloutPercentage(value[0])}
              min={0}
              max={100}
              step={1}
              data-testid="slider-rollout"
            />
            <p className="text-xs text-muted-foreground">
              Percentage of devices that will receive this update
            </p>
          </div>
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Mandatory Update</Label>
              <p className="text-sm text-muted-foreground">
                Force all devices to update immediately
              </p>
            </div>
            <Switch
              checked={isMandatory}
              onCheckedChange={setIsMandatory}
              data-testid="switch-mandatory"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button 
            onClick={handleSubmit}
            disabled={!versionCode || !versionName || !apkFile || isUploading}
            data-testid="button-submit-version"
          >
            {isUploading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Upload Version
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RolloutSlider({ 
  version, 
  onUpdate 
}: { 
  version: TvAppVersion; 
  onUpdate: (id: number, rollout: number) => void;
}) {
  const [value, setValue] = useState(version.rolloutPercentage);
  const [isDirty, setIsDirty] = useState(false);

  const handleChange = (newValue: number[]) => {
    setValue(newValue[0]);
    setIsDirty(newValue[0] !== version.rolloutPercentage);
  };

  const handleSave = () => {
    onUpdate(version.id, value);
    setIsDirty(false);
  };

  return (
    <div className="flex items-center gap-2 min-w-[140px]">
      <Slider
        value={[value]}
        onValueChange={handleChange}
        min={0}
        max={100}
        step={1}
        className="flex-1"
        data-testid={`slider-rollout-${version.id}`}
      />
      <span className="text-sm w-10 text-right">{value}%</span>
      {isDirty && (
        <Button 
          size="sm" 
          onClick={handleSave}
          data-testid={`button-save-rollout-${version.id}`}
        >
          Save
        </Button>
      )}
    </div>
  );
}

export default function TvAppUpdatesPage() {
  const { toast } = useToast();
  const [deleteVersionId, setDeleteVersionId] = useState<number | null>(null);
  const [showEnableOtaConfirm, setShowEnableOtaConfirm] = useState(false);

  const { data: otaEnabled, isLoading: isLoadingOta } = useQuery<{ enabled: boolean }>({
    queryKey: ["/api/admin/config/tv_ota_enabled"],
  });

  const { data: versions, isLoading: isLoadingVersions } = useQuery<TvAppVersion[]>({
    queryKey: ["/api/admin/tv/app-versions"],
  });

  const { data: otaStats, isLoading: isLoadingStats } = useQuery<OtaStats>({
    queryKey: ["/api/admin/tv/ota-stats"],
  });

  const toggleOta = useMutation({
    mutationFn: async (enabled: boolean) => {
      return apiRequest("POST", "/api/admin/config/tv_ota_enabled", { enabled });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/config/tv_ota_enabled"] });
      toast({
        title: "Setting updated",
        description: "OTA update feature has been updated.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update OTA setting.",
        variant: "destructive",
      });
    },
  });

  const toggleActive = useMutation({
    mutationFn: async ({ id, isActive }: { id: number; isActive: boolean }) => {
      return apiRequest("PATCH", `/api/admin/tv/app-versions/${id}`, { isActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tv/app-versions"] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update version status.",
        variant: "destructive",
      });
    },
  });

  const updateRollout = useMutation({
    mutationFn: async ({ id, rolloutPercentage }: { id: number; rolloutPercentage: number }) => {
      return apiRequest("PATCH", `/api/admin/tv/app-versions/${id}`, { rolloutPercentage });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tv/app-versions"] });
      toast({
        title: "Rollout updated",
        description: "The rollout percentage has been updated.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update rollout percentage.",
        variant: "destructive",
      });
    },
  });

  const deleteVersion = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest("DELETE", `/api/admin/tv/app-versions/${id}`);
    },
    onSuccess: () => {
      toast({
        title: "Version deleted",
        description: "The app version has been removed.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tv/app-versions"] });
      setDeleteVersionId(null);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete version. Only inactive versions can be deleted.",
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

  const handleRolloutUpdate = (id: number, rollout: number) => {
    updateRollout.mutate({ id, rolloutPercentage: rollout });
  };

  const versionToDelete = versions?.find((v) => v.id === deleteVersionId);

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold" data-testid="text-page-title">TV App Updates</h1>
          <p className="text-muted-foreground">
            Manage OTA updates for Exibit TV devices
          </p>
        </div>
        <UploadVersionDialog 
          onSuccess={() => queryClient.invalidateQueries({ queryKey: ["/api/admin/tv/app-versions"] })} 
        />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle>OTA Updates (Emergency Kill Switch)</CardTitle>
            <CardDescription>
              Enable or disable over-the-air updates for all TV devices
            </CardDescription>
          </div>
          <div className="flex items-center gap-3">
            {isLoadingOta ? (
              <Skeleton className="h-6 w-12" />
            ) : (
              <>
                <span className="text-sm text-muted-foreground">
                  {otaEnabled?.enabled ? "Enabled" : "Disabled"}
                </span>
                <Switch
                  checked={otaEnabled?.enabled ?? false}
                  onCheckedChange={(checked) => {
                    if (checked) {
                      setShowEnableOtaConfirm(true);
                    } else {
                      toggleOta.mutate(false);
                    }
                  }}
                  disabled={toggleOta.isPending}
                  data-testid="switch-ota-enabled"
                />
              </>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-start gap-2 p-3 rounded-md bg-amber-500/10 border border-amber-500/20">
            <AlertCircle className="h-4 w-4 text-amber-500 mt-0.5 flex-shrink-0" />
            <p className="text-sm text-amber-700 dark:text-amber-400">
              <strong>Keystore Warning:</strong> Only publish APKs signed with the original keystore. 
              Incorrect signing will permanently break OTA updates for affected devices.
            </p>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={showEnableOtaConfirm} onOpenChange={setShowEnableOtaConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Enable OTA Updates?</AlertDialogTitle>
            <AlertDialogDescription className="space-y-3">
              <p>
                Enabling OTA updates will allow devices to automatically download and install 
                new app versions based on rollout settings.
              </p>
              <div className="p-3 rounded-md bg-amber-500/10 border border-amber-500/20">
                <p className="text-sm text-amber-700 dark:text-amber-400">
                  <strong>Before enabling, ensure:</strong>
                </p>
                <ul className="text-sm text-amber-700 dark:text-amber-400 list-disc list-inside mt-1">
                  <li>APKs are signed with the verified original keystore</li>
                  <li>At least one test screen is enrolled for validation</li>
                  <li>SHA-256 checksum has been validated</li>
                </ul>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => {
                toggleOta.mutate(true);
                setShowEnableOtaConfirm(false);
              }}
              data-testid="button-confirm-enable-ota"
            >
              Enable OTA Updates
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card data-testid="card-screens-by-version">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Screens by Version</CardTitle>
            <Smartphone className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoadingStats ? (
              <Skeleton className="h-8 w-24" />
            ) : otaStats?.screensByVersion && otaStats.screensByVersion.length > 0 ? (
              <div className="space-y-2">
                {otaStats.screensByVersion.map((item) => (
                  <div key={item.versionCode} className="flex items-center justify-between" data-testid={`version-stat-${item.versionCode}`}>
                    <span className="text-sm text-muted-foreground">v{item.versionCode}</span>
                    <span className="text-lg font-bold" data-testid={`text-version-count-${item.versionCode}`}>{item.count}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No data available</p>
            )}
          </CardContent>
        </Card>

        <Card data-testid="card-update-failures">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Update Failures</CardTitle>
            <AlertCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoadingStats ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <>
                <div className="text-3xl font-bold" data-testid="text-failures-count">
                  {otaStats?.failuresLast7Days ?? 0}
                </div>
                <p className="text-xs text-muted-foreground">Last 7 days</p>
              </>
            )}
          </CardContent>
        </Card>

        <Card data-testid="card-awaiting-checkin">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Awaiting Check-in</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoadingStats ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <>
                <div className="text-3xl font-bold" data-testid="text-awaiting-count">
                  {otaStats?.awaitingCheckIn ?? 0}
                </div>
                <p className="text-xs text-muted-foreground">No check-in in 24 hours</p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Version History</CardTitle>
          <CardDescription>
            Manage TV app versions and their rollout configuration
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoadingVersions ? (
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
                  <TableHead>Release Date</TableHead>
                  <TableHead>APK Download</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Rollout %</TableHead>
                  <TableHead className="text-center">Mandatory</TableHead>
                  <TableHead className="text-right">Adoption</TableHead>
                  <TableHead className="w-[80px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {versions.map((version) => (
                  <TableRow key={version.id} data-testid={`row-version-${version.id}`}>
                    <TableCell>
                      <div className="font-medium" data-testid={`text-version-name-${version.id}`}>
                        {version.versionName}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        Code: {version.versionCode}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {formatDate(version.createdAt)}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <span className="text-xs text-muted-foreground font-mono truncate max-w-[140px]" title={`${window.location.origin}/d/${version.versionCode}`}>
                          /d/{version.versionCode}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            const domain = window.location.hostname === 'localhost' 
                              ? window.location.origin 
                              : 'https://exibit.tv';
                            navigator.clipboard.writeText(`${domain}/d/${version.versionCode}`);
                            toast({
                              title: "Copied!",
                              description: "Short download URL copied to clipboard",
                            });
                          }}
                          title="Copy short download URL"
                          data-testid={`button-copy-url-${version.id}`}
                        >
                          <Copy className="w-4 h-4" />
                        </Button>
                        <a
                          href={`/d/${version.versionCode}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Download APK"
                          data-testid={`link-download-${version.id}`}
                        >
                          <Button variant="ghost" size="icon">
                            <Download className="w-4 h-4" />
                          </Button>
                        </a>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge 
                        variant={version.isActive ? "default" : "secondary"}
                        data-testid={`badge-status-${version.id}`}
                      >
                        {version.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <RolloutSlider 
                        version={version} 
                        onUpdate={handleRolloutUpdate}
                      />
                    </TableCell>
                    <TableCell className="text-center">
                      <Switch
                        checked={version.mandatory}
                        disabled
                        data-testid={`switch-mandatory-${version.id}`}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <span 
                        className="font-medium"
                        data-testid={`text-adoption-${version.id}`}
                      >
                        {(version.adoptionStats?.installedCount ?? 0).toLocaleString()}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Switch
                          checked={version.isActive}
                          onCheckedChange={(checked) => 
                            toggleActive.mutate({ id: version.id, isActive: checked })
                          }
                          data-testid={`switch-active-${version.id}`}
                        />
                        {!version.isActive && (
                          <Button 
                            variant="ghost" 
                            size="icon"
                            onClick={() => setDeleteVersionId(version.id)}
                            data-testid={`button-delete-${version.id}`}
                          >
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-12">
              <AlertCircle className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium mb-2">No versions uploaded</h3>
              <p className="text-sm text-muted-foreground mb-4">
                Upload your first TV app version to enable OTA updates for devices.
              </p>
              <UploadVersionDialog 
                onSuccess={() => queryClient.invalidateQueries({ queryKey: ["/api/admin/tv/app-versions"] })} 
              />
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={deleteVersionId !== null} onOpenChange={(open) => !open && setDeleteVersionId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Version?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove version {versionToDelete?.versionName} from the system. 
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteVersionId && deleteVersion.mutate(deleteVersionId)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
