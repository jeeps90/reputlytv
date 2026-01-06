import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, Search, Filter, Calendar } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { format } from "date-fns";

interface AuditLog {
  id: number;
  action: string;
  actorUserId: number | null;
  actorEmail: string | null;
  targetType: string | null;
  targetId: string | null;
  targetName: string | null;
  organizationId: number | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

interface AuditLogsResponse {
  logs: AuditLog[];
  total: number;
}

const actionCategories = [
  { value: "all", label: "All Actions" },
  { value: "admin.login", label: "Admin Login" },
  { value: "admin.logout", label: "Admin Logout" },
  { value: "admin.user_viewed", label: "User Viewed" },
  { value: "admin.ticket_created", label: "Ticket Created" },
  { value: "admin.ticket_updated", label: "Ticket Updated" },
  { value: "admin.ticket_replied", label: "Ticket Reply" },
  { value: "admin.note_added", label: "Internal Note" },
  { value: "subscription.paused", label: "Subscription Paused" },
  { value: "subscription.resumed", label: "Subscription Resumed" },
  { value: "screen.force_sync", label: "Screen Force Sync" },
  { value: "screen.disabled", label: "Screen Disabled" },
  { value: "screen.enabled", label: "Screen Enabled" },
];

export default function AdminAuditLogsPage() {
  const [actionFilter, setActionFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const limit = 50;

  const queryParams = new URLSearchParams();
  if (actionFilter !== "all") queryParams.set("action", actionFilter);
  queryParams.set("page", String(page));
  queryParams.set("limit", String(limit));

  const { data, isLoading } = useQuery<AuditLogsResponse>({
    queryKey: ["/api/admin/audit-logs", `?${queryParams.toString()}`],
  });

  const getActionBadge = (action: string) => {
    if (action.startsWith("admin.login") || action.startsWith("admin.logout")) {
      return <Badge variant="outline">{action}</Badge>;
    }
    if (action.includes("ticket")) {
      return <Badge variant="default">{action}</Badge>;
    }
    if (action.includes("subscription")) {
      return <Badge variant="secondary">{action}</Badge>;
    }
    if (action.includes("screen")) {
      return <Badge variant="outline" className="border-blue-500 text-blue-500">{action}</Badge>;
    }
    return <Badge variant="secondary">{action}</Badge>;
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Audit Logs</h1>
        <p className="text-muted-foreground">
          Track all admin actions and system events
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="text-lg flex items-center gap-2">
              <ClipboardList className="w-5 h-5" />
              Activity Log
            </CardTitle>
            <div className="flex items-center gap-2">
              <Select value={actionFilter} onValueChange={setActionFilter}>
                <SelectTrigger className="w-48" data-testid="select-action-filter">
                  <Filter className="w-4 h-4 mr-2" />
                  <SelectValue placeholder="Filter by action" />
                </SelectTrigger>
                <SelectContent>
                  {actionCategories.map((cat) => (
                    <SelectItem key={cat.value} value={cat.value}>
                      {cat.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 10 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Actor</TableHead>
                    <TableHead>Target</TableHead>
                    <TableHead>Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.logs?.map((log) => (
                    <TableRow key={log.id} data-testid={`row-log-${log.id}`}>
                      <TableCell className="text-sm">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-3 h-3 text-muted-foreground" />
                          {format(new Date(log.createdAt), "MMM d, HH:mm:ss")}
                        </div>
                      </TableCell>
                      <TableCell>{getActionBadge(log.action)}</TableCell>
                      <TableCell>
                        {log.actorEmail ? (
                          <span className="text-sm">{log.actorEmail}</span>
                        ) : (
                          <span className="text-sm text-muted-foreground">System</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {log.targetType && log.targetName ? (
                          <div className="text-sm">
                            <Badge variant="outline" className="mr-2 text-xs">
                              {log.targetType}
                            </Badge>
                            {log.targetName}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {log.ipAddress && (
                          <span className="text-xs text-muted-foreground font-mono">
                            {log.ipAddress}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {(!data?.logs || data.logs.length === 0) && (
                <div className="text-center py-8 text-muted-foreground">
                  No audit logs found
                </div>
              )}

              <div className="flex items-center justify-between mt-4">
                <div className="text-sm text-muted-foreground">
                  Showing {data?.logs?.length ?? 0} of {data?.total ?? 0} entries
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page === 1}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(p => p + 1)}
                    disabled={!data || (data.logs?.length ?? 0) < limit}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
