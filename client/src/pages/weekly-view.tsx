import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { usePullToRefresh, PullToRefreshIndicator } from "@/hooks/use-pull-to-refresh";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import {
  CalendarDays, MoreHorizontal, Pencil, CheckCircle2, Trash2, Camera, X, Image, Download, ArrowUpDown, ArrowUp, ArrowDown, ArrowUpCircle, Eye, ClipboardPaste, Loader2, RefreshCw, Search, FileText,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PRIORITY_COLORS, STATUS_COLORS } from "@/lib/constants";
import { MaintenanceFormDialog } from "@/components/maintenance-form-dialog";
import { MultiSelectFilter } from "@/components/multi-select-filter";
import { uploadPhotosToLog } from "@/hooks/use-clipboard-paste";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import { useColumnResize } from "@/hooks/use-column-resize";
import type { ColumnDef } from "@/hooks/use-column-visibility";
import { ColumnVisibilityDropdown } from "@/components/column-visibility-dropdown";
import { BulkEditDialog } from "@/components/bulk-edit-dialog";
import { BulkCompleteDialog } from "@/components/bulk-complete-dialog";
import { ExportDialog } from "@/components/export-dialog";
import { MobileCard } from "@/components/mobile-card";
import { MobileFilterPanel } from "@/components/mobile-filter-panel";

import type { MaintenanceLog, Cabin, ValidationItem, MaintenancePhoto } from "@shared/schema";

type WeeklyItem = {
  date: string;
  cabinId: string;
  cabinName: string;
  task: string;
  notes: string;
  assigned: boolean;
  assignedTo: string;
  priority: string;
  status: string;
  type: string;
  logId: number;
  cabinStatus: string;
};

type WeeklyDay = {
  date: string;
  label: string;
  items: WeeklyItem[];
};

type WeeklySortKey = "cabinId" | "cabinName" | "cabinStatus" | "task" | "notes" | "assignedTo" | "priority" | "status" | "type";

const EMAIL_TO_PERSON: Record<string, string> = {
  "josh@heavenscabins.com": "Josh",
  "christia@heavenscabins.com": "Christia",
};

const USER_VISIBLE_COLUMNS = new Set(["cabinId", "cabinName", "cabinStatus", "task", "notes", "priority", "status", "type", "photos"]);
type SortDir = "asc" | "desc";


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

function PhotoThumbnails({ logId }: { logId: number }) {
  const { data: photos = [] } = useQuery<MaintenancePhoto[]>({ queryKey: ["/api/maintenance-logs", logId, "photos"] });
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [viewOpen, setViewOpen] = useState(false);
  const [viewIdx, setViewIdx] = useState(0);
  const [focused, setFocused] = useState(false);
  const [uploading, setUploading] = useState(false);

  const handlePaste = useCallback(async (e: React.ClipboardEvent) => {
    if (!e.clipboardData) return;
    const items = Array.from(e.clipboardData.items);
    const imageFiles: File[] = [];
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) imageFiles.push(file);
      }
    }
    if (imageFiles.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.nativeEvent.stopImmediatePropagation();
    setUploading(true);
    const ok = await uploadPhotosToLog(logId, imageFiles);
    setUploading(false);
    if (ok) {
      queryClient.invalidateQueries({ queryKey: ["/api/maintenance-logs", logId, "photos"] });
      toast({ title: `${imageFiles.length} photo(s) pasted` });
    } else {
      toast({ title: "Upload failed", variant: "destructive" });
    }
  }, [logId, queryClient, toast]);

  return (
    <>
      <div
        tabIndex={0}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPaste={handlePaste}
        className={`flex gap-1 items-center cursor-pointer outline-none rounded px-1 py-0.5 -mx-1 transition-colors ${focused ? "ring-1 ring-primary/40 bg-primary/5" : "hover:bg-muted/50"}`}
        title="Click then Ctrl+V to paste photo"
        data-testid={`paste-photo-${logId}`}
      >
        {uploading ? (
          <Loader2 className="w-3.5 h-3.5 text-primary animate-spin" />
        ) : photos.length === 0 ? (
          <span className="text-muted-foreground text-[11px] flex items-center gap-0.5">
            {focused ? <><ClipboardPaste className="w-3 h-3" /> Paste</> : "—"}
          </span>
        ) : (
          <button
            className="flex gap-1 items-center hover:text-primary"
            onClick={(e) => { e.stopPropagation(); setViewIdx(0); setViewOpen(true); }}
            data-testid={`button-view-photos-${logId}`}
          >
            <Image className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-[11px] text-muted-foreground">{photos.length}</span>
          </button>
        )}
      </div>
      {viewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70" onClick={() => setViewOpen(false)}>
          <div className="relative max-w-[90vw] max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
            <button className="absolute top-2 right-2 bg-white/90 rounded-full p-1 hover:bg-white z-10" onClick={() => setViewOpen(false)} data-testid="button-close-photo-viewer">
              <X className="w-5 h-5 text-gray-800" />
            </button>
            <img src={photos[viewIdx].url} alt={`Photo ${viewIdx + 1}`} className="max-w-[85vw] max-h-[85vh] object-contain rounded" />
            {photos.length > 1 && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-white/90 rounded-full px-4 py-2">
                <button
                  className="text-sm font-medium disabled:opacity-30"
                  disabled={viewIdx === 0}
                  onClick={() => setViewIdx((i) => i - 1)}
                  data-testid="button-photo-prev"
                >Prev</button>
                <span className="text-sm text-gray-600">{viewIdx + 1} / {photos.length}</span>
                <button
                  className="text-sm font-medium disabled:opacity-30"
                  disabled={viewIdx === photos.length - 1}
                  onClick={() => setViewIdx((i) => i + 1)}
                  data-testid="button-photo-next"
                >Next</button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function WeeklyDetailDialog({ item, open, onOpenChange }: { item: WeeklyItem | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  if (!item) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto" data-testid="weekly-detail-dialog">
        <DialogHeader>
          <DialogTitle>{item.cabinId} - {item.cabinName}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-x-6 gap-y-3">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Cabin ID</p>
              <p className="text-sm">{item.cabinId}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Cabin Name</p>
              <p className="text-sm">{item.cabinName}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Cabin Status</p>
              <p className="text-sm">{item.cabinStatus || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Type</p>
              <p className="text-sm">{item.type || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Person</p>
              <p className="text-sm">{item.assignedTo || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Priority</p>
              {item.priority ? (
                <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate ${PRIORITY_COLORS[item.priority] || ""}`}>{item.priority}</Badge>
              ) : (
                <p className="text-sm">—</p>
              )}
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Status</p>
              {item.status ? (
                <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate ${STATUS_COLORS[item.status] || ""}`}>{item.status}</Badge>
              ) : (
                <p className="text-sm">—</p>
              )}
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Assigned</p>
              <p className="text-sm">{item.assigned ? "Yes" : "No"}</p>
            </div>
          </div>

          <div>
            <p className="text-xs text-muted-foreground font-medium">Task</p>
            <p className="text-sm whitespace-pre-wrap bg-muted/50 rounded-md p-2 mt-1">{item.task || "—"}</p>
          </div>

          <div>
            <p className="text-xs text-muted-foreground font-medium">Notes</p>
            <p className="text-sm whitespace-pre-wrap bg-muted/50 rounded-md p-2 mt-1">{item.notes || "—"}</p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function MarkCompleteDialog({ item, open, onOpenChange }: { item: MaintenanceLog | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [completedDate, setCompletedDate] = useState(new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }));
  const [completedBy, setCompletedBy] = useState("");
  const [notes, setNotes] = useState("");
  const [comment, setComment] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: people = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/people"] });
  const { data: authData } = useQuery<{ email: string; role: string }>({ queryKey: ["/api/auth/me"] });

  const resetForm = () => {
    setCompletedDate(new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }));
    setCompletedBy("");
    setNotes("");
    setComment("");
    setFiles([]);
  };

  useEffect(() => {
    if (open && item) {
      setNotes(item.notes || "");
      setComment(item.comment || "");
      setCompletedDate(new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }));
      if (authData?.email && people.length > 0) {
        const match = people.find((p) => authData.email.toLowerCase().startsWith(p.name.toLowerCase()));
        setCompletedBy(match ? match.name : "");
      } else {
        setCompletedBy("");
      }
    }
  }, [open, item, authData, people]);

  const completeMutation = useMutation({
    mutationFn: async () => {
      if (!item) return;
      await apiRequest("POST", `/api/maintenance-logs/${item.id}/complete`, {
        completedDate,
        completedBy,
        notes,
        comment,
      });
      if (files.length > 0) {
        const formData = new FormData();
        files.forEach((f) => formData.append("photos", f));
        await fetch(`/api/maintenance-logs/${item.id}/photos`, { method: "POST", body: formData, credentials: "include" });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/maintenance-logs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/weekly-tasks"] });
      toast({ title: "Item marked as complete" });
      onOpenChange(false);
      resetForm();
    },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const [previews, setPreviews] = useState<string[]>([]);

  const handleFiles = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files);
      setFiles((prev) => [...prev, ...newFiles]);
      const newPreviews = newFiles.map((f) => URL.createObjectURL(f));
      setPreviews((prev) => [...prev, ...newPreviews]);
    }
    if (fileRef.current) fileRef.current.value = "";
  }, []);

  const removeFile = useCallback((index: number) => {
    setFiles((prev) => prev.filter((_, j) => j !== index));
    setPreviews((prev) => {
      URL.revokeObjectURL(prev[index]);
      return prev.filter((_, j) => j !== index);
    });
  }, []);

  if (!item || !open) return null;

  const hasIncompleteOrderItems = (item.status === "Need to Order" || item.status === "Ordered") && Array.isArray(item.orderItems) && (item.orderItems as any[]).length > 0 && !(item.orderItems as any[]).every((i: any) => i.completed);

  return (
    <div className="fixed inset-0 z-50">
      <div className="fixed inset-0 bg-black/80" onClick={() => onOpenChange(false)} />
      <div className="fixed inset-0 z-50 border bg-background p-4 shadow-lg overflow-y-auto overflow-x-hidden md:inset-auto md:left-[50%] md:top-[50%] md:w-full md:max-w-lg md:translate-x-[-50%] md:translate-y-[-50%] md:p-6 md:rounded-lg md:max-h-[90vh]">
        <div className="space-y-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-lg font-semibold leading-none tracking-tight">Mark Complete</h2>
            <div className="flex items-center gap-3">
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button onClick={() => completeMutation.mutate()} disabled={completeMutation.isPending || hasIncompleteOrderItems || !completedBy} data-testid="button-confirm-complete">
                {completeMutation.isPending ? "Completing..." : "Complete"}
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div><span className="font-medium text-muted-foreground">Cabin:</span> <span>{item.cabinId} - {item.cabinName}</span></div>
            <div><span className="font-medium text-muted-foreground">Priority:</span> <span>{item.priority}</span></div>
            <div className="col-span-2"><span className="font-medium text-muted-foreground">Task:</span> <span>{item.description}</span></div>
          </div>
          {hasIncompleteOrderItems && (
            <div className="bg-amber-50 border border-amber-200 rounded-md p-3 text-sm text-amber-800" data-testid="order-items-warning">
              All order items must be completed before marking this task complete. Edit the task to check off remaining items.
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <Label>Completed Date</Label>
              <div className="relative">
                <input type="date" value={completedDate} onChange={(e) => setCompletedDate(e.target.value)} className="absolute inset-0 opacity-0 w-full h-full cursor-pointer" data-testid="input-completed-date" />
                <div className="flex h-9 w-full items-center rounded-md border border-input bg-background px-3 text-sm">{completedDate ? new Date(completedDate + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "Select..."}</div>
              </div>
            </div>
            <div className="min-w-0">
              <Label>Completed By</Label>
              <Select value={completedBy} onValueChange={setCompletedBy}>
                <SelectTrigger data-testid="select-completed-by"><SelectValue placeholder="Select..." /></SelectTrigger>
                <SelectContent>
                  {people.map((p) => <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="resize-none" data-testid="input-complete-notes" />
          </div>
          <div>
            <Label>Comment</Label>
            <Textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={1} data-testid="input-complete-comment" />
          </div>
          <div>
            <Label>Photos</Label>
            <div className="flex items-center gap-2 mt-1">
              <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()} data-testid="button-upload-photos">
                <Camera className="w-4 h-4 mr-1" /> Add Photos
              </Button>
              <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={handleFiles} />
              {files.length > 0 && <span className="text-xs text-muted-foreground">{files.length} file(s) selected</span>}
            </div>
            {previews.length > 0 && (
              <div className="flex gap-2 mt-2 flex-wrap">
                {previews.map((url, i) => (
                  <div key={i} className="relative group">
                    <img src={url} alt="" className="w-16 h-16 object-cover rounded border" />
                    <button type="button" onClick={() => removeFile(i)} className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-xs opacity-0 group-hover:opacity-100 transition-opacity">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const WEEKLY_COLUMNS: ColumnDef[] = [
  { key: "cabinId", label: "Cabin ID" },
  { key: "cabinName", label: "Cabin Name" },
  { key: "cabinStatus", label: "Cabin Status" },
  { key: "task", label: "Task" },
  { key: "notes", label: "Notes" },
  { key: "assigned", label: "Assigned" },
  { key: "assignedTo", label: "Person" },
  { key: "priority", label: "Priority" },
  { key: "status", label: "Status" },
  { key: "type", label: "Type" },
  { key: "photos", label: "Photos" },
];

export default function WeeklyViewPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const colVis = useColumnVisibility("weekly-view", WEEKLY_COLUMNS);
  const colResize = useColumnResize("weekly-view");

  const handlePullRefresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["/api/weekly-tasks"] });
    await queryClient.invalidateQueries({ queryKey: ["/api/maintenance-logs"] });
  }, [queryClient]);
  const { containerRef: pullRef, pullDistance, isRefreshing } = usePullToRefresh({ onRefresh: handlePullRefresh });

  const { data: authData } = useQuery<{ email: string; role: string }>({
    queryKey: ["/api/auth/me"],
  });
  const actualRole = authData?.role || "";
  const actualEmail = authData?.email || "";
  const isActualUser = actualRole === "User";
  const isAdmin = actualRole === "Administrator";

  const [viewAs, setViewAs] = useState<string>("admin");
  const viewAsInitialized = useRef(false);
  useEffect(() => {
    if (!viewAsInitialized.current && isActualUser && actualEmail) {
      viewAsInitialized.current = true;
      setViewAs(EMAIL_TO_PERSON[actualEmail] || "admin");
    }
  }, [isActualUser, actualEmail]);

  const effectivePersonFilter = useMemo(() => {
    if (viewAs !== "admin") {
      return viewAs;
    }
    if (isActualUser) {
      return EMAIL_TO_PERSON[actualEmail] || null;
    }
    return null;
  }, [isActualUser, viewAs, actualEmail]);

  const isRestrictedView = isActualUser || viewAs !== "admin";

  const isColumnVisible = useCallback((key: string) => {
    if (isRestrictedView) return USER_VISIBLE_COLUMNS.has(key);
    return colVis.isVisible(key);
  }, [isRestrictedView, colVis]);

  const [editItem, setEditItem] = useState<MaintenanceLog | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [completeItem, setCompleteItem] = useState<MaintenanceLog | null>(null);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkCompleteOpen, setBulkCompleteOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<WeeklyItem | null>(null);

  const [filterDates, setFilterDates] = useState<string[]>([]);
  const [filterCabins, setFilterCabins] = useState<string[]>([]);
  const [filterAssigned, setFilterAssigned] = useState<string[]>([]);
  const [filterPriorities, setFilterPriorities] = useState<string[]>([]);
  const [filterStatuses, setFilterStatuses] = useState<string[]>([]);
  const [filterCabinStatuses, setFilterCabinStatuses] = useState<string[]>([]);
  const [filterAssignedBool, setFilterAssignedBool] = useState<string>("all");
  const [mobileSearch, setMobileSearch] = useState("");
  const [sortKey, setSortKey] = useState<WeeklySortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [weeklyDays, setWeeklyDays] = useState(7);
  const [refreshOpen, setRefreshOpen] = useState(false);
  const [tempDays, setTempDays] = useState(7);

  const { data, isLoading } = useQuery<{ days: WeeklyDay[] }>({
    queryKey: ["/api/weekly-tasks", weeklyDays],
    queryFn: async () => { const res = await fetch(`/api/weekly-tasks?days=${weeklyDays}`, { credentials: "include" }); if (!res.ok) throw new Error("Failed"); return res.json(); },
  });

  const { data: allLogs = [] } = useQuery<MaintenanceLog[]>({
    queryKey: ["/api/maintenance-logs"],
  });

  const { data: cabins = [] } = useQuery<Cabin[]>({ queryKey: ["/api/cabins"] });
  const { data: people = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/people"] });
  const { data: priorities = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/priorities"] });
  const { data: maintStatuses = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/maint-statuses"] });

  const logsById = useMemo(() => {
    const map = new Map<number, MaintenanceLog>();
    allLogs.forEach((l) => map.set(l.id, l));
    return map;
  }, [allLogs]);

  const days = data?.days ?? [];

  const getCabinStatusCategory = useCallback((status: string): string => {
    if (status === "Turn") return "Turn";
    if (status.startsWith("Open all morning")) return "Open all morning";
    if (status.startsWith("Check-out")) return "Check-out";
    if (status.startsWith("Open all day")) return "Open all day";
    return status;
  }, []);

  const uniqueCabinStatusOptions = useMemo(() => {
    return [
      { value: "Turn", label: "Turn" },
      { value: "Open all morning", label: "Open all morning" },
      { value: "Check-out", label: "Check-out" },
      { value: "Open all day", label: "Open all day" },
    ];
  }, []);

  const hasActiveFilters = filterDates.length > 0 || filterCabins.length > 0 || filterAssigned.length > 0 || filterPriorities.length > 0 || filterStatuses.length > 0 || filterCabinStatuses.length > 0 || filterAssignedBool !== "all";

  const mobileActiveFilterCount = (filterDates.length > 0 ? 1 : 0) + (filterCabins.length > 0 ? 1 : 0) + (filterAssigned.length > 0 ? 1 : 0) + (filterPriorities.length > 0 ? 1 : 0) + (filterStatuses.length > 0 ? 1 : 0) + (filterCabinStatuses.length > 0 ? 1 : 0) + (filterAssignedBool !== "all" ? 1 : 0);

  const toggleSort = (key: WeeklySortKey) => {
    if (sortKey === key) {
      if (sortDir === "asc") setSortDir("desc");
      else { setSortKey(null); setSortDir("asc"); }
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const priorityOrder: Record<string, number> = { Emergency: 0, High: 1, Med: 2, Low: 3, Info: 4 };

  const filteredDays = useMemo(() => {
    let result = days;
    if (filterDates.length > 0) {
      result = result.filter((d) => filterDates.includes(d.date));
    }
    return result.map((day) => {
      let items = day.items.filter((item) => {
        if (effectivePersonFilter) {
          if (!item.assigned || item.assignedTo !== effectivePersonFilter) return false;
        }
        if (filterCabins.length > 0 && !filterCabins.includes(item.cabinId)) return false;
        if (filterAssigned.length > 0 && !filterAssigned.includes(item.assignedTo)) return false;
        if (filterPriorities.length > 0 && !filterPriorities.includes(item.priority)) return false;
        if (filterStatuses.length > 0 && !filterStatuses.includes(item.status)) return false;
        if (filterCabinStatuses.length > 0 && !filterCabinStatuses.includes(getCabinStatusCategory(item.cabinStatus || ""))) return false;
        if (filterAssignedBool !== "all" && (filterAssignedBool === "yes" ? !item.assigned : item.assigned)) return false;
        return true;
      });
      if (sortKey) {
        items = [...items].sort((a, b) => {
          let aVal: string | number;
          let bVal: string | number;
          if (sortKey === "priority") {
            aVal = priorityOrder[a.priority] ?? 99;
            bVal = priorityOrder[b.priority] ?? 99;
          } else {
            aVal = (a[sortKey] || "").toString().toLowerCase();
            bVal = (b[sortKey] || "").toString().toLowerCase();
          }
          if (aVal < bVal) return sortDir === "asc" ? -1 : 1;
          if (aVal > bVal) return sortDir === "asc" ? 1 : -1;
          return 0;
        });
      }
      return { ...day, items };
    });
  }, [days, filterDates, filterCabins, filterAssigned, filterPriorities, filterStatuses, filterCabinStatuses, getCabinStatusCategory, filterAssignedBool, sortKey, sortDir, effectivePersonFilter]);

  const mobileSearchFilteredDays = useMemo(() => {
    const q = mobileSearch.trim().toLowerCase();
    if (!q) return filteredDays;
    return filteredDays.map((day) => ({
      ...day,
      items: day.items.filter((item) =>
        item.cabinName.toLowerCase().includes(q) ||
        item.task.toLowerCase().includes(q) ||
        (item.assignedTo || "").toLowerCase().includes(q) ||
        (item.status || "").toLowerCase().includes(q) ||
        (item.priority || "").toLowerCase().includes(q) ||
        (item.cabinId || "").toLowerCase().includes(q) ||
        (item.notes || "").toLowerCase().includes(q)
      ),
    }));
  }, [filteredDays, mobileSearch]);

  const totalItems = filteredDays.reduce((sum, d) => sum + d.items.length, 0);

  const uniqueCabinOptions = useMemo(() => {
    const ids = new Set<string>();
    days.forEach((d) => d.items.forEach((item) => ids.add(item.cabinId)));
    return Array.from(ids).map((id) => {
      const cab = cabins.find((c) => c.unitId === id);
      return { value: id, label: cab ? `${cab.name} - ${id}` : id };
    }).sort((a, b) => a.label.localeCompare(b.label));
  }, [days, cabins]);

  const hasHiddenColumns = colVis.visibleCount < WEEKLY_COLUMNS.length;

  const csvColumnMap = [
    { key: "cabinId", header: "Cabin ID", getValue: (_d: string, item: WeeklyItem) => item.cabinId },
    { key: "cabinName", header: "Cabin Name", getValue: (_d: string, item: WeeklyItem) => item.cabinName },
    { key: "cabinStatus", header: "Cabin Status", getValue: (_d: string, item: WeeklyItem) => item.cabinStatus || "" },
    { key: "task", header: "Task", getValue: (_d: string, item: WeeklyItem) => item.task },
    { key: "notes", header: "Notes", getValue: (_d: string, item: WeeklyItem) => item.notes || "" },
    { key: "assigned", header: "Assigned", getValue: (_d: string, item: WeeklyItem) => item.assigned ? "Yes" : "No" },
    { key: "assignedTo", header: "Person", getValue: (_d: string, item: WeeklyItem) => item.assignedTo || "" },
    { key: "priority", header: "Priority", getValue: (_d: string, item: WeeklyItem) => item.priority || "" },
    { key: "status", header: "Status", getValue: (_d: string, item: WeeklyItem) => item.status || "" },
    { key: "type", header: "Type", getValue: (_d: string, item: WeeklyItem) => item.type || "" },
  ];

  const handleExport = ({ allColumns, allData }: { allColumns: boolean; allData: boolean }) => {
    const cols = allColumns ? csvColumnMap : csvColumnMap.filter((c) => isColumnVisible(c.key));
    const sourceDays = allData ? days : filteredDays;
    const headers = ["Date", ...cols.map((c) => c.header)];
    const rows: string[][] = [];
    sourceDays.forEach((day) => {
      day.items.forEach((item) => {
        rows.push([day.date, ...cols.map((c) => c.getValue(day.date, item))]);
      });
    });
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${(v || "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `weekly-view-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    fetch("/api/audit-logs/export", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ page: "Weekly View" }) }).catch(() => {});
  };

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/maintenance-logs/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/maintenance-logs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/weekly-tasks"] });
      setDeleteId(null);
      toast({ title: "Item deleted" });
    },
  });

  const bulkEditMutation = useMutation({
    mutationFn: (data: { ids: number[]; updates: Record<string, string> }) => apiRequest("POST", "/api/maintenance-logs/bulk-edit", data),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/maintenance-logs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/weekly-tasks"] });
      setSelectedIds(new Set());
      setBulkEditOpen(false);
      toast({ title: `${variables.ids.length} item(s) updated` });
    },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const bulkCompleteMutation = useMutation({
    mutationFn: (data: { ids: number[]; completedDate: string; completedBy: string }) => apiRequest("POST", "/api/maintenance-logs/bulk-complete", data),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/maintenance-logs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/weekly-tasks"] });
      setSelectedIds(new Set());
      setBulkCompleteOpen(false);
      toast({ title: `${variables.ids.length} item(s) marked complete` });
    },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: number[]) => apiRequest("POST", "/api/maintenance-logs/bulk-delete", { ids }),
    onSuccess: (_data, ids) => {
      queryClient.invalidateQueries({ queryKey: ["/api/maintenance-logs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/weekly-tasks"] });
      setSelectedIds(new Set());
      setBulkDeleteOpen(false);
      toast({ title: `${ids.length} item(s) deleted` });
    },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const [assignedOverrides, setAssignedOverrides] = useState<Map<number, boolean>>(new Map());
  const toggleAssignedMutation = useMutation({
    mutationFn: ({ id, assigned }: { id: number; assigned: boolean }) =>
      apiRequest("PATCH", `/api/maintenance-logs/${id}`, { assigned }),
    onError: (err: Error, vars) => {
      setAssignedOverrides((prev) => { const next = new Map(prev); next.delete(vars.id); return next; });
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });
  const handleToggleAssigned = useCallback((id: number, assigned: boolean) => {
    setAssignedOverrides((prev) => new Map(prev).set(id, assigned));
    toggleAssignedMutation.mutate({ id, assigned });
  }, [toggleAssignedMutation]);

  const toggleSelect = useCallback((id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const allVisibleLogIds = useMemo(() => {
    const ids = new Set<number>();
    filteredDays.forEach((d) => d.items.forEach((item) => ids.add(item.logId)));
    return Array.from(ids);
  }, [filteredDays]);

  const toggleSelectAll = useCallback(() => {
    setSelectedIds((prev) => {
      const allSelected = allVisibleLogIds.every((id) => prev.has(id));
      if (allSelected) return new Set();
      return new Set(allVisibleLogIds);
    });
  }, [allVisibleLogIds]);

  const handleEdit = (logId: number) => {
    const log = logsById.get(logId);
    if (log) {
      setEditItem(log);
      setDialogOpen(true);
    }
  };

  const handleEscalate = (logId: number) => {
    const log = logsById.get(logId);
    if (log) {
      setEditItem({ ...log, status: "Escalated" });
      setDialogOpen(true);
    }
  };

  const handleComplete = (logId: number) => {
    const log = logsById.get(logId);
    if (log) {
      setCompleteItem(log);
      setCompleteOpen(true);
    }
  };

  const handleDialogClose = (open: boolean) => {
    setDialogOpen(open);
    if (!open) {
      queryClient.invalidateQueries({ queryKey: ["/api/weekly-tasks"] });
    }
  };

  return (
    <div ref={pullRef} className="p-4 md:p-6 space-y-4 overflow-auto">
      <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg md:text-2xl font-bold tracking-tight" data-testid="text-weekly-title">
            Weekly View
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {effectivePersonFilter
              ? `${effectivePersonFilter}'s assigned tasks for this week`
              : "Open maintenance tasks for available cabins this week"}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Select value={viewAs} onValueChange={setViewAs}>
            <SelectTrigger className="w-[160px] h-8 text-xs" data-testid="select-view-as">
              <Eye className="w-3.5 h-3.5 mr-1 shrink-0" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {!isActualUser && <SelectItem value="admin">Administrator</SelectItem>}
              <SelectItem value="Josh">View as Josh</SelectItem>
              <SelectItem value="Christia">View as Christia</SelectItem>
              <SelectItem value="Matt">View as Matt</SelectItem>
              <SelectItem value="Vendor">View as Vendor</SelectItem>
              <SelectItem value="MCM">View as MCM</SelectItem>
            </SelectContent>
          </Select>
          {!isRestrictedView && <div className="hidden md:block"><ColumnVisibilityDropdown {...colVis} /></div>}
          <Button onClick={() => { setTempDays(weeklyDays); setRefreshOpen(true); }} className="bg-[#9a7352] hover:bg-[#856645] text-white" size="sm" data-testid="button-refresh-weekly">
            <RefreshCw className="w-4 h-4 mr-1" /> Change Report Dates
          </Button>
          <Button variant="outline" size="sm" onClick={() => setExportDialogOpen(true)} className="hidden md:inline-flex" data-testid="button-export-csv">
            <Download className="w-4 h-4 mr-1" /> Export CSV
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      )}

      {!isLoading && (
        <>
          <div className="md:hidden">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <Input placeholder="Search tasks..." value={mobileSearch} onChange={(e) => setMobileSearch(e.target.value)} className="pl-8 h-8 text-xs" data-testid="input-mobile-search" />
              </div>
              <MobileFilterPanel
                label="Filter & Sort"
                activeFilterCount={mobileActiveFilterCount}
              >
                <MultiSelectFilter
                  label="All Dates"
                  options={days.map((d) => ({ value: d.date, label: d.label }))}
                  selected={filterDates}
                  onChange={setFilterDates}
                  testId="select-filter-date"
                />
                <MultiSelectFilter
                  label="All Cabins"
                  options={uniqueCabinOptions}
                  selected={filterCabins}
                  onChange={setFilterCabins}
                  testId="select-filter-cabin"
                  searchable
                />
                <MultiSelectFilter
                  label="All Cabin Statuses"
                  options={uniqueCabinStatusOptions}
                  selected={filterCabinStatuses}
                  onChange={setFilterCabinStatuses}
                  testId="select-filter-cabin-status"
                />
                {!isRestrictedView && (
                  <MultiSelectFilter
                    label="All People"
                    options={people.map((p) => ({ value: p.name, label: p.name }))}
                    selected={filterAssigned}
                    onChange={setFilterAssigned}
                    testId="select-filter-assigned"
                  />
                )}
                <MultiSelectFilter
                  label="All Priorities"
                  options={priorities.map((p) => ({ value: p.name, label: p.name }))}
                  selected={filterPriorities}
                  onChange={setFilterPriorities}
                  testId="select-filter-priority"
                />
                <MultiSelectFilter
                  label="All Statuses"
                  options={maintStatuses.map((s) => ({ value: s.name, label: s.name }))}
                  selected={filterStatuses}
                  onChange={setFilterStatuses}
                  testId="select-filter-status"
                />
                {!isRestrictedView && (
                  <MultiSelectFilter
                    label="All Tasks"
                    options={[{ value: "yes", label: "Assigned" }, { value: "no", label: "Unassigned" }]}
                    selected={filterAssignedBool === "all" ? [] : [filterAssignedBool]}
                    onChange={(vals) => setFilterAssignedBool(vals.length === 0 || vals.length === 2 ? "all" : vals[0])}
                    testId="select-filter-assigned-bool"
                  />
                )}
                <div className="border-t pt-3 mt-1">
                  <p className="text-sm font-medium mb-2">Sort By</p>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={sortKey || "cabinName"}
                      onChange={(e) => setSortKey(e.target.value as WeeklySortKey)}
                      className="h-8 text-xs flex-1 border rounded-md px-2 bg-background"
                      data-testid="mobile-sort-weekly-field"
                    >
                      {[
                        { value: "cabinName", label: "Cabin" },
                        { value: "task", label: "Task" },
                        { value: "assignedTo", label: "Person" },
                        { value: "priority", label: "Priority" },
                        { value: "status", label: "Status" },
                        { value: "type", label: "Type" },
                      ].map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                    <select
                      value={sortDir}
                      onChange={(e) => setSortDir(e.target.value as "asc" | "desc")}
                      className="h-8 text-xs w-[100px] border rounded-md px-2 bg-background"
                      data-testid="mobile-sort-weekly-dir"
                    >
                      <option value="asc">A → Z</option>
                      <option value="desc">Z → A</option>
                    </select>
                  </div>
                </div>
              </MobileFilterPanel>
              <Button variant="outline" size="sm" onClick={() => setExportDialogOpen(true)} data-testid="button-mobile-export-csv">
                <Download className="w-4 h-4 mr-1" /> Export
              </Button>
            </div>
          </div>

          <Card className="hidden md:block">
              <CardContent className="p-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <MultiSelectFilter
                    label="All Dates"
                    options={days.map((d) => ({ value: d.date, label: d.label }))}
                    selected={filterDates}
                    onChange={setFilterDates}
                    testId="select-filter-date"
                  />
                  <MultiSelectFilter
                    label="All Cabins"
                    options={uniqueCabinOptions}
                    selected={filterCabins}
                    onChange={setFilterCabins}
                    testId="select-filter-cabin"
                    searchable
                  />
                  <MultiSelectFilter
                    label="All Cabin Statuses"
                    options={uniqueCabinStatusOptions}
                    selected={filterCabinStatuses}
                    onChange={setFilterCabinStatuses}
                    testId="select-filter-cabin-status"
                  />
                  {!isRestrictedView && (
                    <MultiSelectFilter
                      label="All People"
                      options={people.map((p) => ({ value: p.name, label: p.name }))}
                      selected={filterAssigned}
                      onChange={setFilterAssigned}
                      testId="select-filter-assigned"
                    />
                  )}
                  <MultiSelectFilter
                    label="All Priorities"
                    options={priorities.map((p) => ({ value: p.name, label: p.name }))}
                    selected={filterPriorities}
                    onChange={setFilterPriorities}
                    testId="select-filter-priority"
                  />
                  <MultiSelectFilter
                    label="All Statuses"
                    options={maintStatuses.map((s) => ({ value: s.name, label: s.name }))}
                    selected={filterStatuses}
                    onChange={setFilterStatuses}
                    testId="select-filter-status"
                  />
                  {!isRestrictedView && (
                    <Select value={filterAssignedBool} onValueChange={setFilterAssignedBool}>
                      <SelectTrigger className="w-[120px] h-8 text-xs" data-testid="select-filter-assigned-bool">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Tasks</SelectItem>
                        <SelectItem value="yes">Assigned</SelectItem>
                        <SelectItem value="no">Unassigned</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </CardContent>
            </Card>

          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2 bg-primary/10 border border-primary/20 rounded-lg px-4 py-2" data-testid="bulk-action-bar">
              <span className="text-sm font-medium">{selectedIds.size} selected</span>
              <Button size="sm" variant="outline" onClick={() => setBulkEditOpen(true)} data-testid="button-bulk-edit">
                <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
              </Button>
              <Button size="sm" variant="outline" onClick={() => setBulkCompleteOpen(true)} data-testid="button-bulk-complete">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Mark Complete
              </Button>
              {!isActualUser && (
                <Button size="sm" variant="outline" className="text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => setBulkDeleteOpen(true)} data-testid="button-bulk-delete">
                  <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())} data-testid="button-clear-selection">
                <X className="w-3.5 h-3.5 mr-1" /> Clear
              </Button>
            </div>
          )}

          <div className="text-sm text-muted-foreground">
            Showing {totalItems} task{totalItems !== 1 ? "s" : ""} across {filteredDays.length} day{filteredDays.length !== 1 ? "s" : ""}
          </div>

          <div className="space-y-4">
            {filteredDays.map((day) => {
              const d = new Date(day.date + "T12:00:00");
              const isToday = d.toDateString() === new Date().toDateString();

              return (
                <Card
                  key={day.date}
                  className={isToday ? "border-primary/40" : ""}
                  data-testid={`card-weekly-day-${day.date}`}
                >
                  <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                      <CalendarDays className="w-4 h-4 text-muted-foreground" />
                      {day.label}
                      {isToday && (
                        <Badge
                          variant="secondary"
                          className="text-xs no-default-hover-elevate no-default-active-elevate bg-primary/10 text-primary"
                        >
                          Today
                        </Badge>
                      )}
                    </CardTitle>
                    <Badge variant="secondary" className="text-xs no-default-hover-elevate no-default-active-elevate">
                      {day.items.length} task{day.items.length !== 1 ? "s" : ""}
                    </Badge>
                  </CardHeader>
                  <CardContent className="p-0">
                    {day.items.length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-4 px-4">
                        No open tasks for available cabins on this day.
                      </p>
                    ) : (
                      <>
                        <div className="md:hidden px-3 pb-3 space-y-2">
                            <div className="flex items-center gap-2 bg-muted/50 rounded-lg px-3 py-2" data-testid={`mobile-select-all-${day.date}`}>
                              <Checkbox
                                checked={day.items.length > 0 && day.items.every((item) => selectedIds.has(item.logId))}
                                onCheckedChange={() => {
                                  const dayLogIds = [...new Set(day.items.map((i) => i.logId))];
                                  setSelectedIds((prev) => {
                                    const allSelected = dayLogIds.every((id) => prev.has(id));
                                    const next = new Set(prev);
                                    dayLogIds.forEach((id) => allSelected ? next.delete(id) : next.add(id));
                                    return next;
                                  });
                                }}
                                data-testid={`checkbox-mobile-select-all-${day.date}`}
                              />
                              <span className="text-xs text-muted-foreground">
                                {day.items.filter((i) => selectedIds.has(i.logId)).length} of {day.items.length} selected
                              </span>
                            </div>
                          {(() => { let mCabinBand = 0; let mPrevCabin = ""; const mItems = mobileSearchFilteredDays.find((d) => d.date === day.date)?.items || day.items; return mItems.map((item, idx) => {
                                if (idx > 0 && item.cabinId !== mPrevCabin) mCabinBand++;
                                mPrevCabin = item.cabinId;
                                const mBandBg = mCabinBand % 2 === 1 ? "bg-muted/60" : "bg-background";
                                return (
                            <div
                              key={`${item.logId}-${idx}`}
                              data-testid={`mobile-card-weekly-${item.logId}`}
                              className={`border rounded-lg px-3 py-2 transition-colors ${
                                selectedIds.has(item.logId) ? "border-primary/50 bg-primary/5" : `border-border ${mBandBg}`
                              } cursor-pointer active:bg-muted/50`}
                              onClick={(e) => {
                                if ((e.target as HTMLElement).closest('button, [role="menuitem"], [role="checkbox"], label, input')) return;
                                setDetailItem(item);
                              }}
                            >
                              <div className="flex items-start gap-2">
                                  <div className="pt-0.5 shrink-0">
                                    <Checkbox
                                      checked={selectedIds.has(item.logId)}
                                      onCheckedChange={() => toggleSelect(item.logId)}
                                      data-testid={`mobile-card-weekly-${item.logId}-checkbox`}
                                    />
                                  </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-start justify-between gap-1">
                                    <p className="text-sm font-semibold leading-tight line-clamp-2 flex-1 min-w-0" data-testid={`mobile-card-weekly-${item.logId}-title`}>
                                      {item.task}
                                    </p>
                                    <DropdownMenu>
                                      <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0 -mt-0.5 -mr-1" data-testid={`button-mobile-weekly-actions-${item.logId}`}>
                                          <MoreHorizontal className="w-4 h-4" />
                                        </Button>
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent align="end">
                                        <DropdownMenuItem onSelect={() => setTimeout(() => handleEdit(item.logId), 0)} data-testid={`mobile-menu-weekly-edit-${item.logId}`}>
                                          <Pencil className="w-3.5 h-3.5 mr-2" /> Edit
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => setTimeout(() => handleEscalate(item.logId), 0)} data-testid={`mobile-menu-weekly-escalate-${item.logId}`}>
                                          <ArrowUpCircle className="w-3.5 h-3.5 mr-2" /> Escalate
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => setTimeout(() => handleComplete(item.logId), 0)} data-testid={`mobile-menu-weekly-complete-${item.logId}`}>
                                          <CheckCircle2 className="w-3.5 h-3.5 mr-2" /> Mark Complete
                                        </DropdownMenuItem>
                                        {!isActualUser && (
                                          <DropdownMenuItem onSelect={() => setTimeout(() => setDeleteId(item.logId), 0)} className="text-destructive" data-testid={`mobile-menu-weekly-delete-${item.logId}`}>
                                            <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
                                          </DropdownMenuItem>
                                        )}
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  </div>
                                  <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                                    {item.cabinName}
                                    {item.cabinStatus && <span className="ml-1.5 opacity-70">· {item.cabinStatus}</span>}
                                  </p>
                                  <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                                    {item.priority && <Badge variant="secondary" className={`text-[9px] px-1.5 py-0 leading-4 no-default-hover-elevate no-default-active-elevate ${PRIORITY_COLORS[item.priority] || ""}`}>{item.priority}</Badge>}
                                    {item.status && <Badge variant="secondary" className={`text-[9px] px-1.5 py-0 leading-4 no-default-hover-elevate no-default-active-elevate ${STATUS_COLORS[item.status] || ""}`}>{item.status}</Badge>}
                                    <span className="text-[9px] text-muted-foreground border rounded px-1 py-0 leading-4">{item.type || "Non-Rec"}</span>
                                    {isRestrictedView ? (
                                      <span className="text-[9px] text-muted-foreground border rounded px-1 py-0 leading-4">{item.date}</span>
                                    ) : (
                                      item.assignedTo && <span className="text-[9px] text-muted-foreground border rounded px-1 py-0 leading-4 truncate max-w-[80px]">{item.assignedTo}</span>
                                    )}
                                    {!isRestrictedView && (
                                      <>
                                        <Checkbox
                                          checked={assignedOverrides.has(item.logId) ? assignedOverrides.get(item.logId) : !!item.assigned}
                                          onCheckedChange={(checked) => handleToggleAssigned(item.logId, !!checked)}
                                          className="h-3.5 w-3.5 ml-auto"
                                          data-testid={`checkbox-mobile-assigned-${item.logId}`}
                                        />
                                        <span className="text-[9px] text-muted-foreground">Assign</span>
                                      </>
                                    )}
                                  </div>
                                  {item.notes?.trim() && (
                                    <p className="text-[10px] text-muted-foreground mt-1 line-clamp-1">
                                      <FileText className="w-2.5 h-2.5 inline mr-0.5 -mt-px" />{item.notes.trim()}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          ); })})()}
                        </div>
                        <div className="hidden md:block overflow-auto">
                          <table className="w-full text-[11px]" style={{ tableLayout: colResize.isDragging ? "fixed" : "auto" }} data-testid={`table-weekly-${day.date}`}>
                            <thead className="bg-muted">
                              <tr>
                                <th className="px-2 py-1.5" style={{ width: 32 }}>
                                    <Checkbox
                                      checked={day.items.length > 0 && day.items.every((item) => selectedIds.has(item.logId))}
                                      onCheckedChange={() => {
                                        const dayLogIds = [...new Set(day.items.map((i) => i.logId))];
                                        setSelectedIds((prev) => {
                                          const allSelected = dayLogIds.every((id) => prev.has(id));
                                          const next = new Set(prev);
                                          dayLogIds.forEach((id) => allSelected ? next.delete(id) : next.add(id));
                                          return next;
                                        });
                                      }}
                                      data-testid={`checkbox-select-all-${day.date}`}
                                    />
                                  </th>
                                  <th className="px-2 py-1.5 text-left font-medium text-muted-foreground" style={{ width: 40 }}></th>
                                {([
                                  ["cabinId", "Cabin ID"],
                                  ["cabinName", "Cabin Name"],
                                  ["cabinStatus", "Cabin Status"],
                                  ["task", "Task"],
                                  ["notes", "Notes"],
                                ] as [WeeklySortKey, string][]).filter(([key]) => isColumnVisible(key)).map(([key, label]) => (
                                  <th
                                    key={key}
                                    className="px-2 py-1.5 text-left font-medium text-muted-foreground cursor-pointer select-none hover:text-foreground resizable-th"
                                    style={{ width: colResize.getWidth(key) }}
                                    onClick={() => toggleSort(key)}
                                    data-testid={`sort-${key}`}
                                  >
                                    <span className="inline-flex items-center gap-1">
                                      {label}
                                      {sortKey === key ? (sortDir === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />) : <ArrowUpDown className="w-3 h-3 opacity-30" />}
                                    </span>
                                    <div className="resize-handle" onMouseDown={(e) => { e.stopPropagation(); colResize.onMouseDown(key, e); }} onDoubleClick={() => colResize.onDoubleClick(key)} />
                                  </th>
                                ))}
                                {isColumnVisible("assigned") && <th className="px-2 py-1.5 text-left font-medium text-muted-foreground resizable-th" style={{ width: colResize.getWidth("assigned") }}>Assigned<div className="resize-handle" onMouseDown={(e) => { e.stopPropagation(); colResize.onMouseDown("assigned", e); }} onDoubleClick={() => colResize.onDoubleClick("assigned")} /></th>}
                                {([
                                  ["assignedTo", "Person"],
                                  ["priority", "Priority"],
                                  ["status", "Status"],
                                  ["type", "Type"],
                                ] as [WeeklySortKey, string][]).filter(([key]) => isColumnVisible(key)).map(([key, label]) => (
                                  <th
                                    key={key}
                                    className="px-2 py-1.5 text-left font-medium text-muted-foreground cursor-pointer select-none hover:text-foreground resizable-th"
                                    style={{ width: colResize.getWidth(key) }}
                                    onClick={() => toggleSort(key)}
                                    data-testid={`sort-${key}`}
                                  >
                                    <span className="inline-flex items-center gap-1">
                                      {label}
                                      {sortKey === key ? (sortDir === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />) : <ArrowUpDown className="w-3 h-3 opacity-30" />}
                                    </span>
                                    <div className="resize-handle" onMouseDown={(e) => { e.stopPropagation(); colResize.onMouseDown(key, e); }} onDoubleClick={() => colResize.onDoubleClick(key)} />
                                  </th>
                                ))}
                                {isColumnVisible("photos") && <th className="px-2 py-1.5 text-left font-medium text-muted-foreground resizable-th" style={{ width: colResize.getWidth("photos") }}>Photos<div className="resize-handle" onMouseDown={(e) => { e.stopPropagation(); colResize.onMouseDown("photos", e); }} onDoubleClick={() => colResize.onDoubleClick("photos")} /></th>}
                              </tr>
                            </thead>
                            <tbody>
                              {(() => { let cabinBand = 0; let prevCabin = ""; return day.items.map((item, idx) => {
                                if (idx > 0 && item.cabinId !== prevCabin) cabinBand++;
                                prevCabin = item.cabinId;
                                const bandBg = cabinBand % 2 === 1 ? "bg-muted/60" : "";
                                return (
                                <tr
                                  key={`${item.logId}-${idx}`}
                                  className={`border-t hover-elevate ${selectedIds.has(item.logId) ? "bg-primary/5" : bandBg}`}
                                  data-testid={`row-weekly-${day.date}-${item.logId}`}
                                >
                                  <td className="px-2 py-1">
                                      <Checkbox
                                        checked={selectedIds.has(item.logId)}
                                        onCheckedChange={() => toggleSelect(item.logId)}
                                        data-testid={`checkbox-weekly-${item.logId}`}
                                      />
                                    </td>
                                  <td className="px-2 py-1">
                                    <DropdownMenu>
                                      <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" size="icon" className="h-6 w-6" data-testid={`button-weekly-actions-${item.logId}`}>
                                          <MoreHorizontal className="w-3.5 h-3.5" />
                                        </Button>
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent align="start">
                                        <DropdownMenuItem onSelect={() => setTimeout(() => handleEdit(item.logId), 0)} data-testid={`menu-weekly-edit-${item.logId}`}>
                                          <Pencil className="w-3.5 h-3.5 mr-2" /> Edit
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => setTimeout(() => handleEscalate(item.logId), 0)} data-testid={`menu-weekly-escalate-${item.logId}`}>
                                          <ArrowUpCircle className="w-3.5 h-3.5 mr-2" /> Escalate
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => setTimeout(() => handleComplete(item.logId), 0)} data-testid={`menu-weekly-complete-${item.logId}`}>
                                          <CheckCircle2 className="w-3.5 h-3.5 mr-2" /> Mark Complete
                                        </DropdownMenuItem>
                                        {!isActualUser && (
                                          <DropdownMenuItem onSelect={() => setTimeout(() => setDeleteId(item.logId), 0)} className="text-destructive" data-testid={`menu-weekly-delete-${item.logId}`}>
                                            <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
                                          </DropdownMenuItem>
                                        )}
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  </td>
                                  {isColumnVisible("cabinId") && <td className="px-2 py-1 overflow-hidden truncate-cell"><TruncatedCell text={item.cabinId} /></td>}
                                  {isColumnVisible("cabinName") && <td className="px-2 py-1 overflow-hidden truncate-cell"><TruncatedCell text={item.cabinName} /></td>}
                                  {isColumnVisible("cabinStatus") && <td className="px-2 py-1 overflow-hidden truncate-cell"><TruncatedCell text={item.cabinStatus} /></td>}
                                  {isColumnVisible("task") && <td className="px-2 py-1 overflow-hidden truncate-cell">
                                    <TruncatedCell text={item.task} />
                                  </td>}
                                  {isColumnVisible("notes") && <td className="px-2 py-1 overflow-hidden truncate-cell">
                                    <TruncatedCell text={item.notes || "—"} />
                                  </td>}
                                  {isColumnVisible("assigned") && <td className="px-2 py-1 text-center overflow-hidden">
                                    <Checkbox
                                      checked={assignedOverrides.has(item.logId) ? assignedOverrides.get(item.logId) : !!item.assigned}
                                      onCheckedChange={(checked) => handleToggleAssigned(item.logId, !!checked)}
                                      data-testid={`checkbox-assigned-${item.logId}`}
                                    />
                                  </td>}
                                  {isColumnVisible("assignedTo") && <td className="px-2 py-1 overflow-hidden truncate-cell"><TruncatedCell text={item.assignedTo} /></td>}
                                  {isColumnVisible("priority") && <td className="px-2 py-1 overflow-hidden truncate-cell">
                                    {item.priority && (
                                      <Badge
                                        variant="secondary"
                                        className={`text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate ${PRIORITY_COLORS[item.priority] || ""}`}
                                      >
                                        {item.priority}
                                      </Badge>
                                    )}
                                  </td>}
                                  {isColumnVisible("status") && <td className="px-2 py-1 overflow-hidden truncate-cell">
                                    {item.status && (
                                      <Badge
                                        variant="secondary"
                                        className={`text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate ${STATUS_COLORS[item.status] || ""}`}
                                      >
                                        {item.status}
                                      </Badge>
                                    )}
                                  </td>}
                                  {isColumnVisible("type") && <td className="px-2 py-1 overflow-hidden truncate-cell"><TruncatedCell text={item.type} /></td>}
                                  {isColumnVisible("photos") && <td className="px-2 py-1 overflow-hidden truncate-cell"><PhotoThumbnails logId={item.logId} /></td>}
                                </tr>
                              ); })})()}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}

      <MaintenanceFormDialog open={dialogOpen} onOpenChange={handleDialogClose} editItem={editItem} />

      <MarkCompleteDialog item={completeItem} open={completeOpen} onOpenChange={setCompleteOpen} />

      <WeeklyDetailDialog item={detailItem} open={detailItem !== null} onOpenChange={(o) => !o && setDetailItem(null)} />

      <AlertDialog open={deleteId !== null} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Maintenance Item?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently remove this maintenance item and its photos.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)} data-testid="button-confirm-delete">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ExportDialog
        open={exportDialogOpen}
        onOpenChange={setExportDialogOpen}
        hasFilters={hasActiveFilters}
        hasHiddenColumns={hasHiddenColumns}
        onExport={handleExport}
      />

      <BulkEditDialog
        open={bulkEditOpen}
        onOpenChange={setBulkEditOpen}
        count={selectedIds.size}
        onSave={(updates) => bulkEditMutation.mutate({ ids: Array.from(selectedIds), updates })}
        isPending={bulkEditMutation.isPending}
      />

      <BulkCompleteDialog
        open={bulkCompleteOpen}
        onOpenChange={setBulkCompleteOpen}
        count={selectedIds.size}
        onComplete={(completedDate, completedBy) => bulkCompleteMutation.mutate({ ids: Array.from(selectedIds), completedDate, completedBy })}
        isPending={bulkCompleteMutation.isPending}
      />

      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {selectedIds.size} Item{selectedIds.size !== 1 ? "s" : ""}?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently remove the selected maintenance items and their photos. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => bulkDeleteMutation.mutate(Array.from(selectedIds))} data-testid="button-confirm-bulk-delete">Delete {selectedIds.size} Item{selectedIds.size !== 1 ? "s" : ""}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={refreshOpen} onOpenChange={setRefreshOpen}>
        <DialogContent className="max-w-sm">
          <div className="flex items-center justify-between mb-2">
            <DialogHeader className="p-0"><DialogTitle>Change Report Dates</DialogTitle></DialogHeader>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setRefreshOpen(false)}>Cancel</Button>
              <Button onClick={() => { setWeeklyDays(tempDays); setRefreshOpen(false); }} className="bg-[#9a7352] hover:bg-[#856645] text-white" data-testid="button-apply-weekly-days">Apply</Button>
            </div>
          </div>
          <div className="space-y-4">
            <div>
              <Label>How many days do you want to include (includes today):</Label>
              <Input type="number" value={tempDays} onChange={(e) => setTempDays(Math.max(1, parseInt(e.target.value) || 1))} min={1} max={365} className="mt-2" data-testid="input-weekly-days" />
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
