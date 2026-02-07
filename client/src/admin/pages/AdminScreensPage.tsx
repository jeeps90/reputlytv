import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearch } from "wouter";
import { Monitor, Search, Filter, ChevronRight, Wifi, WifiOff, Power } from "lucide-react";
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

interface AdminScreen {
  id: number;
  name: string;
  token: string;
  isActive: boolean;
  isOnline: boolean;
  isCanary: boolean;
  isPaired: boolean;
  lastHeartbeat: string | null;
  organizationId: number | null;
  deviceModel: string | null;
  appVersion: string | null;
  organization?: {
    id: number;
    name: string;
  };
}

interface ScreensResponse {
  screens: AdminScreen[];
  total: number;
}

export default function AdminScreensPage() {
  const searchString = useSearch();
  const urlParams = new URLSearchParams(searchString);
  const initialOrgId = urlParams.get("organizationId") || "";

  const [search, setSearch] = useState("");
  const [onlineFilter, setOnlineFilter] = useState<string>("all");
  const [pairedFilter, setPairedFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const limit = 20;

  const queryParams = new URLSearchParams();
  if (initialOrgId) queryParams.set("organizationId", initialOrgId);
  if (onlineFilter !== "all") queryParams.set("isOnline", onlineFilter);
  if (pairedFilter !== "all") queryParams.set("isPaired", pairedFilter);
  queryParams.set("page", String(page));
  queryParams.set("limit", String(limit));

  const { data, isLoading } = useQuery<ScreensResponse>({
    queryKey: ["/api/admin/screens", `?${queryParams.toString()}`],
  });

  const filteredScreens = data?.screens?.filter(screen => 
    !search || 
    screen.name.toLowerCase().includes(search.toLowerCase()) ||
    screen.token.toLowerCase().includes(search.toLowerCase())
  ) ?? [];

  const onlineCount = data?.screens?.filter(s => s.isOnline).length ?? 0;
  const offlineCount = data?.screens?.filter(s => !s.isOnline).length ?? 0;

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Screens</h1>
        <p className="text-muted-foreground">
          View and manage all screens across organizations
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Screens</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{data?.total ?? 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Wifi className="w-4 h-4 text-green-500" />
              Online
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{onlineCount}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <WifiOff className="w-4 h-4 text-muted-foreground" />
              Offline
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-muted-foreground">{offlineCount}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="text-lg flex items-center gap-2">
              <Monitor className="w-5 h-5" />
              All Screens
            </CardTitle>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search screens..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 w-48"
                  data-testid="input-search-screens"
                />
              </div>
              <Select value={onlineFilter} onValueChange={setOnlineFilter}>
                <SelectTrigger className="w-32" data-testid="select-online-filter">
                  <SelectValue placeholder="Online" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="true">Online</SelectItem>
                  <SelectItem value="false">Offline</SelectItem>
                </SelectContent>
              </Select>
              <Select value={pairedFilter} onValueChange={setPairedFilter}>
                <SelectTrigger className="w-32" data-testid="select-paired-filter">
                  <SelectValue placeholder="Paired" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="true">Paired</SelectItem>
                  <SelectItem value="false">Unpaired</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Screen</TableHead>
                    <TableHead>Organization</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Device</TableHead>
                    <TableHead>Last Seen</TableHead>
                    <TableHead className="w-12"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredScreens.map((screen) => (
                    <TableRow key={screen.id} data-testid={`row-screen-${screen.id}`}>
                      <TableCell>
                        <div>
                          <div className="font-medium flex items-center gap-2">
                            {screen.name}
                            {!screen.isActive && (
                              <Badge variant="secondary">Disabled</Badge>
                            )}
                            {screen.isCanary && (
                              <Badge variant="outline" className="text-amber-600 border-amber-600 dark:text-amber-400 dark:border-amber-400">Canary</Badge>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground font-mono">{screen.token}</div>
                        </div>
                      </TableCell>
                      <TableCell>
                        {screen.organization ? (
                          <span>{screen.organization.name}</span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {screen.isOnline ? (
                            <Badge variant="default" className="gap-1">
                              <Wifi className="w-3 h-3" />
                              Online
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="gap-1">
                              <WifiOff className="w-3 h-3" />
                              Offline
                            </Badge>
                          )}
                          {screen.isPaired && (
                            <Badge variant="outline">Paired</Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">
                          <div>{screen.deviceModel || "-"}</div>
                          {screen.appVersion && (
                            <div className="text-xs text-muted-foreground">v{screen.appVersion}</div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {screen.lastHeartbeat ? (
                          <span className="text-sm text-muted-foreground">
                            {format(new Date(screen.lastHeartbeat), "MMM d, HH:mm")}
                          </span>
                        ) : (
                          <span className="text-sm text-muted-foreground">Never</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Link href={`/admin/screens/${screen.id}`}>
                          <Button variant="ghost" size="icon" data-testid={`button-view-screen-${screen.id}`}>
                            <ChevronRight className="w-4 h-4" />
                          </Button>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {filteredScreens.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  No screens found
                </div>
              )}

              <div className="flex items-center justify-between mt-4">
                <div className="text-sm text-muted-foreground">
                  Showing {filteredScreens.length} of {data?.total ?? 0} screens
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
                    disabled={!data || filteredScreens.length < limit}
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
