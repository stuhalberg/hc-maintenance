import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { displayDate } from "@/lib/utils";
import { usePullToRefresh, PullToRefreshIndicator } from "@/hooks/use-pull-to-refresh";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { MultiSelectFilter } from "@/components/multi-select-filter";
import { DynamicDateFilter, EMPTY_DATE_FILTER, type DateFilterValue } from "@/components/dynamic-date-filter";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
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
import { Label } from "@/components/ui/label";
import {
  Plus, Search, CheckCircle2, Trash2, Pencil, Download,
  ArrowUpDown, ArrowUp, ArrowDown, Camera, ClipboardPaste, X, Loader2, Image,
  MoreHorizontal, ArrowUpCircle, FileText,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PRIORITY_COLORS, STATUS_COLORS } from "@/lib/constants";
import { MaintenanceFormDialog } from "@/components/maintenance-form-dialog";
import { useClipboardPaste, uploadPhotosToLog } from "@/hooks/use-clipboard-paste";
import { MobileFilterPanel } from "@/components/mobile-filter-panel";

import { MobileCard } from "@/components/mobile-card";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import type { ColumnDef } from "@/hooks/use-column-visibility";
import { ColumnVisibilityDropdown } from "@/components/column-visibility-dropdown";
import { useColumnResize } from "@/hooks/use-column-resize";
import { BulkEditDialog } from "@/components/bulk-edit-dialog";
import { BulkCompleteDialog } from "@/components/bulk-complete-dialog";
import { ExportDialog } from "@/components/export-dialog";

import type { MaintenanceLog, Cabin, ValidationItem, MaintenancePhoto } from "@shared/schema";

type SortKey = "cabinId" | "cabinName" | "description" | "notes" | "assignedTo" | "priority" | "status" | "type" | "logDate";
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

function PhotoCell({ logId }: { logId: number }) {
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

function TruncatedCell({ text }: { text: string }) {
  if (!text || text === "—") return <span className="text-[11px] text-muted-foreground">—</span>;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <p className="text-[11px] truncate cursor-pointer hover:text-primary" data-testid="truncated-text">
          {text}
        </p>
      </PopoverTrigger>
      <PopoverContent className="max-w-sm text-sm whitespace-pre-wrap" side="top">
        {text}
      </PopoverContent>
    </Popover>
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
    setPreviews((prev) => { prev.forEach((u) => URL.revokeObjectURL(u)); return []; });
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

  useEffect(() => {
    return () => { previews.forEach((u) => URL.revokeObjectURL(u)); };
  }, [previews]);

  const addFiles = useCallback((newFiles: File[]) => {
    setFiles((prev) => [...prev, ...newFiles]);
    const newPreviews = newFiles.map((f) => URL.createObjectURL(f));
    setPreviews((prev) => [...prev, ...newPreviews]);
  }, []);

  const handleFiles = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      addFiles(Array.from(e.target.files));
    }
    if (fileRef.current) fileRef.current.value = "";
  }, [addFiles]);

  useClipboardPaste(addFiles, open);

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
            <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1">
              <ClipboardPaste className="w-3 h-3" /> You can also paste images from your clipboard (Ctrl+V / Cmd+V)
            </p>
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

function MaintenanceDetailDialog({ item, open, onOpenChange }: { item: MaintenanceLog | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data: photos = [] } = useQuery<MaintenancePhoto[]>({
    queryKey: ["/api/maintenance-logs", item?.id, "photos"],
    enabled: !!item && open,
  });

  if (!item) return null;

  const orderItems = Array.isArray(item.orderItems) ? (item.orderItems as any[]) : [];
  const completedCount = orderItems.filter((i: any) => i.completed).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto" data-testid="maintenance-detail-dialog">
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
            <div className="col-span-2">
              <p className="text-xs text-muted-foreground font-medium">Task</p>
              <p className="text-sm">{item.description}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Person</p>
              <p className="text-sm">{item.assignedTo || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Priority</p>
              <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate ${PRIORITY_COLORS[item.priority || "Med"]}`}>{item.priority}</Badge>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Status</p>
              <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate ${STATUS_COLORS[item.status || "New"]}`}>{item.status}</Badge>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Type</p>
              <p className="text-sm">{item.type || "Non-Recurring"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Logged</p>
              <p className="text-sm">{displayDate(item.logDate) || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Assigned</p>
              <p className="text-sm">{item.assigned ? "Yes" : "No"}</p>
            </div>
          </div>

          <div>
            <p className="text-xs text-muted-foreground font-medium">Notes</p>
            <p className="text-sm whitespace-pre-wrap bg-muted/50 rounded-md p-2 mt-1">{item.notes || "—"}</p>
          </div>

          {item.comment && (
            <div>
              <p className="text-xs text-muted-foreground font-medium">Comment</p>
              <p className="text-sm whitespace-pre-wrap bg-muted/50 rounded-md p-2 mt-1">{item.comment}</p>
            </div>
          )}

          {orderItems.length > 0 && (
            <div>
              <p className="text-xs text-muted-foreground font-medium">Order Items ({completedCount}/{orderItems.length})</p>
              <div className="mt-1 space-y-1">
                {orderItems.map((oi: any, idx: number) => (
                  <div key={idx} className="flex items-center gap-2 text-sm">
                    <span className={oi.completed ? "line-through text-muted-foreground" : ""}>{oi.name}</span>
                    {oi.completed && <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="text-xs text-muted-foreground font-medium flex items-center gap-1">
              <Camera className="w-3.5 h-3.5" /> Photos ({photos.length})
            </p>
            {photos.length === 0 ? (
              <p className="text-sm text-muted-foreground mt-1">No photos attached</p>
            ) : (
              <div className="grid grid-cols-2 gap-2 mt-2">
                {photos.map((photo) => (
                  <a key={photo.id} href={photo.url} target="_blank" rel="noopener noreferrer" data-testid={`detail-photo-${photo.id}`}>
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

const MAINT_LOG_COLUMNS: ColumnDef[] = [
  { key: "cabinId", label: "Cabin" },
  { key: "cabinName", label: "Name" },
  { key: "description", label: "Task" },
  { key: "notes", label: "Notes" },
  { key: "assigned", label: "Assigned" },
  { key: "assignedTo", label: "Person" },
  { key: "priority", label: "Priority" },
  { key: "status", label: "Status" },
  { key: "type", label: "Type" },
  { key: "logDate", label: "Logged" },
  { key: "photos", label: "Photos" },
];

export default function MaintenanceLogPage() {
  const colVis = useColumnVisibility("maintenance-log", MAINT_LOG_COLUMNS);
  const colResize = useColumnResize("maintenance-log");
  const [search, setSearch] = useState("");
  const [filterPriorities, setFilterPriorities] = useState<string[]>([]);
  const [filterStatuses, setFilterStatuses] = useState<string[]>([]);
  const [filterAssigned, setFilterAssigned] = useState<string[]>([]);
  const [filterCabins, setFilterCabins] = useState<string[]>([]);
  const [filterAssignedBool, setFilterAssignedBool] = useState<string>("all");
  const [filterDate, setFilterDate] = useState<DateFilterValue>(EMPTY_DATE_FILTER);
  const [filterType, setFilterType] = useState<string[]>([]);
  const [filterOccupied, setFilterOccupied] = useState<string>("all");
  const [sortKey, setSortKey] = useState<SortKey>("logDate");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editItem, setEditItem] = useState<MaintenanceLog | null>(null);
  const [completeItem, setCompleteItem] = useState<MaintenanceLog | null>(null);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkCompleteOpen, setBulkCompleteOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<MaintenanceLog | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const handlePullRefresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["/api/maintenance-logs"] });
  }, [queryClient]);
  const { containerRef: pullRef, pullDistance, isRefreshing } = usePullToRefresh({ onRefresh: handlePullRefresh });

  const { data: authData } = useQuery<{ role: string }>({ queryKey: ["/api/auth/me"] });
  const canDelete = authData?.role !== "User";

  const { data: logs, isLoading } = useQuery<MaintenanceLog[]>({ queryKey: ["/api/maintenance-logs"] });
  const { data: photoCounts = {} } = useQuery<Record<number, number>>({ queryKey: ["/api/maintenance-photos/counts"] });
  const { data: cabins = [] } = useQuery<Cabin[]>({ queryKey: ["/api/cabins"] });
  const { data: people = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/people"] });
  const { data: priorities = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/priorities"] });
  const { data: maintStatuses = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/maint-statuses"] });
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

  const pendingAssignedRef = useRef<Set<number>>(new Set());
  const toggleAssignedMutation = useMutation({
    mutationFn: ({ id, assigned }: { id: number; assigned: boolean }) =>
      apiRequest("PATCH", `/api/maintenance-logs/${id}`, { assigned }),
    onMutate: async ({ id, assigned }) => {
      pendingAssignedRef.current.add(id);
      await queryClient.cancelQueries({ queryKey: ["/api/maintenance-logs"] });
      const prev = queryClient.getQueryData<MaintenanceLog[]>(["/api/maintenance-logs"]);
      queryClient.setQueryData<MaintenanceLog[]>(["/api/maintenance-logs"], (old) =>
        old?.map((l) => (l.id === id ? { ...l, assigned } : l))
      );
      return { prev };
    },
    onError: (err: Error, _vars, context) => {
      if (context?.prev) queryClient.setQueryData(["/api/maintenance-logs"], context.prev);
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
    onSettled: (_d, _e, vars) => {
      pendingAssignedRef.current.delete(vars.id);
      queryClient.invalidateQueries({ queryKey: ["/api/weekly-tasks"] });
    },
  });
  const handleToggleAssigned = useCallback((id: number, assigned: boolean) => {
    if (pendingAssignedRef.current.has(id)) return;
    toggleAssignedMutation.mutate({ id, assigned });
  }, [toggleAssignedMutation]);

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

  const openLogs = useMemo(() => (logs || []).filter((l) => l.status !== "Complete"), [logs]);

  const filtered = useMemo(() => {
    return openLogs.filter((log) => {
      const s = search.toLowerCase();
      const matchesSearch = !search || log.cabinName.toLowerCase().includes(s) || log.cabinId.toLowerCase().includes(s) || log.description.toLowerCase().includes(s) || (log.notes || "").toLowerCase().includes(s);
      const matchesPriority = filterPriorities.length === 0 || filterPriorities.includes(log.priority || "");
      const matchesStatus = filterStatuses.length === 0 || filterStatuses.includes(log.status || "");
      const matchesAssigned = filterAssigned.length === 0 || filterAssigned.includes(log.assignedTo || "");
      const matchesCabin = filterCabins.length === 0 || filterCabins.includes(log.cabinId);
      const matchesAssignedBool = filterAssignedBool === "all" || (filterAssignedBool === "yes" ? !!log.assigned : !log.assigned);
      const matchesOccupied = filterOccupied === "all" || (filterOccupied === "yes" ? !!log.assignIfOccupied : !log.assignIfOccupied);
      const logDateDay = (log.logDate || "").slice(0, 10);
      const matchesDate = (!filterDate.from || logDateDay >= filterDate.from) && (!filterDate.to || logDateDay <= filterDate.to);
      if (filterType.length > 0 && !filterType.includes(log.type || "Non-Recurring")) return false;
      return matchesSearch && matchesPriority && matchesStatus && matchesAssigned && matchesCabin && matchesAssignedBool && matchesOccupied && matchesDate;
    });
  }, [openLogs, search, filterPriorities, filterStatuses, filterAssigned, filterCabins, filterAssignedBool, filterOccupied, filterDate, filterType]);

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

  const hasActiveFilters = search !== "" || filterPriorities.length > 0 || filterStatuses.length > 0 || filterAssigned.length > 0 || filterCabins.length > 0 || filterAssignedBool !== "all" || filterOccupied !== "all" || (filterDate.from !== "" || filterDate.to !== "") || filterType.length > 0;
  const hasHiddenColumns = colVis.visibleCount < MAINT_LOG_COLUMNS.length;

  const csvColumnMap = [
    { key: "cabinId", header: "Cabin ID", getValue: (l: MaintenanceLog) => l.cabinId },
    { key: "cabinName", header: "Cabin Name", getValue: (l: MaintenanceLog) => l.cabinName },
    { key: "description", header: "Task", getValue: (l: MaintenanceLog) => l.description },
    { key: "notes", header: "Notes", getValue: (l: MaintenanceLog) => l.notes || "" },
    { key: "assigned", header: "Assigned", getValue: (l: MaintenanceLog) => l.assigned ? "Yes" : "No" },
    { key: "assignedTo", header: "Person", getValue: (l: MaintenanceLog) => l.assignedTo || "" },
    { key: "priority", header: "Priority", getValue: (l: MaintenanceLog) => l.priority || "" },
    { key: "status", header: "Status", getValue: (l: MaintenanceLog) => l.status || "" },
    { key: "type", header: "Type", getValue: (l: MaintenanceLog) => l.type || "Non-Recurring" },
    { key: "logDate", header: "Logged", getValue: (l: MaintenanceLog) => displayDate(l.logDate) || "" },
  ];

  const exportCSV = ({ allColumns, allData }: { allColumns: boolean; allData: boolean }) => {
    const cols = allColumns ? csvColumnMap : csvColumnMap.filter((c) => colVis.isVisible(c.key));
    const sourceData = allData ? openLogs : sorted;
    const headers = cols.map((c) => c.header);
    const rows = sourceData.map((l) => cols.map((c) => c.getValue(l)));
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${(v || "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `maintenance-log-${new Date().toISOString().split("T")[0]}.csv`; a.click();
    URL.revokeObjectURL(url);
    fetch("/api/audit-logs/export", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ page: "Maintenance Log" }) }).catch(() => {});
  };

  const uniqueCabinOptions = useMemo(() => {
    const ids = Array.from(new Set(openLogs.map((l) => l.cabinId))).filter(Boolean);
    return ids.map((id) => {
      const cab = cabins.find((c) => c.unitId === id);
      return { value: id, label: cab ? `${cab.name} - ${cab.unitId}` : id };
    }).sort((a, b) => a.label.localeCompare(b.label));
  }, [openLogs, cabins]);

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
          <h1 className="text-lg md:text-2xl font-bold tracking-tight" data-testid="text-maint-title">Maintenance Log</h1>
          <p className="text-xs text-muted-foreground mt-1">{sorted.length} open item{sorted.length !== 1 ? "s" : ""}</p>
        </div>
        <div className="flex gap-2">
          <div className="hidden md:block"><ColumnVisibilityDropdown {...colVis} /></div>
          <Button variant="outline" size="sm" onClick={() => setExportDialogOpen(true)} className="hidden md:inline-flex" data-testid="button-export-csv">
            <Download className="w-4 h-4 mr-1" /> Export CSV
          </Button>
          <Button size="sm" onClick={() => { setEditItem(null); setDialogOpen(true); }} className="bg-[#9a7352] text-white hidden md:inline-flex" data-testid="button-new-item">
            <Plus className="w-4 h-4 mr-1" /> New Item
          </Button>
        </div>
      </div>

      <div className="md:hidden">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8 h-8 text-xs" data-testid="input-mobile-search" />
          </div>
          <Button size="sm" onClick={() => { setEditItem(null); setDialogOpen(true); }} className="bg-[#9a7352] text-white h-8 px-2 text-xs shrink-0" data-testid="button-mobile-new-item">
            <Plus className="w-3.5 h-3.5 mr-0.5" />Task
          </Button>
          <MobileFilterPanel
            label="Filter & Sort"
            activeFilterCount={
              (filterCabins.length > 0 ? 1 : 0) + (filterPriorities.length > 0 ? 1 : 0) + (filterStatuses.length > 0 ? 1 : 0) +
              (filterAssigned.length > 0 ? 1 : 0) + (filterAssignedBool !== "all" ? 1 : 0) + (filterOccupied !== "all" ? 1 : 0) + (filterType.length > 0 ? 1 : 0) +
              (filterDate.from !== "" || filterDate.to !== "" ? 1 : 0)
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
              label="All Priorities"
              options={priorities.map((p) => ({ value: p.name, label: p.name }))}
              selected={filterPriorities}
              onChange={setFilterPriorities}
              testId="select-filter-priority"
            />
            <MultiSelectFilter
              label="All Statuses"
              options={maintStatuses.filter((s) => s.name !== "Complete").map((s) => ({ value: s.name, label: s.name }))}
              selected={filterStatuses}
              onChange={setFilterStatuses}
              testId="select-filter-status"
            />
            <MultiSelectFilter
              label="All People"
              options={people.map((p) => ({ value: p.name, label: p.name }))}
              selected={filterAssigned}
              onChange={setFilterAssigned}
              testId="select-filter-assigned"
            />
            <MultiSelectFilter
              label="All Tasks"
              options={[{ value: "yes", label: "Assigned" }, { value: "no", label: "Unassigned" }]}
              selected={filterAssignedBool === "all" ? [] : [filterAssignedBool]}
              onChange={(vals) => setFilterAssignedBool(vals.length === 0 || vals.length === 2 ? "all" : vals[0])}
              testId="select-filter-assigned-bool"
            />
            <MultiSelectFilter
              label="Occupied"
              options={[{ value: "yes", label: "Assign if Occupied" }, { value: "no", label: "Not Assign if Occupied" }]}
              selected={filterOccupied === "all" ? [] : [filterOccupied]}
              onChange={(vals) => setFilterOccupied(vals.length === 0 || vals.length === 2 ? "all" : vals[0])}
              testId="select-filter-occupied"
            />
            <MultiSelectFilter
              label="Type"
              options={[{ value: "Recurring", label: "Recurring" }, { value: "Non-Recurring", label: "Non-Recurring" }]}
              selected={filterType}
              onChange={setFilterType}
              testId="filter-type"
            />
            <DynamicDateFilter
              label="Log Date"
              value={filterDate}
              onChange={setFilterDate}
              testId="filter-log-date"
            />
            <div className="border-t pt-3 mt-1">
              <p className="text-sm font-medium mb-2">Sort By</p>
              <div className="flex items-center gap-1.5">
                <select
                  value={sortKey}
                  onChange={(e) => setSortKey(e.target.value as SortKey)}
                  className="h-8 text-xs flex-1 border rounded-md px-2 bg-background"
                  data-testid="mobile-sort-log-field"
                >
                  {[
                    { value: "cabinId", label: "Cabin" },
                    { value: "cabinName", label: "Name" },
                    { value: "description", label: "Task" },
                    { value: "notes", label: "Notes" },
                    { value: "assignedTo", label: "Person" },
                    { value: "priority", label: "Priority" },
                    { value: "status", label: "Status" },
                    { value: "type", label: "Type" },
                    { value: "logDate", label: "Logged" },
                  ].map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                <select
                  value={sortDir}
                  onChange={(e) => setSortDir(e.target.value as "asc" | "desc")}
                  className="h-8 text-xs w-[100px] border rounded-md px-2 bg-background"
                  data-testid="mobile-sort-log-dir"
                >
                  <option value="asc">A → Z</option>
                  <option value="desc">Z → A</option>
                </select>
              </div>
            </div>
          </MobileFilterPanel>
          <Button variant="outline" size="sm" onClick={() => setExportDialogOpen(true)} className="h-8 px-2 text-xs shrink-0" data-testid="button-mobile-export-csv">
            <Download className="w-3.5 h-3.5 mr-0.5" /> Export
          </Button>
        </div>
      </div>

      <div className="hidden md:block">
        <MobileFilterPanel activeFilterCount={
          (filterCabins.length > 0 ? 1 : 0) + (filterPriorities.length > 0 ? 1 : 0) + (filterStatuses.length > 0 ? 1 : 0) +
          (filterAssigned.length > 0 ? 1 : 0) + (filterAssignedBool !== "all" ? 1 : 0) + (filterOccupied !== "all" ? 1 : 0) + (filterType.length > 0 ? 1 : 0) +
          (filterDate.from !== "" || filterDate.to !== "" ? 1 : 0)
        }>
          <Card>
            <CardContent className="p-3">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <Input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8 h-8 text-xs" data-testid="input-search" />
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
                  label="All Priorities"
                  options={priorities.map((p) => ({ value: p.name, label: p.name }))}
                  selected={filterPriorities}
                  onChange={setFilterPriorities}
                  testId="select-filter-priority"
                />
                <MultiSelectFilter
                  label="All Statuses"
                  options={maintStatuses.filter((s) => s.name !== "Complete").map((s) => ({ value: s.name, label: s.name }))}
                  selected={filterStatuses}
                  onChange={setFilterStatuses}
                  testId="select-filter-status"
                />
                <MultiSelectFilter
                  label="All People"
                  options={people.map((p) => ({ value: p.name, label: p.name }))}
                  selected={filterAssigned}
                  onChange={setFilterAssigned}
                  testId="select-filter-assigned"
                />
                <MultiSelectFilter
                  label="All Tasks"
                  options={[{ value: "yes", label: "Assigned" }, { value: "no", label: "Unassigned" }]}
                  selected={filterAssignedBool === "all" ? [] : [filterAssignedBool]}
                  onChange={(vals) => setFilterAssignedBool(vals.length === 0 || vals.length === 2 ? "all" : vals[0])}
                  testId="select-filter-assigned-bool"
                />
                <MultiSelectFilter
                  label="Occupied"
                  options={[{ value: "yes", label: "Assign if Occupied" }, { value: "no", label: "Not Assign if Occupied" }]}
                  selected={filterOccupied === "all" ? [] : [filterOccupied]}
                  onChange={(vals) => setFilterOccupied(vals.length === 0 || vals.length === 2 ? "all" : vals[0])}
                  testId="select-filter-occupied"
                />
                <MultiSelectFilter
                  label="Type"
                  options={[{ value: "Recurring", label: "Recurring" }, { value: "Non-Recurring", label: "Non-Recurring" }]}
                  selected={filterType}
                  onChange={setFilterType}
                  testId="filter-type"
                />
                <DynamicDateFilter
                  label="Log Date"
                  value={filterDate}
                  onChange={setFilterDate}
                  testId="filter-log-date"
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
          <Button size="sm" variant="outline" onClick={() => setBulkCompleteOpen(true)} data-testid="button-bulk-complete">
            <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Mark Complete
          </Button>
          {canDelete && (
            <Button size="sm" variant="outline" className="text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => setBulkDeleteOpen(true)} data-testid="button-bulk-delete">
              <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())} data-testid="button-clear-selection">
            <X className="w-3.5 h-3.5 mr-1" /> Clear
          </Button>
        </div>
      )}

      <div className="md:hidden space-y-2">
        <div className="flex items-center gap-2 bg-muted/50 rounded-lg px-3 py-2 sticky top-0 z-10" data-testid="mobile-select-all-bar">
          <Checkbox
            checked={sorted.length > 0 && sorted.every((l) => selectedIds.has(l.id))}
            onCheckedChange={() => toggleSelectAll(sorted)}
            data-testid="checkbox-mobile-select-all"
          />
          <span className="text-xs text-muted-foreground">
            {selectedIds.size} of {sorted.length} selected
          </span>
          {selectedIds.size > 0 && (
            <div className="flex items-center gap-1 ml-auto flex-wrap">
              <Button size="sm" variant="outline" onClick={() => setBulkEditOpen(true)} data-testid="button-mobile-bulk-edit">
                <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
              </Button>
              <Button size="sm" variant="outline" onClick={() => setBulkCompleteOpen(true)} data-testid="button-mobile-bulk-complete">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Complete
              </Button>
              {canDelete && (
                <Button size="sm" variant="outline" className="text-destructive border-destructive/30" onClick={() => setBulkDeleteOpen(true)} data-testid="button-mobile-bulk-delete">
                  <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
                </Button>
              )}
            </div>
          )}
        </div>

        {sorted.length === 0 ? (
          <p className="text-center py-10 text-muted-foreground text-xs">No maintenance items found</p>
        ) : sorted.map((log) => (
          <div
            key={log.id}
            data-testid={`mobile-card-log-${log.id}`}
            className={`border rounded-lg px-3 py-2 bg-background transition-colors ${
              selectedIds.has(log.id) ? "border-primary/50 bg-primary/5" : "border-border"
            } cursor-pointer active:bg-muted/50`}
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('button, [role="menuitem"], [role="checkbox"], [role="combobox"], label, input')) return;
              setDetailItem(log);
            }}
          >
            <div className="flex items-start gap-2">
              <div className="pt-0.5 shrink-0">
                <Checkbox
                  checked={selectedIds.has(log.id)}
                  onCheckedChange={() => toggleSelect(log.id)}
                  data-testid={`mobile-card-log-${log.id}-checkbox`}
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-1">
                  <p className="text-sm font-semibold leading-tight line-clamp-2 flex-1 min-w-0" data-testid={`mobile-card-log-${log.id}-title`}>
                    {log.description}
                  </p>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0 -mt-0.5 -mr-1" data-testid={`button-mobile-actions-${log.id}`}>
                        <MoreHorizontal className="w-4 h-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setTimeout(() => { setEditItem(log); setDialogOpen(true); }, 0)} data-testid={`mobile-menu-edit-${log.id}`}>
                        <Pencil className="w-3.5 h-3.5 mr-2" /> Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setTimeout(() => { setEditItem({ ...log, status: "Escalated" }); setDialogOpen(true); }, 0)} data-testid={`mobile-menu-escalate-${log.id}`}>
                        <ArrowUpCircle className="w-3.5 h-3.5 mr-2" /> Escalate
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setTimeout(() => { setCompleteItem(log); setCompleteOpen(true); }, 0)} data-testid={`mobile-menu-complete-${log.id}`}>
                        <CheckCircle2 className="w-3.5 h-3.5 mr-2" /> Mark Complete
                      </DropdownMenuItem>
                      {canDelete && (
                        <DropdownMenuItem onSelect={() => setTimeout(() => setDeleteId(log.id), 0)} className="text-destructive" data-testid={`mobile-menu-delete-${log.id}`}>
                          <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5 truncate">{log.cabinName}{log.logDate ? <span className="ml-1.5 opacity-70">· {displayDate(log.logDate)}</span> : null}{(photoCounts[log.id] || 0) > 0 && <span className="ml-1.5 inline-flex items-center gap-0.5 opacity-70"><Camera className="w-2.5 h-2.5 inline" />{photoCounts[log.id]}</span>}</p>
                <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                  <Badge variant="secondary" className={`text-[9px] px-1.5 py-0 leading-4 no-default-hover-elevate no-default-active-elevate ${PRIORITY_COLORS[log.priority || "Med"]}`}>{log.priority}</Badge>
                  <Badge variant="secondary" className={`text-[9px] px-1.5 py-0 leading-4 no-default-hover-elevate no-default-active-elevate ${STATUS_COLORS[log.status || "New"]}`}>{log.status}</Badge>
                  <span className="text-[9px] text-muted-foreground border rounded px-1 py-0 leading-4">{log.type || "Non-Rec"}</span>
                  {log.assignedTo && <span className="text-[9px] text-muted-foreground border rounded px-1 py-0 leading-4 truncate max-w-[80px]">{log.assignedTo}</span>}
                  <Checkbox
                    checked={!!log.assigned}
                    onCheckedChange={(checked) => handleToggleAssigned(log.id, !!checked)}
                    className="h-3.5 w-3.5 ml-auto"
                    data-testid={`mobile-checkbox-assigned-${log.id}`}
                  />
                  <span className="text-[9px] text-muted-foreground">Assign</span>
                </div>
                {log.notes?.trim() && (
                  <p className="text-[10px] text-muted-foreground mt-1 line-clamp-1" data-testid={`mobile-card-notes-${log.id}`}>
                    <FileText className="w-2.5 h-2.5 inline mr-0.5 -mt-px" />{log.notes.trim()}
                  </p>
                )}
              </div>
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
                  <TableHead style={{ width: 40 }} className="text-xs"></TableHead>
                  {colVis.isVisible("cabinId") && <SortableHead label="Cabin" sortKey="cabinId" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="cabinId" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("cabinId") }} />}
                  {colVis.isVisible("cabinName") && <SortableHead label="Name" sortKey="cabinName" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="cabinName" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("cabinName") }} />}
                  {colVis.isVisible("description") && <SortableHead label="Task" sortKey="description" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="description" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("description") }} />}
                  {colVis.isVisible("notes") && <SortableHead label="Notes" sortKey="notes" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="notes" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("notes") }} />}
                  {colVis.isVisible("assigned") && <TableHead className="text-xs resizable-th" style={{ width: colResize.getWidth("assigned") }}>Assigned<div className="resize-handle" onMouseDown={(e) => colResize.onMouseDown("assigned", e)} onDoubleClick={() => colResize.onDoubleClick("assigned")} /></TableHead>}
                  {colVis.isVisible("assignedTo") && <SortableHead label="Person" sortKey="assignedTo" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="assignedTo" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("assignedTo") }} />}
                  {colVis.isVisible("priority") && <SortableHead label="Priority" sortKey="priority" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="priority" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("priority") }} />}
                  {colVis.isVisible("status") && <SortableHead label="Status" sortKey="status" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="status" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("status") }} />}
                  {colVis.isVisible("type") && <SortableHead label="Type" sortKey="type" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="type" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("type") }} />}
                  {colVis.isVisible("logDate") && <SortableHead label="Logged" sortKey="logDate" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="logDate" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("logDate") }} />}
                  {colVis.isVisible("photos") && <TableHead className="text-xs resizable-th" style={{ width: colResize.getWidth("photos") }}>Photos<div className="resize-handle" onMouseDown={(e) => colResize.onMouseDown("photos", e)} onDoubleClick={() => colResize.onDoubleClick("photos")} /></TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.length === 0 ? (
                  <TableRow><TableCell colSpan={colVis.visibleCount + 2} className="text-center py-10 text-muted-foreground text-xs">No maintenance items found</TableCell></TableRow>
                ) : sorted.map((log) => (
                  <TableRow key={log.id} data-testid={`row-log-${log.id}`} className={selectedIds.has(log.id) ? "bg-primary/5" : ""}>
                    <TableCell className="px-2 py-1.5">
                      <Checkbox
                        checked={selectedIds.has(log.id)}
                        onCheckedChange={() => toggleSelect(log.id)}
                        data-testid={`checkbox-row-${log.id}`}
                      />
                    </TableCell>
                    <TableCell className="py-1.5">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-6 w-6 mobile-touch-target" data-testid={`button-actions-${log.id}`}>
                            <MoreHorizontal className="w-3.5 h-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start">
                          <DropdownMenuItem onSelect={() => setTimeout(() => { setEditItem(log); setDialogOpen(true); }, 0)} data-testid={`menu-edit-${log.id}`}>
                            <Pencil className="w-3.5 h-3.5 mr-2" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setTimeout(() => { setEditItem({ ...log, status: "Escalated" }); setDialogOpen(true); }, 0)} data-testid={`menu-escalate-${log.id}`}>
                            <ArrowUpCircle className="w-3.5 h-3.5 mr-2" /> Escalate
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setTimeout(() => { setCompleteItem(log); setCompleteOpen(true); }, 0)} data-testid={`menu-complete-${log.id}`}>
                            <CheckCircle2 className="w-3.5 h-3.5 mr-2" /> Mark Complete
                          </DropdownMenuItem>
                          {canDelete && (
                            <DropdownMenuItem onSelect={() => setTimeout(() => setDeleteId(log.id), 0)} className="text-destructive" data-testid={`menu-delete-${log.id}`}>
                              <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                    {colVis.isVisible("cabinId") && <TableCell className="truncate-cell text-[11px] py-1.5 overflow-hidden"><TruncatedCell text={log.cabinId} /></TableCell>}
                    {colVis.isVisible("cabinName") && <TableCell className="truncate-cell text-[11px] font-medium py-1.5 overflow-hidden"><TruncatedCell text={log.cabinName} /></TableCell>}
                    {colVis.isVisible("description") && <TableCell className="truncate-cell text-[11px] py-1.5 overflow-hidden"><TruncatedCell text={log.description} /></TableCell>}
                    {colVis.isVisible("notes") && <TableCell className="truncate-cell text-[11px] py-1.5 overflow-hidden"><TruncatedCell text={log.notes || "—"} /></TableCell>}
                    {colVis.isVisible("assigned") && <TableCell className="py-1.5 text-center overflow-hidden">
                      <Checkbox
                        checked={!!log.assigned}
                        onCheckedChange={(checked) => handleToggleAssigned(log.id, !!checked)}
                        data-testid={`checkbox-assigned-${log.id}`}
                      />
                    </TableCell>}
                    {colVis.isVisible("assignedTo") && <TableCell className="truncate-cell text-[11px] py-1.5 overflow-hidden"><TruncatedCell text={log.assignedTo || "—"} /></TableCell>}
                    {colVis.isVisible("priority") && <TableCell className="truncate-cell py-1.5 overflow-hidden">
                      <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate ${PRIORITY_COLORS[log.priority || "Med"]}`}>{log.priority}</Badge>
                    </TableCell>}
                    {colVis.isVisible("status") && <TableCell className="truncate-cell py-1.5 overflow-hidden">
                      <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate ${STATUS_COLORS[log.status || "New"]}`}>{log.status}</Badge>
                      {(log.status === "Need to Order" || log.status === "Ordered") && Array.isArray(log.orderItems) && (log.orderItems as any[]).length > 0 && (
                        <span className="text-[9px] text-muted-foreground ml-1">{(log.orderItems as any[]).filter((i: any) => i.completed).length}/{(log.orderItems as any[]).length}</span>
                      )}
                    </TableCell>}
                    {colVis.isVisible("type") && <TableCell className="truncate-cell text-[11px] py-1.5 overflow-hidden"><TruncatedCell text={log.type || "Non-Recurring"} /></TableCell>}
                    {colVis.isVisible("logDate") && <TableCell className="truncate-cell text-[11px] py-1.5 overflow-hidden"><TruncatedCell text={displayDate(log.logDate) || "—"} /></TableCell>}
                    {colVis.isVisible("photos") && <TableCell className="truncate-cell py-1.5 overflow-hidden"><PhotoCell logId={log.id} /></TableCell>}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <MaintenanceFormDialog open={dialogOpen} onOpenChange={setDialogOpen} editItem={editItem} />

      <MarkCompleteDialog item={completeItem} open={completeOpen} onOpenChange={setCompleteOpen} />

      <MaintenanceDetailDialog item={detailItem} open={detailItem !== null} onOpenChange={(open) => { if (!open) setDetailItem(null); }} />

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
