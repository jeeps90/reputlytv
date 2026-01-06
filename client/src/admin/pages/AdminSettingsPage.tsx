import { Settings, Shield, Bell, Database, Key } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { useAdminAuth } from "../contexts/AdminAuthContext";

export default function AdminSettingsPage() {
  const { user } = useAdminAuth();

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Admin Settings</h1>
        <p className="text-muted-foreground">
          System configuration and admin preferences
        </p>
      </div>

      <div className="flex items-center gap-2">
        <Badge variant="outline" className="gap-1">
          <Shield className="w-3 h-3" />
          Super Admin Access
        </Badge>
        <span className="text-sm text-muted-foreground">
          Logged in as {user?.email}
        </span>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="w-5 h-5" />
              Notifications
            </CardTitle>
            <CardDescription>Configure admin notification preferences</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium">New Ticket Alerts</div>
                <div className="text-sm text-muted-foreground">Get notified when new tickets are created</div>
              </div>
              <Switch data-testid="switch-ticket-alerts" />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium">Payment Failures</div>
                <div className="text-sm text-muted-foreground">Alert when subscriptions fail to renew</div>
              </div>
              <Switch data-testid="switch-payment-alerts" />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium">Screen Offline Alerts</div>
                <div className="text-sm text-muted-foreground">Notify when screens go offline for extended periods</div>
              </div>
              <Switch data-testid="switch-offline-alerts" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="w-5 h-5" />
              Security
            </CardTitle>
            <CardDescription>Security and access settings</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium">Two-Factor Authentication</div>
                <div className="text-sm text-muted-foreground">Require 2FA for all admin logins</div>
              </div>
              <Switch data-testid="switch-2fa" />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium">Session Timeout</div>
                <div className="text-sm text-muted-foreground">Auto logout after 30 minutes of inactivity</div>
              </div>
              <Switch defaultChecked data-testid="switch-session-timeout" />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium">IP Allowlist</div>
                <div className="text-sm text-muted-foreground">Restrict admin access to specific IPs</div>
              </div>
              <Switch data-testid="switch-ip-allowlist" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="w-5 h-5" />
              Data Management
            </CardTitle>
            <CardDescription>Database and data operations</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium">Export User Data</div>
                <div className="text-sm text-muted-foreground">Download all user data as CSV</div>
              </div>
              <Button variant="outline" size="sm" data-testid="button-export-users">
                Export
              </Button>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium">Export Audit Logs</div>
                <div className="text-sm text-muted-foreground">Download audit logs for compliance</div>
              </div>
              <Button variant="outline" size="sm" data-testid="button-export-logs">
                Export
              </Button>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium">Database Backup</div>
                <div className="text-sm text-muted-foreground">Last backup: Today at 3:00 AM</div>
              </div>
              <Badge variant="outline">Automatic</Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Key className="w-5 h-5" />
              API & Integrations
            </CardTitle>
            <CardDescription>External service configurations</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium">Stripe Integration</div>
                <div className="text-sm text-muted-foreground">Payment processing</div>
              </div>
              <Badge variant="default">Connected</Badge>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium">SendGrid Integration</div>
                <div className="text-sm text-muted-foreground">Email delivery</div>
              </div>
              <Badge variant="default">Connected</Badge>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium">Object Storage</div>
                <div className="text-sm text-muted-foreground">Media file storage</div>
              </div>
              <Badge variant="default">Connected</Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings className="w-5 h-5" />
            System Information
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <div className="text-sm text-muted-foreground">App Version</div>
              <div className="font-medium">1.0.0</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">Environment</div>
              <Badge variant="outline">Production</Badge>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">Server Status</div>
              <Badge variant="default">Healthy</Badge>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
