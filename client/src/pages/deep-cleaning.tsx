import { useState, useMemo, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { MobileCard } from "@/components/mobile-card";
import {
  Search, Pencil, CheckCircle2, ArrowUpDown, ArrowUp, ArrowDown,
  Droplets, Trash2, ChevronDown, Eye,
} from "lucide-react";
import type { DeepClean, CompletedClean } from "@shared/schema";

type SortField = "cabinName" | "deepCleanStatus" | "approxNext" | "hotTubWashStatus" | "windowCleanStatus" | "lastDeepCleanEnd" | "lastHotTubWash" | "lastWindowClean";
type SortDir = "asc" | "desc";

const STATUS_OPTIONS = ["Not Scheduled", "Blocked in VRBO", "Scheduled"] as const;
const CLEAN_TYPES = ["Deep Clean", "Hot Tub Wash", "Window Clean"] as const;

function statusBadge(status: string, type: "deep" | "hottub" | "window" = "deep") {
  const s = status || "Not Scheduled";
  if (s === "Not Scheduled") {
    return <Badge data-testid={`badge-status-${s}`} className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300 border-red-200 dark:border-red-800 text-[10px] px-1.5 py-0">{s}</Badge>;
  }
  if (s === "Blocked in VRBO") {
    return <Badge data-testid={`badge-status-${s}`} className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300 border-yellow-200 dark:border-yellow-800 text-[10px] px-1.5 py-0">{s}</Badge>;
  }
  if (s === "Scheduled") {
    return <Badge data-testid={`badge-status-${s}`} className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300 border-green-200 dark:border-green-800 text-[10px] px-1.5 py-0">{s}</Badge>;
  }
  return <Badge variant="secondary" className="text-[10px] px-1.5 py-0">{s}</Badge>;
}

function fmtDate(d: string | null | undefined) {
  if (!d) return "—";
  const date = new Date(d + "T00:00:00");
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function DeepCleaningPage() {
  const { toast } = useToast();
  const completedRef = useRef<HTMLDivElement>(null);

  const [search, setSearch] = useState("");
  const [sortField, setSortField] = useState<SortField>("cabinName");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  const [editRow, setEditRow] = useState<DeepClean | null>(null);
  const [editForm, setEditForm] = useState<Record<string, any>>({});

  const [completeRow, setCompleteRow] = useState<DeepClean | null>(null);
  const [completeForm, setCompleteForm] = useState<{
    deepClean: { startDate: string; endDate: string; notes: string };
    hotTubWash: { endDate: string; notes: string };
    windowClean: { endDate: string; notes: string };
  }>({
    deepClean: { startDate: "", endDate: "", notes: "" },
    hotTubWash: { endDate: "", notes: "" },
    windowClean: { endDate: "", notes: "" },
  });

  const [completedSearch, setCompletedSearch] = useState("");
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const { data: deepCleans = [], isLoading } = useQuery<DeepClean[]>({
    queryKey: ["/api/deep-cleans"],
  });

  const { data: completedCleans = [], isLoading: completedLoading } = useQuery<CompletedClean[]>({
    queryKey: ["/api/completed-cleans"],
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Record<string, any> }) => {
      const res = await apiRequest("PATCH", `/api/deep-cleans/${id}`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/deep-cleans"] });
      toast({ title: "Updated", description: "Deep clean record updated." });
      setEditRow(null);
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message || "Failed to update", variant: "destructive" });
    },
  });

  const completeMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: any }) => {
      const res = await apiRequest("POST", `/api/deep-cleans/${id}/complete`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/deep-cleans"] });
      queryClient.invalidateQueries({ queryKey: ["/api/completed-cleans"] });
      toast({ title: "Completed", description: "Clean marked as complete." });
      setCompleteRow(null);
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message || "Failed to complete", variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/completed-cleans/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/completed-cleans"] });
      toast({ title: "Deleted", description: "Completed clean record deleted." });
      setDeleteId(null);
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message || "Failed to delete", variant: "destructive" });
    },
  });

  const filtered = useMemo(() => {
    let items = [...deepCleans];
    if (search) {
      const s = search.toLowerCase();
      items = items.filter(r => r.cabinName.toLowerCase().includes(s) || r.address?.toLowerCase().includes(s));
    }
    items.sort((a, b) => {
      const av = (a as any)[sortField] || "";
      const bv = (b as any)[sortField] || "";
      const cmp = String(av).localeCompare(String(bv));
      return sortDir === "asc" ? cmp : -cmp;
    });
    return items;
  }, [deepCleans, search, sortField, sortDir]);

  const filteredCompleted = useMemo(() => {
    if (!completedSearch) return completedCleans;
    const s = completedSearch.toLowerCase();
    return completedCleans.filter(r =>
      r.cabinName.toLowerCase().includes(s) || r.cleanType.toLowerCase().includes(s)
    );
  }, [completedCleans, completedSearch]);

  function toggleSort(field: SortField) {
    if (sortField === field) {
      setSortDir(d => d === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  }

  function SortIcon({ field }: { field: SortField }) {
    if (sortField !== field) return <ArrowUpDown className="h-3 w-3 ml-1 opacity-40" />;
    return sortDir === "asc" ? <ArrowUp className="h-3 w-3 ml-1" /> : <ArrowDown className="h-3 w-3 ml-1" />;
  }

  function openEdit(row: DeepClean) {
    setEditRow(row);
    setEditForm({
      deepCleanStatus: row.deepCleanStatus || "Not Scheduled",
      lastDeepCleanStart: row.lastDeepCleanStart || "",
      lastDeepCleanEnd: row.lastDeepCleanEnd || "",
      nextDeepCleanStart: row.nextDeepCleanStart || "",
      nextDeepCleanEnd: row.nextDeepCleanEnd || "",
      hotTubWashStatus: row.hotTubWashStatus || "Not Scheduled",
      lastHotTubWash: row.lastHotTubWash || "",
      nextHotTubWash: row.nextHotTubWash || "",
      windowCleanStatus: row.windowCleanStatus || "Not Scheduled",
      lastWindowClean: row.lastWindowClean || "",
      nextWindowClean: row.nextWindowClean || "",
    });
  }

  function openComplete(row: DeepClean) {
    setCompleteRow(row);
    setCompleteForm({
      deepClean: { startDate: "", endDate: "", notes: "" },
      hotTubWash: { endDate: "", notes: "" },
      windowClean: { endDate: "", notes: "" },
    });
  }

  function handleSaveEdit() {
    if (!editRow) return;
    updateMutation.mutate({ id: editRow.id, data: editForm });
  }

  function handleComplete() {
    if (!completeRow) return;
    const hasDeepClean = !!completeForm.deepClean.endDate;
    const hasHotTub = !!completeForm.hotTubWash.endDate;
    const hasWindow = !!completeForm.windowClean.endDate;
    if (!hasDeepClean && !hasHotTub && !hasWindow) {
      toast({ title: "Required", description: "Enter at least one completion date.", variant: "destructive" });
      return;
    }
    const cleans: { cleanType: string; startDate?: string; endDate: string; notes?: string }[] = [];
    if (hasDeepClean) cleans.push({ cleanType: "Deep Clean", startDate: completeForm.deepClean.startDate || undefined, endDate: completeForm.deepClean.endDate, notes: completeForm.deepClean.notes || undefined });
    if (hasHotTub) cleans.push({ cleanType: "Hot Tub Wash", endDate: completeForm.hotTubWash.endDate, notes: completeForm.hotTubWash.notes || undefined });
    if (hasWindow) cleans.push({ cleanType: "Window Clean", endDate: completeForm.windowClean.endDate, notes: completeForm.windowClean.notes || undefined });
    completeMutation.mutate({ id: completeRow.id, data: { cleans } });
  }

  if (isLoading) {
    return (
      <div className="p-4 space-y-4" data-testid="loading-skeleton">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

  return (
    <div className="p-4 space-y-6 max-w-full overflow-x-auto" data-testid="deep-cleaning-page">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Droplets className="h-6 w-6 text-[hsl(28,31%,46%)]" />
          <h1 className="text-xl font-bold text-foreground" data-testid="page-title">Deep Cleans</h1>
          <Badge variant="secondary" className="text-xs" data-testid="cabin-count">{deepCleans.length} cabins</Badge>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-none">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search cabins..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-8 h-9 w-full sm:w-[220px]"
              data-testid="input-search-cabins"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => completedRef.current?.scrollIntoView({ behavior: "smooth" })}
            data-testid="button-view-completed"
          >
            <Eye className="h-4 w-4 mr-1" />
            <span className="hidden sm:inline">Completed Cleans</span>
            <span className="sm:hidden">History</span>
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Cleaning Schedule</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="hidden lg:block overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="text-[11px] [&>th]:py-1.5 [&>th]:px-2">
                  <TableHead className="whitespace-nowrap w-[60px]"></TableHead>
                  <TableHead className="cursor-pointer whitespace-nowrap" onClick={() => toggleSort("cabinName")} data-testid="th-cabin-name">
                    <span className="flex items-center">Cabin<SortIcon field="cabinName" /></span>
                  </TableHead>
                  <TableHead className="whitespace-nowrap">Beds</TableHead>
                  <TableHead className="whitespace-nowrap">Glass</TableHead>
                  <TableHead className="whitespace-nowrap">Min N</TableHead>
                  <TableHead className="cursor-pointer whitespace-nowrap" onClick={() => toggleSort("deepCleanStatus")} data-testid="th-dc-status">
                    <span className="flex items-center">DC Status<SortIcon field="deepCleanStatus" /></span>
                  </TableHead>
                  <TableHead className="cursor-pointer whitespace-nowrap" onClick={() => toggleSort("lastDeepCleanEnd")} data-testid="th-last-dc">
                    <span className="flex items-center">Last DC<SortIcon field="lastDeepCleanEnd" /></span>
                  </TableHead>
                  <TableHead className="cursor-pointer whitespace-nowrap" onClick={() => toggleSort("approxNext")} data-testid="th-approx-next">
                    <span className="flex items-center">~Next DC<SortIcon field="approxNext" /></span>
                  </TableHead>
                  <TableHead className="whitespace-nowrap">Next DC</TableHead>
                  <TableHead className="cursor-pointer whitespace-nowrap" onClick={() => toggleSort("hotTubWashStatus")} data-testid="th-ht-status">
                    <span className="flex items-center">HT Status<SortIcon field="hotTubWashStatus" /></span>
                  </TableHead>
                  <TableHead className="cursor-pointer whitespace-nowrap" onClick={() => toggleSort("lastHotTubWash")} data-testid="th-last-ht">
                    <span className="flex items-center">Last HT<SortIcon field="lastHotTubWash" /></span>
                  </TableHead>
                  <TableHead className="whitespace-nowrap">Next HT</TableHead>
                  <TableHead className="cursor-pointer whitespace-nowrap" onClick={() => toggleSort("windowCleanStatus")} data-testid="th-wc-status">
                    <span className="flex items-center">WC Status<SortIcon field="windowCleanStatus" /></span>
                  </TableHead>
                  <TableHead className="cursor-pointer whitespace-nowrap" onClick={() => toggleSort("lastWindowClean")} data-testid="th-last-wc">
                    <span className="flex items-center">Last WC<SortIcon field="lastWindowClean" /></span>
                  </TableHead>
                  <TableHead className="whitespace-nowrap">Next WC</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map(row => (
                  <TableRow key={row.id} className="text-[11px] [&>td]:py-1 [&>td]:px-2" data-testid={`row-cabin-${row.id}`}>
                    <TableCell className="whitespace-nowrap">
                      <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => openEdit(row)} data-testid={`button-edit-${row.id}`}>
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-6 w-6 text-green-700 dark:text-green-400" onClick={() => openComplete(row)} data-testid={`button-complete-${row.id}`}>
                        <CheckCircle2 className="h-3 w-3" />
                      </Button>
                    </TableCell>
                    <TableCell className="font-medium whitespace-nowrap max-w-[180px] truncate" title={row.cabinName} data-testid={`text-cabin-name-${row.id}`}>
                      {row.cabinName}
                    </TableCell>
                    <TableCell>{row.bedrooms}</TableCell>
                    <TableCell>{row.glassRailing}</TableCell>
                    <TableCell>{row.minimumNights}</TableCell>
                    <TableCell>{statusBadge(row.deepCleanStatus || "Not Scheduled", "deep")}</TableCell>
                    <TableCell className="whitespace-nowrap">{fmtDate(row.lastDeepCleanEnd)}</TableCell>
                    <TableCell className="whitespace-nowrap">{fmtDate(row.approxNext)}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {row.nextDeepCleanStart && row.nextDeepCleanEnd
                        ? `${fmtDate(row.nextDeepCleanStart)} – ${fmtDate(row.nextDeepCleanEnd)}`
                        : fmtDate(row.nextDeepCleanStart || row.nextDeepCleanEnd)}
                    </TableCell>
                    <TableCell>{statusBadge(row.hotTubWashStatus || "Not Scheduled", "hottub")}</TableCell>
                    <TableCell className="whitespace-nowrap">{fmtDate(row.lastHotTubWash)}</TableCell>
                    <TableCell className="whitespace-nowrap">{fmtDate(row.nextHotTubWash)}</TableCell>
                    <TableCell>{statusBadge(row.windowCleanStatus || "Not Scheduled", "window")}</TableCell>
                    <TableCell className="whitespace-nowrap">{fmtDate(row.lastWindowClean)}</TableCell>
                    <TableCell className="whitespace-nowrap">{fmtDate(row.nextWindowClean)}</TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={15} className="text-center py-8 text-muted-foreground">
                      No cabins found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          <div className="lg:hidden p-3 space-y-2">
            {filtered.map(row => (
              <MobileCard
                key={row.id}
                testId={`card-cabin-${row.id}`}
                title={row.cabinName}
                subtitle={`${row.bedrooms} bed · Min ${row.minimumNights} nights · Glass: ${row.glassRailing}`}
                badges={
                  <>
                    {statusBadge(row.deepCleanStatus || "Not Scheduled", "deep")}
                    {statusBadge(row.hotTubWashStatus || "Not Scheduled", "hottub")}
                  </>
                }
                details={
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    <span>Last DC: {fmtDate(row.lastDeepCleanEnd)}</span>
                    <span>~Next: {fmtDate(row.approxNext)}</span>
                    <span>Last HT: {fmtDate(row.lastHotTubWash)}</span>
                    <span>Next HT: {fmtDate(row.nextHotTubWash)}</span>
                    <span>Last WC: {fmtDate(row.lastWindowClean)}</span>
                    <span>Next WC: {fmtDate(row.nextWindowClean)}</span>
                  </div>
                }
                actions={
                  <>
                    <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => openEdit(row)} data-testid={`button-edit-mobile-${row.id}`}>
                      <Pencil className="h-3 w-3" />
                    </Button>
                    <Button variant="ghost" size="sm" className="h-7 px-2 text-green-700" onClick={() => openComplete(row)} data-testid={`button-complete-mobile-${row.id}`}>
                      <CheckCircle2 className="h-3 w-3" />
                    </Button>
                  </>
                }
              />
            ))}
          </div>
        </CardContent>
      </Card>

      <div ref={completedRef}>
        <Card>
          <CardHeader className="pb-2">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
              <CardTitle className="text-base">Completed Cleans History</CardTitle>
              <div className="relative w-full sm:w-auto">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search completed..."
                  value={completedSearch}
                  onChange={e => setCompletedSearch(e.target.value)}
                  className="pl-8 h-9 w-full sm:w-[200px]"
                  data-testid="input-search-completed"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {completedLoading ? (
              <div className="p-4">
                <Skeleton className="h-32 w-full" />
              </div>
            ) : filteredCompleted.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-sm">
                No completed cleans recorded yet
              </div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="text-[11px] [&>th]:py-1.5 [&>th]:px-2">
                        <TableHead className="w-[40px]"></TableHead>
                        <TableHead>Cabin</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Start</TableHead>
                        <TableHead>End</TableHead>
                        <TableHead>Notes</TableHead>
                        <TableHead>Completed At</TableHead>
                        <TableHead>By</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredCompleted.map(c => (
                        <TableRow key={c.id} className="text-[11px] [&>td]:py-1 [&>td]:px-2" data-testid={`row-completed-${c.id}`}>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 text-destructive"
                              onClick={() => setDeleteId(c.id)}
                              data-testid={`button-delete-completed-${c.id}`}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </TableCell>
                          <TableCell className="font-medium" data-testid={`text-completed-cabin-${c.id}`}>{c.cabinName}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[10px]">{c.cleanType}</Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">{fmtDate(c.startDate)}</TableCell>
                          <TableCell className="whitespace-nowrap">{fmtDate(c.endDate)}</TableCell>
                          <TableCell className="max-w-[200px] truncate" title={c.notes || ""}>{c.notes || "—"}</TableCell>
                          <TableCell className="whitespace-nowrap">{c.completedAt ? new Date(c.completedAt).toLocaleString() : "—"}</TableCell>
                          <TableCell>{c.completedBy || "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <div className="md:hidden p-3 space-y-2">
                  {filteredCompleted.map(c => (
                    <MobileCard
                      key={c.id}
                      testId={`card-completed-${c.id}`}
                      title={c.cabinName}
                      subtitle={c.completedBy || "Unknown"}
                      badges={<Badge variant="outline" className="text-[10px]">{c.cleanType}</Badge>}
                      details={
                        <div className="space-y-0.5">
                          <div>Date: {fmtDate(c.startDate)} – {fmtDate(c.endDate)}</div>
                          {c.notes && <div>Notes: {c.notes}</div>}
                          <div>Completed: {c.completedAt ? new Date(c.completedAt).toLocaleString() : "—"}</div>
                        </div>
                      }
                      actions={
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-destructive"
                          onClick={() => setDeleteId(c.id)}
                          data-testid={`button-delete-completed-mobile-${c.id}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      }
                    />
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!editRow} onOpenChange={open => { if (!open) setEditRow(null); }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto" data-testid="dialog-edit">
          <DialogHeader>
            <DialogTitle>Edit — {editRow?.cabinName}</DialogTitle>
            <DialogDescription>Update scheduling fields for this cabin.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-3 border-b pb-3">
              <h4 className="text-sm font-semibold text-[hsl(209,16%,31%)]">Deep Clean</h4>
              <div>
                <Label className="text-xs">Status</Label>
                <Select value={editForm.deepCleanStatus || "Not Scheduled"} onValueChange={v => setEditForm(f => ({ ...f, deepCleanStatus: v }))}>
                  <SelectTrigger className="h-8 text-xs" data-testid="select-dc-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">Last Start</Label>
                  <Input type="date" className="h-8 text-xs" value={editForm.lastDeepCleanStart || ""} onChange={e => setEditForm(f => ({ ...f, lastDeepCleanStart: e.target.value }))} data-testid="input-last-dc-start" />
                </div>
                <div>
                  <Label className="text-xs">Last End</Label>
                  <Input type="date" className="h-8 text-xs" value={editForm.lastDeepCleanEnd || ""} onChange={e => setEditForm(f => ({ ...f, lastDeepCleanEnd: e.target.value }))} data-testid="input-last-dc-end" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">Next Start</Label>
                  <Input type="date" className="h-8 text-xs" value={editForm.nextDeepCleanStart || ""} onChange={e => setEditForm(f => ({ ...f, nextDeepCleanStart: e.target.value }))} data-testid="input-next-dc-start" />
                </div>
                <div>
                  <Label className="text-xs">Next End</Label>
                  <Input type="date" className="h-8 text-xs" value={editForm.nextDeepCleanEnd || ""} onChange={e => setEditForm(f => ({ ...f, nextDeepCleanEnd: e.target.value }))} data-testid="input-next-dc-end" />
                </div>
              </div>
            </div>
            <div className="space-y-3 border-b pb-3">
              <h4 className="text-sm font-semibold text-[hsl(209,16%,31%)]">Hot Tub Wash</h4>
              <div>
                <Label className="text-xs">Status</Label>
                <Select value={editForm.hotTubWashStatus || "Not Scheduled"} onValueChange={v => setEditForm(f => ({ ...f, hotTubWashStatus: v }))}>
                  <SelectTrigger className="h-8 text-xs" data-testid="select-ht-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Not Scheduled">Not Scheduled</SelectItem>
                    <SelectItem value="Scheduled">Scheduled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">Last Wash</Label>
                  <Input type="date" className="h-8 text-xs" value={editForm.lastHotTubWash || ""} onChange={e => setEditForm(f => ({ ...f, lastHotTubWash: e.target.value }))} data-testid="input-last-ht" />
                </div>
                <div>
                  <Label className="text-xs">Next Wash</Label>
                  <Input type="date" className="h-8 text-xs" value={editForm.nextHotTubWash || ""} onChange={e => setEditForm(f => ({ ...f, nextHotTubWash: e.target.value }))} data-testid="input-next-ht" />
                </div>
              </div>
            </div>
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-[hsl(209,16%,31%)]">Window Clean</h4>
              <div>
                <Label className="text-xs">Status</Label>
                <Select value={editForm.windowCleanStatus || "Not Scheduled"} onValueChange={v => setEditForm(f => ({ ...f, windowCleanStatus: v }))}>
                  <SelectTrigger className="h-8 text-xs" data-testid="select-wc-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Not Scheduled">Not Scheduled</SelectItem>
                    <SelectItem value="Scheduled">Scheduled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">Last Clean</Label>
                  <Input type="date" className="h-8 text-xs" value={editForm.lastWindowClean || ""} onChange={e => setEditForm(f => ({ ...f, lastWindowClean: e.target.value }))} data-testid="input-last-wc" />
                </div>
                <div>
                  <Label className="text-xs">Next Clean</Label>
                  <Input type="date" className="h-8 text-xs" value={editForm.nextWindowClean || ""} onChange={e => setEditForm(f => ({ ...f, nextWindowClean: e.target.value }))} data-testid="input-next-wc" />
                </div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setEditRow(null)} data-testid="button-cancel-edit">Cancel</Button>
            <Button size="sm" onClick={handleSaveEdit} disabled={updateMutation.isPending} data-testid="button-save-edit">
              {updateMutation.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!completeRow} onOpenChange={open => { if (!open) setCompleteRow(null); }}>
        <DialogContent className="max-w-2xl" data-testid="dialog-complete">
          <DialogHeader>
            <DialogTitle>Mark Complete — {completeRow?.cabinName}</DialogTitle>
            <DialogDescription>Fill in dates for completed cleans. Leave dates blank for any type not completed.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-3 p-3 rounded-lg border bg-muted/30" data-testid="complete-deep-clean">
              <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5 text-[hsl(28,31%,46%)]" />
                Deep Clean
              </div>
              <div>
                <Label className="text-[11px] text-muted-foreground">Start Date</Label>
                <Input type="date" className="h-8 text-xs" value={completeForm.deepClean.startDate} onChange={e => setCompleteForm(f => ({ ...f, deepClean: { ...f.deepClean, startDate: e.target.value } }))} data-testid="input-complete-dc-start" />
              </div>
              <div>
                <Label className="text-[11px] text-muted-foreground">End Date</Label>
                <Input type="date" className="h-8 text-xs" value={completeForm.deepClean.endDate} onChange={e => setCompleteForm(f => ({ ...f, deepClean: { ...f.deepClean, endDate: e.target.value } }))} data-testid="input-complete-dc-end" />
              </div>
              <div>
                <Label className="text-[11px] text-muted-foreground">Notes</Label>
                <Textarea className="text-xs resize-none" rows={2} value={completeForm.deepClean.notes} onChange={e => setCompleteForm(f => ({ ...f, deepClean: { ...f.deepClean, notes: e.target.value } }))} data-testid="input-complete-dc-notes" />
              </div>
            </div>
            <div className="space-y-3 p-3 rounded-lg border bg-muted/30" data-testid="complete-hot-tub">
              <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5 text-[hsl(28,31%,46%)]" />
                Hot Tub Wash
              </div>
              <div>
                <Label className="text-[11px] text-muted-foreground">Completion Date</Label>
                <Input type="date" className="h-8 text-xs" value={completeForm.hotTubWash.endDate} onChange={e => setCompleteForm(f => ({ ...f, hotTubWash: { ...f.hotTubWash, endDate: e.target.value } }))} data-testid="input-complete-ht-end" />
              </div>
              <div className="invisible">
                <Label className="text-[11px]">&nbsp;</Label>
                <Input type="date" className="h-8 text-xs" disabled tabIndex={-1} aria-hidden="true" />
              </div>
              <div>
                <Label className="text-[11px] text-muted-foreground">Notes</Label>
                <Textarea className="text-xs resize-none" rows={2} value={completeForm.hotTubWash.notes} onChange={e => setCompleteForm(f => ({ ...f, hotTubWash: { ...f.hotTubWash, notes: e.target.value } }))} data-testid="input-complete-ht-notes" />
              </div>
            </div>
            <div className="space-y-3 p-3 rounded-lg border bg-muted/30" data-testid="complete-window">
              <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5 text-[hsl(28,31%,46%)]" />
                Window Clean
              </div>
              <div>
                <Label className="text-[11px] text-muted-foreground">Completion Date</Label>
                <Input type="date" className="h-8 text-xs" value={completeForm.windowClean.endDate} onChange={e => setCompleteForm(f => ({ ...f, windowClean: { ...f.windowClean, endDate: e.target.value } }))} data-testid="input-complete-wc-end" />
              </div>
              <div className="invisible">
                <Label className="text-[11px]">&nbsp;</Label>
                <Input type="date" className="h-8 text-xs" disabled tabIndex={-1} aria-hidden="true" />
              </div>
              <div>
                <Label className="text-[11px] text-muted-foreground">Notes</Label>
                <Textarea className="text-xs resize-none" rows={2} value={completeForm.windowClean.notes} onChange={e => setCompleteForm(f => ({ ...f, windowClean: { ...f.windowClean, notes: e.target.value } }))} data-testid="input-complete-wc-notes" />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setCompleteRow(null)} data-testid="button-cancel-complete">Cancel</Button>
            <Button size="sm" onClick={handleComplete} disabled={completeMutation.isPending} data-testid="button-submit-complete">
              {completeMutation.isPending ? "Saving..." : "Mark Complete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteId !== null} onOpenChange={open => { if (!open) setDeleteId(null); }}>
        <DialogContent className="max-w-sm" data-testid="dialog-delete">
          <DialogHeader>
            <DialogTitle>Delete Record</DialogTitle>
            <DialogDescription>Are you sure you want to delete this completed clean record? This action cannot be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDeleteId(null)} data-testid="button-cancel-delete">Cancel</Button>
            <Button variant="destructive" size="sm" onClick={() => deleteId && deleteMutation.mutate(deleteId)} disabled={deleteMutation.isPending} data-testid="button-confirm-delete">
              {deleteMutation.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
