import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { 
  ArrowLeft, Download, Smartphone, Terminal, Copy, Check,
  Tv, Shield, Zap, RefreshCw
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";

interface ApkInfo {
  name: string;
  version: string;
  versionCode: number;
  filename: string;
  size: number;
  sha256: string;
  downloadUrl: string;
  available: boolean;
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast({
      title: "Copied!",
      description: `${label} copied to clipboard`,
    });
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Button 
      variant="ghost" 
      size="icon" 
      onClick={handleCopy}
      data-testid={`button-copy-${label.toLowerCase().replace(/\s/g, '-')}`}
    >
      {copied ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
    </Button>
  );
}

function CommandBlock({ command, label }: { command: string; label: string }) {
  return (
    <div className="flex items-center gap-2 bg-muted rounded-md p-3 font-mono text-sm">
      <code className="flex-1 overflow-x-auto whitespace-nowrap">{command}</code>
      <CopyButton text={command} label={label} />
    </div>
  );
}

export default function ReputlyTvPage() {
  const { toast } = useToast();

  const { data: apkInfo, isLoading } = useQuery<ApkInfo>({
    queryKey: ["/api/reputly-tv/info"],
  });

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="w-9 h-9" />
          <Skeleton className="h-8 w-48" />
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-start gap-4">
        <Link href="/dashboard">
          <Button variant="ghost" size="icon" data-testid="button-back">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold" data-testid="heading-page-title">
              Reputly TV App
            </h1>
            <Badge variant="secondary">Android</Badge>
          </div>
          <p className="text-muted-foreground mt-1">
            Native signage app for Fire TV and Android devices
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Tv className="w-5 h-5 text-primary" />
              <CardTitle className="text-lg">App Download</CardTitle>
            </div>
            <CardDescription>
              Download the Reputly TV app for your signage devices
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {apkInfo?.available ? (
              <>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-muted-foreground">App Name</p>
                    <p className="font-medium">{apkInfo.name}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Version</p>
                    <p className="font-medium">{apkInfo.version} (Build {apkInfo.versionCode})</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">File Size</p>
                    <p className="font-medium">{formatBytes(apkInfo.size)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Platform</p>
                    <p className="font-medium">Android / Fire TV</p>
                  </div>
                </div>

                <div className="pt-2">
                  <p className="text-xs text-muted-foreground mb-1">SHA-256 Checksum</p>
                  <div className="flex items-center gap-2 bg-muted rounded-md p-2 font-mono text-xs">
                    <code className="flex-1 overflow-x-auto whitespace-nowrap truncate">
                      {apkInfo.sha256}
                    </code>
                    <CopyButton text={apkInfo.sha256} label="Checksum" />
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <Button asChild className="flex-1" data-testid="button-download-apk">
                    <a href={apkInfo.downloadUrl} download>
                      <Download className="w-4 h-4 mr-2" />
                      Download APK
                    </a>
                  </Button>
                </div>

                <div className="pt-2">
                  <p className="text-xs text-muted-foreground mb-1">Direct Download URL</p>
                  <CommandBlock 
                    command={`${window.location.origin}${apkInfo.downloadUrl}`}
                    label="Download URL"
                  />
                </div>
              </>
            ) : (
              <div className="text-center py-8 text-muted-foreground border-2 border-dashed rounded-lg">
                <Smartphone className="w-10 h-10 mx-auto mb-3 opacity-50" />
                <p className="text-sm font-medium">APK Not Available</p>
                <p className="text-xs mt-1">
                  The APK file has not been uploaded yet.
                </p>
                <p className="text-xs mt-2">
                  Build the app locally and upload to /public/downloads/
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Terminal className="w-5 h-5 text-primary" />
              <CardTitle className="text-lg">Installation Guide</CardTitle>
            </div>
            <CardDescription>
              How to install Reputly TV on your Fire TV device
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div>
                <p className="font-medium text-sm mb-2">1. Enable Developer Options</p>
                <p className="text-xs text-muted-foreground">
                  Settings → My Fire TV → About → Click "Fire TV Stick" 7 times
                </p>
              </div>

              <div>
                <p className="font-medium text-sm mb-2">2. Enable ADB Debugging</p>
                <p className="text-xs text-muted-foreground">
                  Settings → My Fire TV → Developer Options → ADB Debugging → ON
                </p>
              </div>

              <div>
                <p className="font-medium text-sm mb-2">3. Connect via ADB</p>
                <CommandBlock 
                  command="adb connect <FIRE_TV_IP>:5555"
                  label="ADB Connect"
                />
              </div>

              <div>
                <p className="font-medium text-sm mb-2">4. Install the APK</p>
                <CommandBlock 
                  command="adb install reputly-tv.apk"
                  label="ADB Install"
                />
              </div>

              <div>
                <p className="font-medium text-sm mb-2">5. Update Existing Installation</p>
                <CommandBlock 
                  command="adb install -r reputly-tv.apk"
                  label="ADB Update"
                />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-primary" />
              <CardTitle className="text-sm">Kiosk Mode</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              The app runs in fullscreen kiosk mode. Back button and home button are disabled to prevent accidental exit.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-primary" />
              <CardTitle className="text-sm">Auto-Start</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              The app automatically launches when the device boots up. No user interaction required.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-primary" />
              <CardTitle className="text-sm">Auto-Refresh</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Content refreshes every 5 minutes. On network reconnection, the app automatically reloads.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">How It Works</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h4 className="font-medium text-sm mb-2">Screen Token Configuration</h4>
              <p className="text-xs text-muted-foreground">
                Each APK is built with a specific screen token hardcoded. The app loads the player URL 
                for that screen automatically. To change screens, you need to rebuild the APK with a 
                different token.
              </p>
            </div>
            <div>
              <h4 className="font-medium text-sm mb-2">Content Management</h4>
              <p className="text-xs text-muted-foreground">
                All content is managed through this CMS. Add media to your screen's playlist, 
                configure schedules, and the Fire TV will display updated content automatically 
                within 60 seconds.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
