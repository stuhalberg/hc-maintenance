import { useState, useMemo, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { displayDate } from "@/lib/utils";
import { usePullToRefresh, PullToRefreshIndicator } from "@/hooks/use-pull-to-refresh";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { MultiSelectFilter } from "@/components/multi-select-filter";
import { DynamicDateFilter, EMPTY_DATE_FILTER, type DateFilterValue } from "@/components/dynamic-date-filter";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import { Search, Download, ArrowUp, ArrowDown, ArrowUpDown, MoreHorizontal, Pencil, Trash2, Camera, Eye, X, User, Calendar, FileText } from "lucide-react";
import { PRIORITY_COLORS } from "@/lib/constants";
import { MobileCard } from "@/components/mobile-card";
import { useToast } from "@/hooks/use-toast";
import { MaintenanceFormDialog } from "@/components/maintenance-form-dialog";
import { MobileFilterPanel } from "@/components/mobile-filter-panel";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import type { ColumnDef } from "@/hooks/use-column-visibility";
import { ColumnVisibilityDropdown } from "@/components/column-visibility-dropdown";
import { useColumnResize } from "@/hooks/use-column-resize";
import { BulkEditDialog } from "@/components/bulk-edit-dialog";
import { ExportDialog } from "@/components/export-dialog";

import type { MaintenanceLog, MaintenancePhoto, Cabin, ValidationItem } from "@shared/schema";

type SortKey = "cabinId" | "cabinName" | "description" | "notes" | "assignedTo" | "priority" | "type" | "completedDate" | "completedBy";
type SortDir = "asc" | "desc";

function SortableHead({ label, sortKey, currentSort, currentDir, onSort, className, style, colKey, onResizeMouseDown, onResizeDoubleClick }: {
  label: string; sortKey: SortKey; currentSort: SortKey; currentDir: SortDir; onSort: (k: SortKey) => void; className?: string;
  style?: React.CSSProperties; colKey?: string; onResizeMouseDown?: (key: string, e: React.MouseEvent) => void; onResizeDoubleClick?: (key: string) => void;
}) {
  return (
    <TableHead className={`cursor-pointer select-none text-xs resizable-th ${className || ""}`} style={style} onClick={() => onSort(sortKey)}>
      <div className="flex items-center gap-1">
        {label}
        {currentSort === sortKey ? (currentDir === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />) : <ArrowUpDown className="w-3 h-3 opacity-30" />}
      </div>
      {colKey && onResizeMouseDown && <div className="resize-handle" onMouseDown={(e) => onResizeMouseDown(colKey, e)} onDoubleClick={() => onResizeDoubleClick?.(colKey!)} />}
    </TableHead>
  );
}

function TruncatedCell({ text }: { text: string }) {
  if (!text || text === "—") return <span className="text-[11px] text-muted-foreground">—</span>;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <p className="text-[11px] truncate cursor-pointer hover:text-primary">{text}</p>
      </PopoverTrigger>
      <PopoverContent className="max-w-sm text-sm whitespace-pre-wrap" side="top">{text}</PopoverContent>
    </Popover>
  );
}

function CompletedDetailDialog({ item, open, onOpenChange }: { item: MaintenanceLog | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data: photos = [] } = useQuery<MaintenancePhoto[]>({
    queryKey: ["/api/maintenance-logs", item?.id, "photos"],
    enabled: !!item && open,
  });

  if (!item) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto" data-testid="completed-detail-dialog">
        <DialogHeader>
          <DialogTitle>{item.cabinId} - {item.cabinName}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-x-6 gap-y-3">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Task</p>
              <p className="text-sm">{item.description}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Type</p>
              <p className="text-sm">{item.type || "Non-Recurring"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Person</p>
              <p className="text-sm">{item.assignedTo || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Priority</p>
              <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 ${PRIORITY_COLORS[item.priority || "Med"]}`}>{item.priority}</Badge>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Completed Date</p>
              <p className="text-sm">{displayDate(item.completedDate) || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Completed By</p>
              <p className="text-sm">{item.completedBy || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Log Date</p>
              <p className="text-sm">{displayDate(item.logDate) || "—"}</p>
            </div>
          </div>

          <div>
            <p className="text-xs text-muted-foreground font-medium">Notes</p>
            <p className="text-sm whitespace-pre-wrap bg-muted/50 rounded-md p-2 mt-1">{item.notes || "—"}</p>
          </div>

          <div>
            <p className="text-xs text-muted-foreground font-medium">Comment</p>
            <p className="text-sm whitespace-pre-wrap bg-muted/50 rounded-md p-2 mt-1">{item.comment || "—"}</p>
          </div>

          <div>
            <p className="text-xs text-muted-foreground font-medium flex items-center gap-1">
              <Camera className="w-3.5 h-3.5" /> Photos ({photos.length})
            </p>
            {photos.length === 0 ? (
              <p className="text-sm text-muted-foreground mt-1">No photos attached</p>
            ) : (
              <div className="grid grid-cols-2 gap-2 mt-2">
                {photos.map((photo) => (
                  <a key={photo.id} href={photo.url} target="_blank" rel="noopener noreferrer" data-testid={`photo-${photo.id}`}>
                    <img src={photo.url} alt="" className="w-full h-32 object-cover rounded border hover:opacity-80 transition-opacity cursor-pointer" />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PhotoIndicator({ logId }: { logId: number }) {
  const { data: photos = [] } = useQuery<any[]>({ queryKey: ["/api/maintenance-logs", logId, "photos"], queryFn: async () => { const res = await fetch(`/api/maintenance-logs/${logId}/photos`, { credentials: "include" }); return res.json(); } });
  if (photos.length === 0) return <span className="text-[11px] text-muted-foreground">—</span>;
  return <Badge variant="secondary" className="text-[10px] px-1.5 py-0">{photos.length}</Badge>;
}

const COMPLETED_COLUMNS: ColumnDef[] = [
  { key: "cabinId", label: "Cabin" },
  { key: "cabinName", label: "Name" },
  { key: "description", label: "Task" },
  { key: "notes", label: "Notes" },
  { key: "assignedTo", label: "Person", defaultVisible: false },
  { key: "priority", label: "Priority" },
  { key: "type", label: "Type" },
  { key: "completedDate", label: "Completed" },
  { key: "completedBy", label: "Completed By" },
  { key: "photos", label: "Photos" },
];

export default function CompletedPage() {
  const [search, setSearch] = useState("");
  const [filterCabins, setFilterCabins] = useState<string[]>([]);
  const [filterAssigned, setFilterAssigned] = useState<string[]>([]);
  const [filterType, setFilterType] = useState<string[]>([]);
  const [filterDate, setFilterDate] = useState<DateFilterValue>(EMPTY_DATE_FILTER);
  const [sortKey, setSortKey] = useState<SortKey>("completedDate");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editItem, setEditItem] = useState<MaintenanceLog | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [detailItem, setDetailItem] = useState<MaintenanceLog | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const colVis = useColumnVisibility("completed-maintenance", COMPLETED_COLUMNS);
  const colResize = useColumnResize("completed-maintenance");

  const handlePullRefresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["/api/maintenance-logs"] });
  }, [queryClient]);
  const { containerRef: pullRef, pullDistance, isRefreshing } = usePullToRefresh({ onRefresh: handlePullRefresh });

  const { data: logs, isLoading } = useQuery<MaintenanceLog[]>({ queryKey: ["/api/maintenance-logs"] });
  const { data: photoCounts = {} } = useQuery<Record<number, number>>({ queryKey: ["/api/maintenance-photos/counts"] });
  const { data: cabins = [] } = useQuery<Cabin[]>({ queryKey: ["/api/cabins"] });
  const { data: people = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/people"] });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/maintenance-logs/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/maintenance-logs"] });
      setDeleteId(null);
      toast({ title: "Item deleted" });
    },
  });

  const bulkEditMutation = useMutation({
    mutationFn: (data: { ids: number[]; updates: Record<string, string> }) => apiRequest("POST", "/api/maintenance-logs/bulk-edit", data),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/maintenance-logs"] });
      setSelectedIds(new Set());
      setBulkEditOpen(false);
      toast({ title: `${variables.ids.length} item(s) updated` });
    },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: number[]) => apiRequest("POST", "/api/maintenance-logs/bulk-delete", { ids }),
    onSuccess: (_data, ids) => {
      queryClient.invalidateQueries({ queryKey: ["/api/maintenance-logs"] });
      setSelectedIds(new Set());
      setBulkDeleteOpen(false);
      toast({ title: `${ids.length} item(s) deleted` });
    },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const toggleSelect = useCallback((id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback((sortedItems: MaintenanceLog[]) => {
    setSelectedIds((prev) => {
      const allIds = sortedItems.map((l) => l.id);
      const allSelected = allIds.every((id) => prev.has(id));
      if (allSelected) return new Set();
      return new Set(allIds);
    });
  }, []);

  const completed = useMemo(() => (logs || []).filter((l) => l.status === "Complete"), [logs]);

  const uniqueCompletedByOptions = useMemo(() => {
    const names = Array.from(new Set(completed.map((l) => l.completedBy).filter(Boolean))) as string[];
    return names.sort().map((n) => ({ value: n, label: n }));
  }, [completed]);

  const uniqueCabinOptions = useMemo(() => {
    const ids = Array.from(new Set(completed.map((l) => l.cabinId))).filter(Boolean);
    return ids.map((id) => {
      const cab = cabins.find((c) => c.unitId === id);
      return { value: id, label: cab ? `${cab.name} - ${id}` : id };
    }).sort((a, b) => a.label.localeCompare(b.label));
  }, [completed, cabins]);

  const filtered = useMemo(() => {
    return completed.filter((log) => {
      const q = search.toLowerCase();
      const matchesSearch = !search || log.cabinName.toLowerCase().includes(q) || log.cabinId.toLowerCase().includes(q) || log.description.toLowerCase().includes(q) || (log.notes || "").toLowerCase().includes(q) || (log.completedBy || "").toLowerCase().includes(q);
      const matchesCabin = filterCabins.length === 0 || filterCabins.includes(log.cabinId);
      const matchesAssigned = filterAssigned.length === 0 || filterAssigned.includes(log.completedBy || "");
      const compDateDay = (log.completedDate || "").slice(0, 10);
      const matchesDate = (!filterDate.from || compDateDay >= filterDate.from) && (!filterDate.to || compDateDay <= filterDate.to);
      const matchesType = filterType.length === 0 || filterType.includes(log.type || "Non-Recurring");
      return matchesSearch && matchesCabin && matchesAssigned && matchesDate && matchesType;
    });
  }, [completed, search, filterCabins, filterAssigned, filterDate, filterType]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const aVal = (a[sortKey] || "").toString().toLowerCase();
      const bVal = (b[sortKey] || "").toString().toLowerCase();
      const cmp = aVal.localeCompare(bVal);
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [filtered, sortKey, sortDir]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("asc"); }
  };

  const hasActiveFilters = search !== "" || filterCabins.length > 0 || filterAssigned.length > 0 || (filterDate.from !== "" || filterDate.to !== "") || filterType.length > 0;
  const hasHiddenColumns = colVis.visibleCount < COMPLETED_COLUMNS.length;

  const csvColumnMap = [
    { key: "cabinId", header: "Cabin ID", getValue: (l: MaintenanceLog) => l.cabinId },
    { key: "cabinName", header: "Cabin Name", getValue: (l: MaintenanceLog) => l.cabinName },
    { key: "description", header: "Task", getValue: (l: MaintenanceLog) => l.description },
    { key: "notes", header: "Notes", getValue: (l: MaintenanceLog) => l.notes || "" },
    { key: "assignedTo", header: "Person", getValue: (l: MaintenanceLog) => l.assignedTo || "" },
    { key: "priority", header: "Priority", getValue: (l: MaintenanceLog) => l.priority || "" },
    { key: "type", header: "Type", getValue: (l: MaintenanceLog) => l.type || "" },
    { key: "completedDate", header: "Completed Date", getValue: (l: MaintenanceLog) => displayDate(l.completedDate) || "" },
    { key: "completedBy", header: "Completed By", getValue: (l: MaintenanceLog) => l.completedBy || "" },
  ];

  const exportCSV = ({ allColumns, allData }: { allColumns: boolean; allData: boolean }) => {
    const cols = allColumns ? csvColumnMap : csvColumnMap.filter((c) => colVis.isVisible(c.key));
    const sourceData = allData ? completed : sorted;
    const headers = cols.map((c) => c.header);
    const rows = sourceData.map((l) => cols.map((c) => c.getValue(l)));
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${(v || "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `completed-maintenance-${new Date().toISOString().split("T")[0]}.csv`; a.click();
    URL.revokeObjectURL(url);
    fetch("/api/audit-logs/export", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ page: "Completed Maintenance" }) }).catch(() => {});
  };

  if (isLoading) {
    return (
      <div className="p-3 md:p-6 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div ref={pullRef} className="p-4 md:p-6 space-y-4 overflow-auto">
      <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg md:text-2xl font-bold tracking-tight" data-testid="text-completed-title">Completed Maintenance</h1>
          <p className="text-xs text-muted-foreground mt-1">{sorted.length} completed item{sorted.length !== 1 ? "s" : ""}</p>
        </div>
        <div className="flex gap-2">
          <div className="hidden md:block"><ColumnVisibilityDropdown {...colVis} /></div>
          <Button variant="outline" size="sm" onClick={() => setExportDialogOpen(true)} className="hidden md:inline-flex" data-testid="button-export-csv">
            <Download className="w-4 h-4 mr-1" /> Export CSV
          </Button>
        </div>
      </div>

      <div className="md:hidden">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8 h-8 text-xs" data-testid="input-search-completed-mobile" />
          </div>
          <MobileFilterPanel
            label="Filter & Sort"
            activeFilterCount={
              (filterCabins.length > 0 ? 1 : 0) + (filterAssigned.length > 0 ? 1 : 0) +
              (filterType.length > 0 ? 1 : 0) + (filterDate.from !== "" || filterDate.to !== "" ? 1 : 0)
            }
          >
            <MultiSelectFilter
              label="All Cabins"
              options={uniqueCabinOptions}
              selected={filterCabins}
              onChange={setFilterCabins}
              testId="select-filter-cabin"
              searchable
            />
            <MultiSelectFilter
              label="Completed By"
              options={uniqueCompletedByOptions}
              selected={filterAssigned}
              onChange={setFilterAssigned}
              testId="select-filter-completed-by"
            />
            <MultiSelectFilter
              label="Type"
              options={[{ value: "Recurring", label: "Recurring" }, { value: "Non-Recurring", label: "Non-Recurring" }]}
              selected={filterType}
              onChange={setFilterType}
              testId="completed-filter-type"
            />
            <DynamicDateFilter
              label="Completed Date"
              value={filterDate}
              onChange={setFilterDate}
              testId="filter-completed-date"
            />
            <div className="border-t pt-3 mt-1">
              <p className="text-sm font-medium mb-2">Sort By</p>
              <div className="flex items-center gap-1.5">
                <select
                  value={sortKey}
                  onChange={(e) => setSortKey(e.target.value as SortKey)}
                  className="h-8 text-xs flex-1 border rounded-md px-2 bg-background"
                  data-testid="mobile-sort-completed-field"
                >
                  {[
                    { value: "cabinId", label: "Cabin" },
                    { value: "cabinName", label: "Name" },
                    { value: "description", label: "Task" },
                    { value: "notes", label: "Notes" },
                    { value: "assignedTo", label: "Person" },
                    { value: "priority", label: "Priority" },
                    { value: "type", label: "Type" },
                    { value: "completedDate", label: "Completed Date" },
                    { value: "completedBy", label: "Completed By" },
                  ].map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                <select
                  value={sortDir}
                  onChange={(e) => setSortDir(e.target.value as "asc" | "desc")}
                  className="h-8 text-xs w-[100px] border rounded-md px-2 bg-background"
                  data-testid="mobile-sort-completed-dir"
                >
                  <option value="asc">A → Z</option>
                  <option value="desc">Z → A</option>
                </select>
              </div>
            </div>
          </MobileFilterPanel>
          <Button variant="outline" size="sm" onClick={() => setExportDialogOpen(true)} data-testid="button-mobile-export-csv">
            <Download className="w-4 h-4 mr-1" /> Export CSV
          </Button>
        </div>
      </div>

      <div className="hidden md:block">
        <MobileFilterPanel activeFilterCount={
          (filterCabins.length > 0 ? 1 : 0) + (filterAssigned.length > 0 ? 1 : 0) +
          (filterType.length > 0 ? 1 : 0) + (filterDate.from !== "" || filterDate.to !== "" ? 1 : 0)
        }>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="Search completed items..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8 h-8 text-xs" data-testid="input-search-completed" />
                </div>
                <MultiSelectFilter
                  label="All Cabins"
                  options={uniqueCabinOptions}
                  selected={filterCabins}
                  onChange={setFilterCabins}
                  testId="select-filter-cabin"
                  searchable
                />
                <MultiSelectFilter
                  label="Completed By"
                  options={uniqueCompletedByOptions}
                  selected={filterAssigned}
                  onChange={setFilterAssigned}
                  testId="select-filter-completed-by"
                />
                <MultiSelectFilter
                  label="Type"
                  options={[{ value: "Recurring", label: "Recurring" }, { value: "Non-Recurring", label: "Non-Recurring" }]}
                  selected={filterType}
                  onChange={setFilterType}
                  testId="completed-filter-type"
                />
                <DynamicDateFilter
                  label="Completed Date"
                  value={filterDate}
                  onChange={setFilterDate}
                  testId="filter-completed-date"
                />
              </div>
            </CardContent>
          </Card>
        </MobileFilterPanel>
      </div>

      {selectedIds.size > 0 && (
        <div className="flex items-center gap-2 bg-primary/10 border border-primary/20 rounded-lg px-4 py-2" data-testid="bulk-action-bar">
          <span className="text-sm font-medium">{selectedIds.size} selected</span>
          <Button size="sm" variant="outline" onClick={() => setBulkEditOpen(true)} data-testid="button-bulk-edit">
            <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
          </Button>
          <Button size="sm" variant="outline" className="text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => setBulkDeleteOpen(true)} data-testid="button-bulk-delete">
            <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())} data-testid="button-clear-selection">
            <X className="w-3.5 h-3.5 mr-1" /> Clear
          </Button>
        </div>
      )}

      <div className="md:hidden space-y-2">
        {sorted.length === 0 ? (
          <div className="text-center py-10 text-muted-foreground text-sm" data-testid="text-no-completed-mobile">No completed items found</div>
        ) : sorted.map((log) => (
          <div
            key={log.id}
            data-testid={`card-completed-${log.id}`}
            className="border rounded-lg px-3 py-2 bg-background cursor-pointer active:bg-muted/50"
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('button, [role="menuitem"]')) return;
              setDetailItem(log);
            }}
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-1">
                <p className="text-sm font-semibold leading-tight line-clamp-2 flex-1 min-w-0" data-testid={`card-completed-${log.id}-title`}>
                  {log.description}
                </p>
                <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0 -mt-0.5 -mr-1" onClick={() => setDetailItem(log)} data-testid={`button-view-${log.id}`}>
                  <Eye className="w-4 h-4" />
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                {log.cabinName}
                {log.completedDate && <span className="ml-1.5 opacity-70">· {displayDate(log.completedDate)}</span>}
                {(photoCounts[log.id] || 0) > 0 && <span className="ml-1.5 inline-flex items-center gap-0.5 opacity-70"><Camera className="w-2.5 h-2.5 inline" />{photoCounts[log.id]}</span>}
              </p>
              <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                <Badge variant="secondary" className={`text-[9px] px-1.5 py-0 leading-4 no-default-hover-elevate no-default-active-elevate ${PRIORITY_COLORS[log.priority || "Med"]}`}>{log.priority}</Badge>
                <span className="text-[9px] text-muted-foreground border rounded px-1 py-0 leading-4">{log.type || "Non-Rec"}</span>
                {log.completedBy && <span className="text-[9px] text-muted-foreground border rounded px-1 py-0 leading-4 truncate max-w-[80px]">{log.completedBy}</span>}
              </div>
              {log.notes?.trim() && (
                <p className="text-[10px] text-muted-foreground mt-1 line-clamp-1" data-testid={`card-completed-notes-${log.id}`}>
                  <FileText className="w-2.5 h-2.5 inline mr-0.5 -mt-px" />{log.notes.trim()}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      <Card className="hidden md:block">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table style={{ tableLayout: colResize.isDragging ? "fixed" : "auto" }}>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-2" style={{ width: 32 }}>
                    <Checkbox
                      checked={sorted.length > 0 && sorted.every((l) => selectedIds.has(l.id))}
                      onCheckedChange={() => toggleSelectAll(sorted)}
                      data-testid="checkbox-select-all"
                    />
                  </TableHead>
                  <TableHead className="text-xs" style={{ width: 40 }}></TableHead>
                  {colVis.isVisible("cabinId") && <SortableHead label="Cabin" sortKey="cabinId" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} style={{ width: colResize.getWidth("cabinId") }} colKey="cabinId" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} />}
                  {colVis.isVisible("cabinName") && <SortableHead label="Name" sortKey="cabinName" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} style={{ width: colResize.getWidth("cabinName") }} colKey="cabinName" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} />}
                  {colVis.isVisible("description") && <SortableHead label="Task" sortKey="description" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} style={{ width: colResize.getWidth("description") }} colKey="description" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} />}
                  {colVis.isVisible("notes") && <SortableHead label="Notes" sortKey="notes" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} style={{ width: colResize.getWidth("notes") }} colKey="notes" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} />}
                  {colVis.isVisible("assignedTo") && <SortableHead label="Person" sortKey="assignedTo" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} style={{ width: colResize.getWidth("assignedTo") }} colKey="assignedTo" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} />}
                  {colVis.isVisible("priority") && <SortableHead label="Priority" sortKey="priority" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} style={{ width: colResize.getWidth("priority") }} colKey="priority" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} />}
                  {colVis.isVisible("type") && <SortableHead label="Type" sortKey="type" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} style={{ width: colResize.getWidth("type") }} colKey="type" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} />}
                  {colVis.isVisible("completedDate") && <SortableHead label="Completed" sortKey="completedDate" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} style={{ width: colResize.getWidth("completedDate") }} colKey="completedDate" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} />}
                  {colVis.isVisible("completedBy") && <SortableHead label="Completed By" sortKey="completedBy" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} style={{ width: colResize.getWidth("completedBy") }} colKey="completedBy" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} />}
                  {colVis.isVisible("photos") && <TableHead className="text-xs resizable-th" style={{ width: colResize.getWidth("photos") }}>Photos<div className="resize-handle" onMouseDown={(e) => colResize.onMouseDown("photos", e)} onDoubleClick={() => colResize.onDoubleClick("photos")} /></TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.length === 0 ? (
                  <TableRow><TableCell colSpan={colVis.visibleCount + 2} className="text-center py-10 text-muted-foreground text-xs">No completed items found</TableCell></TableRow>
                ) : sorted.map((log) => (
                  <TableRow key={log.id} className={`cursor-pointer hover:bg-muted/50 ${selectedIds.has(log.id) ? "bg-primary/5" : ""}`} onClick={() => setDetailItem(log)} data-testid={`row-completed-${log.id}`}>
                    <TableCell className="px-2 py-1.5" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedIds.has(log.id)}
                        onCheckedChange={() => toggleSelect(log.id)}
                        data-testid={`checkbox-row-${log.id}`}
                      />
                    </TableCell>
                    <TableCell className="py-1.5" onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-6 w-6 mobile-touch-target" data-testid={`button-actions-${log.id}`}>
                            <MoreHorizontal className="w-3.5 h-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start">
                          <DropdownMenuItem onSelect={() => setTimeout(() => setDetailItem(log), 0)} data-testid={`menu-view-${log.id}`}>
                            <Eye className="w-3.5 h-3.5 mr-2" /> View Details
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setTimeout(() => { setEditItem(log); setDialogOpen(true); }, 0)} data-testid={`menu-edit-${log.id}`}>
                            <Pencil className="w-3.5 h-3.5 mr-2" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setTimeout(() => setDeleteId(log.id), 0)} className="text-destructive" data-testid={`menu-delete-${log.id}`}>
                            <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                    {colVis.isVisible("cabinId") && <TableCell className="py-1.5 overflow-hidden truncate-cell"><TruncatedCell text={log.cabinId} /></TableCell>}
                    {colVis.isVisible("cabinName") && <TableCell className="py-1.5 overflow-hidden truncate-cell"><TruncatedCell text={log.cabinName} /></TableCell>}
                    {colVis.isVisible("description") && <TableCell className="py-1.5 overflow-hidden truncate-cell"><TruncatedCell text={log.description} /></TableCell>}
                    {colVis.isVisible("notes") && <TableCell className="py-1.5 overflow-hidden truncate-cell"><TruncatedCell text={log.notes || "—"} /></TableCell>}
                    {colVis.isVisible("assignedTo") && <TableCell className="py-1.5 overflow-hidden truncate-cell"><TruncatedCell text={log.assignedTo || "—"} /></TableCell>}
                    {colVis.isVisible("priority") && <TableCell className="py-1.5 overflow-hidden truncate-cell">
                      <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate ${PRIORITY_COLORS[log.priority || "Med"]}`}>{log.priority}</Badge>
                    </TableCell>}
                    {colVis.isVisible("type") && <TableCell className="py-1.5 overflow-hidden truncate-cell"><TruncatedCell text={log.type || "Non-Recurring"} /></TableCell>}
                    {colVis.isVisible("completedDate") && <TableCell className="py-1.5 overflow-hidden truncate-cell"><TruncatedCell text={displayDate(log.completedDate) || "—"} /></TableCell>}
                    {colVis.isVisible("completedBy") && <TableCell className="py-1.5 overflow-hidden truncate-cell"><TruncatedCell text={log.completedBy || "—"} /></TableCell>}
                    {colVis.isVisible("photos") && <TableCell className="py-1.5 overflow-hidden truncate-cell"><PhotoIndicator logId={log.id} /></TableCell>}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <CompletedDetailDialog item={detailItem} open={detailItem !== null} onOpenChange={(o) => !o && setDetailItem(null)} />

      <MaintenanceFormDialog open={dialogOpen} onOpenChange={setDialogOpen} editItem={editItem} />

      <AlertDialog open={deleteId !== null} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Completed Item?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently remove this completed maintenance item and its photos.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)} data-testid="button-confirm-delete">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <BulkEditDialog
        open={bulkEditOpen}
        onOpenChange={setBulkEditOpen}
        count={selectedIds.size}
        onSave={(updates) => bulkEditMutation.mutate({ ids: Array.from(selectedIds), updates })}
        isPending={bulkEditMutation.isPending}
        showStatus={false}
      />

      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {selectedIds.size} Item{selectedIds.size !== 1 ? "s" : ""}?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently remove the selected completed items and their photos. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => bulkDeleteMutation.mutate(Array.from(selectedIds))} data-testid="button-confirm-bulk-delete">Delete {selectedIds.size} Item{selectedIds.size !== 1 ? "s" : ""}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ExportDialog
        open={exportDialogOpen}
        onOpenChange={setExportDialogOpen}
        hasFilters={hasActiveFilters}
        hasHiddenColumns={hasHiddenColumns}
        onExport={exportCSV}
      />
    </div>
  );
}
