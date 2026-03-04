import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { Badge } from "@/components/ui/badge";
import { FileText, Search, Trash2, Loader2, RefreshCw } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";

type AuditLogEntry = {
  id: number;
  userEmail: string;
  action: string;
  timestamp: string;
};

export default function AuditLogsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [userFilter, setUserFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const queryParams = new URLSearchParams();
  if (debouncedSearch) queryParams.set("search", debouncedSearch);
  if (userFilter) queryParams.set("userEmail", userFilter);
  if (startDate) queryParams.set("startDate", startDate);
  if (endDate) queryParams.set("endDate", endDate);
  const queryString = queryParams.toString();

  const { data: logs = [], isLoading, isFetching } = useQuery<AuditLogEntry[]>({
    queryKey: ["/api/audit-logs", queryString],
    queryFn: () => fetch(`/api/audit-logs?${queryString}`, { credentials: "include" }).then(r => r.json()),
    refetchOnWindowFocus: true,
  });

  const { data: auditUsers = [] } = useQuery<string[]>({
    queryKey: ["/api/audit-logs/users"],
    refetchOnWindowFocus: true,
  });

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/audit-logs"] });
  };

  const clearMutation = useMutation({
    mutationFn: () => apiRequest("DELETE", "/api/audit-logs"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/audit-logs"] });
      setShowClearConfirm(false);
      toast({ title: "Audit logs cleared" });
    },
    onError: (err: any) => {
      toast({ title: "Error clearing logs", description: err.message, variant: "destructive" });
    },
  });

  const isMobile = useIsMobile();

  const formatTimestamp = (ts: string) => {
    const d = new Date(ts);
    return d.toLocaleString("en-US", {
      timeZone: "America/New_York",
      month: "2-digit",
      day: "2-digit",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
  };

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <FileText className="h-6 w-6 text-[#9a7352]" />
          <h1 className="text-2xl font-bold" data-testid="text-page-heading">Audit Logs</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={isFetching}
            data-testid="button-refresh-audit-logs"
          >
            <RefreshCw className={`h-4 w-4 mr-1 ${isFetching ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setShowClearConfirm(true)}
            data-testid="button-clear-audit-logs"
          >
            <Trash2 className="h-4 w-4 mr-1" /> Clear All Logs
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium text-muted-foreground">Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[200px] w-full md:w-auto">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search logs..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                  data-testid="input-search-audit"
                />
              </div>
            </div>
            <div className="w-full md:w-[200px]">
              <Select value={userFilter || "all"} onValueChange={(v) => setUserFilter(v === "all" ? "" : v)}>
                <SelectTrigger data-testid="select-filter-user">
                  <SelectValue placeholder="All Users" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Users</SelectItem>
                  {auditUsers.map((email) => (
                    <SelectItem key={email} value={email}>{email}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2 items-center w-full md:w-auto">
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="flex-1 md:w-[150px]"
                data-testid="input-start-date"
              />
              <span className="text-muted-foreground text-sm">to</span>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="flex-1 md:w-[150px]"
                data-testid="input-end-date"
              />
            </div>
            {(search || userFilter || startDate || endDate) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { setSearch(""); setUserFilter(""); setStartDate(""); setEndDate(""); }}
                data-testid="button-clear-filters"
              >
                Clear Filters
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">
            Logs ({logs.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center h-32">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : logs.length === 0 ? (
            <div className="flex items-center justify-center h-32 text-muted-foreground text-sm" data-testid="text-no-logs">
              No audit logs found.
            </div>
          ) : isMobile ? (
            <div className="space-y-3">
              {logs.map((log) => (
                <Card key={log.id} data-testid={`row-audit-${log.id}`}>
                  <CardContent className="p-3 space-y-1.5">
                    <div>
                      <span className="font-medium text-sm" data-testid={`text-audit-user-${log.id}`}>{log.userEmail}</span>
                      <p className="text-[11px] text-muted-foreground mt-0.5" data-testid={`text-audit-time-${log.id}`}>{formatTimestamp(log.timestamp)}</p>
                    </div>
                    <p className="text-xs text-foreground/80" data-testid={`text-audit-action-${log.id}`}>
                      {log.action}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="overflow-auto max-h-[calc(100vh-380px)]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[200px]">User</TableHead>
                    <TableHead className="w-[180px]">Date/Time (ET)</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log.id} data-testid={`row-audit-${log.id}`}>
                      <TableCell className="font-medium text-xs" data-testid={`text-audit-user-${log.id}`}>
                        {log.userEmail}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground" data-testid={`text-audit-time-${log.id}`}>
                        {formatTimestamp(log.timestamp)}
                      </TableCell>
                      <TableCell className="text-xs" data-testid={`text-audit-action-${log.id}`}>
                        {log.action}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={showClearConfirm} onOpenChange={setShowClearConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear All Audit Logs?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete all audit log records. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-clear">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => clearMutation.mutate()}
              className="bg-red-600 hover:bg-red-700"
              data-testid="button-confirm-clear"
            >
              Clear All
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
