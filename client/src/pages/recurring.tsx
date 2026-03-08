import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { displayDate } from "@/lib/utils";
import { usePullToRefresh, PullToRefreshIndicator } from "@/hooks/use-pull-to-refresh";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { SearchableCabinSelect } from "@/components/searchable-cabin-select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Plus, Search, Trash2, Pencil, ChevronDown, ChevronLeft, ChevronRight, X, ArrowUpDown, ArrowUp, ArrowDown, MoreHorizontal, RefreshCw, Play, User, Calendar, Clock, AlertTriangle, FileText, Download, ChevronsUpDown, Check } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { STATUS_COLORS, PRIORITY_COLORS } from "@/lib/constants";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import type { ColumnDef } from "@/hooks/use-column-visibility";
import { useColumnResize } from "@/hooks/use-column-resize";
import { ColumnVisibilityDropdown } from "@/components/column-visibility-dropdown";
import { MobileFilterPanel } from "@/components/mobile-filter-panel";
import { MobileCard } from "@/components/mobile-card";
import { ExportDialog } from "@/components/export-dialog";
import type { RecurringMaintenance, Cabin, ValidationItem, RecurringTask } from "@shared/schema";
import { type RecurrencePattern, parseRecurrencePattern, getNextDueDate, describePattern, patternToJson, defaultPattern } from "@shared/recurrence";

type SortKey = "cabinId" | "cabinName" | "description" | "assignedTo" | "priority" | "status" | "startDate" | "lastDone" | "recurrDays" | "nextDue";
type SortDir = "asc" | "desc";

function MultiSelectFilter({ label, options, selected, onChange, testId }: {
  label: string; options: string[]; selected: Set<string>; onChange: (val: Set<string>) => void; testId: string;
}) {
  const [open, setOpen] = useState(false);
  const [filterText, setFilterText] = useState("");
  const filteredOptions = useMemo(() => {
    if (!filterText.trim()) return options;
    const q = filterText.toLowerCase();
    return options.filter((o) => o.toLowerCase().includes(q));
  }, [options, filterText]);
  const toggle = useCallback((val: string) => {
    const next = new Set(selected);
    if (next.has(val)) next.delete(val); else next.add(val);
    onChange(next);
  }, [selected, onChange]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="gap-1 min-w-[120px] justify-between h-8 text-xs" data-testid={`button-filter-${testId}`}>
          <span className="truncate">{selected.size === 0 ? label : `${label} (${selected.size})`}</span>
          <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start">
        <div className="p-2 border-b">
          <Input placeholder={`Search ${label.toLowerCase()}...`} value={filterText} onChange={(e) => setFilterText(e.target.value)} className="h-8 text-xs" data-testid={`input-filter-search-${testId}`} />
        </div>
        <div className="border-b p-1.5 flex gap-1">
          <Button variant="ghost" size="sm" className="flex-1 text-xs h-7" onClick={() => onChange(new Set(options))} data-testid={`button-selectall-${testId}`}>Select All</Button>
          <Button variant="ghost" size="sm" className="flex-1 text-xs h-7" onClick={() => onChange(new Set())} data-testid={`button-clear-${testId}`}>Clear All</Button>
        </div>
        <div className="max-h-56 overflow-auto p-1">
          {filteredOptions.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">No matches</p>
          ) : filteredOptions.map((opt) => (
            <label key={opt} className="flex items-center gap-2 px-2 py-1.5 rounded-md cursor-pointer hover-elevate text-xs" data-testid={`option-${testId}-${opt}`}>
              <Checkbox checked={selected.has(opt)} onCheckedChange={() => toggle(opt)} />
              <span className="truncate">{opt}</span>
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function SortableHeader({ label, sortKey, currentSort, currentDir, onSort, style, colKey, onResizeMouseDown, onResizeDoubleClick }: {
  label: string; sortKey: SortKey; currentSort: SortKey | null; currentDir: SortDir; onSort: (key: SortKey) => void; style?: React.CSSProperties; colKey?: string; onResizeMouseDown?: (key: string, e: React.MouseEvent) => void; onResizeDoubleClick?: (key: string) => void;
}) {
  const isActive = currentSort === sortKey;
  return (
    <TableHead className="cursor-pointer select-none text-xs resizable-th" style={style} onClick={() => onSort(sortKey)} data-testid={`th-sort-recurring-${sortKey}`}>
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        {label}
        {isActive ? (currentDir === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />) : <ArrowUpDown className="w-3 h-3 opacity-30" />}
      </span>
      {colKey && onResizeMouseDown && <div className="resize-handle" onMouseDown={(e) => { e.stopPropagation(); onResizeMouseDown(colKey, e); }} onDoubleClick={() => onResizeDoubleClick?.(colKey)} />}
    </TableHead>
  );
}

function TruncatedCell({ text }: { text: string }) {
  if (!text || text === "—") return <span className="text-[11px] text-muted-foreground">—</span>;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <p className="text-[11px] truncate cursor-pointer hover:text-primary">
          {text}
        </p>
      </PopoverTrigger>
      <PopoverContent className="max-w-sm text-sm whitespace-pre-wrap" side="top">
        {text}
      </PopoverContent>
    </Popover>
  );
}

const DAY_NAMES = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const MONTH_NAMES_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function RecurrencePatternBuilder({ pattern, onChange }: { pattern: RecurrencePattern; onChange: (p: RecurrencePattern) => void }) {
  const [monthlyMode, setMonthlyMode] = useState<"dayOfMonth" | "weekday">(pattern.weekOfMonth ? "weekday" : "dayOfMonth");

  const updateField = (fields: Partial<RecurrencePattern>) => {
    onChange({ ...pattern, ...fields });
  };

  const handleTypeChange = (type: RecurrencePattern["type"]) => {
    const base: RecurrencePattern = { type, interval: pattern.interval || 1 };
    if (type === "weekly") base.dayOfWeek = pattern.dayOfWeek || "monday";
    if (type === "monthly") base.dayOfMonth = pattern.dayOfMonth || 1;
    if (type === "yearly") { base.monthOfYear = pattern.monthOfYear || 1; base.dayOfMonth = pattern.dayOfMonth || 1; }
    onChange(base);
  };

  const handleMonthlyModeChange = (mode: "dayOfMonth" | "weekday") => {
    setMonthlyMode(mode);
    if (mode === "dayOfMonth") {
      onChange({ type: "monthly", interval: pattern.interval, dayOfMonth: pattern.dayOfMonth || 1 });
    } else {
      onChange({ type: "monthly", interval: pattern.interval, weekOfMonth: pattern.weekOfMonth || 1, dayOfWeek: pattern.dayOfWeek || "monday" });
    }
  };

  const typeLabel = pattern.type === "daily" ? "day(s)" : pattern.type === "weekly" ? "week(s)" : pattern.type === "monthly" ? "month(s)" : "year(s)";

  return (
    <div className="space-y-3 border rounded-md p-3 bg-muted/30" data-testid="recurrence-pattern-builder">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label className="text-xs">Repeat</Label>
          <Select value={pattern.type} onValueChange={(v) => handleTypeChange(v as RecurrencePattern["type"])}>
            <SelectTrigger className="h-8 text-xs" data-testid="select-recurrence-type"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="daily">Daily</SelectItem>
              <SelectItem value="weekly">Weekly</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
              <SelectItem value="yearly">Yearly</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Every</Label>
          <div className="flex items-center gap-1.5">
            <Input type="number" min={1} max={999} value={pattern.interval} onChange={(e) => updateField({ interval: Math.max(1, parseInt(e.target.value) || 1) })} className="h-8 text-xs w-16" data-testid="input-recurrence-interval" />
            <span className="text-xs text-muted-foreground">{typeLabel}</span>
          </div>
        </div>
      </div>

      {pattern.type === "weekly" && (
        <div>
          <Label className="text-xs">On</Label>
          <Select value={pattern.dayOfWeek || "monday"} onValueChange={(v) => updateField({ dayOfWeek: v })}>
            <SelectTrigger className="h-8 text-xs" data-testid="select-recurrence-dayofweek"><SelectValue /></SelectTrigger>
            <SelectContent>
              {DAY_NAMES.map((d) => <SelectItem key={d} value={d}>{d.charAt(0).toUpperCase() + d.slice(1)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}

      {pattern.type === "monthly" && (
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 cursor-pointer text-xs">
              <input type="radio" checked={monthlyMode === "dayOfMonth"} onChange={() => handleMonthlyModeChange("dayOfMonth")} className="accent-primary" />
              Day of month
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer text-xs">
              <input type="radio" checked={monthlyMode === "weekday"} onChange={() => handleMonthlyModeChange("weekday")} className="accent-primary" />
              Specific weekday
            </label>
          </div>
          {monthlyMode === "dayOfMonth" ? (
            <div>
              <Label className="text-xs">Day</Label>
              <Input type="number" min={1} max={31} value={pattern.dayOfMonth || 1} onChange={(e) => updateField({ dayOfMonth: Math.min(31, Math.max(1, parseInt(e.target.value) || 1)) })} className="h-8 text-xs w-20" data-testid="input-recurrence-dayofmonth" />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Which</Label>
                <Select value={String(pattern.weekOfMonth || 1)} onValueChange={(v) => updateField({ weekOfMonth: parseInt(v) })}>
                  <SelectTrigger className="h-8 text-xs" data-testid="select-recurrence-weekofmonth"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1st</SelectItem>
                    <SelectItem value="2">2nd</SelectItem>
                    <SelectItem value="3">3rd</SelectItem>
                    <SelectItem value="4">4th</SelectItem>
                    <SelectItem value="5">Last</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Weekday</Label>
                <Select value={pattern.dayOfWeek || "monday"} onValueChange={(v) => updateField({ dayOfWeek: v })}>
                  <SelectTrigger className="h-8 text-xs" data-testid="select-recurrence-weekday"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DAY_NAMES.map((d) => <SelectItem key={d} value={d}>{d.charAt(0).toUpperCase() + d.slice(1)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
        </div>
      )}

      {pattern.type === "yearly" && (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label className="text-xs">Month</Label>
            <Select value={String(pattern.monthOfYear || 1)} onValueChange={(v) => updateField({ monthOfYear: parseInt(v) })}>
              <SelectTrigger className="h-8 text-xs" data-testid="select-recurrence-month"><SelectValue /></SelectTrigger>
              <SelectContent>
                {MONTH_NAMES_SHORT.map((m, i) => <SelectItem key={i + 1} value={String(i + 1)}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Day</Label>
            <Input type="number" min={1} max={31} value={pattern.dayOfMonth || 1} onChange={(e) => updateField({ dayOfMonth: Math.min(31, Math.max(1, parseInt(e.target.value) || 1)) })} className="h-8 text-xs w-20" data-testid="input-recurrence-day" />
          </div>
        </div>
      )}

      <p className="text-xs text-muted-foreground italic" data-testid="text-recurrence-description">{describePattern(pattern)}</p>
    </div>
  );
}

function getItemPattern(item: RecurringMaintenance): RecurrencePattern | null {
  return parseRecurrencePattern(item.recurrencePattern, item.recurrDays);
}

function getItemNextDueDate(item: RecurringMaintenance): Date | null {
  const anchor = item.startDate || item.lastDone;
  if (!anchor) return null;
  const pattern = getItemPattern(item);
  if (!pattern) return null;
  return getNextDueDate(pattern, new Date(anchor));
}

function getItemDescription(item: RecurringMaintenance): string {
  const pattern = getItemPattern(item);
  return pattern ? describePattern(pattern) : item.recurrDays ? `Every ${item.recurrDays} days` : "Every 365 days";
}

function MultiTaskSelect({ recurringTasks, selectedTaskIds, onMultiChange, testId }: {
  recurringTasks: RecurringTask[];
  selectedTaskIds: number[];
  onMultiChange: (ids: number[]) => void;
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const sorted = [...recurringTasks].sort((a, b) => a.name.localeCompare(b.name));
  const filtered = search.trim()
    ? sorted.filter((t) => t.name.toLowerCase().includes(search.toLowerCase()))
    : sorted;

  const selectedSet = new Set(selectedTaskIds);

  const toggleTask = (id: number) => {
    const next = new Set(selectedSet);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onMultiChange(Array.from(next));
  };

  const selectAll = () => onMultiChange(filtered.map((t) => t.id));
  const clearAll = () => onMultiChange([]);

  const removeTask = (id: number) => onMultiChange(selectedTaskIds.filter((tid) => tid !== id));

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch("");
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  useEffect(() => {
    if (open && inputRef.current) inputRef.current.focus();
  }, [open]);

  const selectedTaskObjects = selectedTaskIds
    .map((id) => recurringTasks.find((t) => t.id === id))
    .filter(Boolean) as RecurringTask[];

  return (
    <div ref={containerRef} className="relative" data-testid={testId}>
      <button
        type="button"
        onClick={() => { setOpen(!open); setSearch(""); }}
        className={`flex min-h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background cursor-pointer hover:bg-accent/50 ${selectedTaskIds.length === 0 ? "text-muted-foreground" : ""}`}
        data-testid={testId ? `${testId}-trigger` : undefined}
      >
        <span className="truncate">
          {selectedTaskIds.length === 0
            ? "Search & select tasks..."
            : `${selectedTaskIds.length} task${selectedTaskIds.length !== 1 ? "s" : ""} selected`}
        </span>
        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
      </button>
      {selectedTaskObjects.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1.5" data-testid={testId ? `${testId}-tags` : undefined}>
          {selectedTaskObjects.map((task) => (
            <span key={task.id} className="inline-flex items-center gap-1 rounded-md bg-blue-100 text-blue-800 px-2 py-0.5 text-xs font-medium">
              {task.name}
              <button type="button" onClick={(e) => { e.stopPropagation(); removeTask(task.id); }} className="hover:text-blue-600" data-testid={testId ? `${testId}-remove-${task.id}` : undefined}>
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-md border bg-popover text-popover-foreground shadow-md">
          <div className="flex items-center border-b px-3">
            <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
            <input
              ref={inputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks..."
              className="flex h-9 w-full bg-transparent py-2 text-sm outline-none placeholder:text-muted-foreground"
              data-testid={testId ? `${testId}-search` : undefined}
            />
          </div>
          <div className="flex items-center justify-between px-3 py-1.5 border-b">
            <button type="button" onClick={selectAll} className="text-xs text-blue-600 hover:text-blue-800 font-medium" data-testid={testId ? `${testId}-select-all` : undefined}>
              Select All ({filtered.length})
            </button>
            <div className="flex items-center gap-2">
              <button type="button" onClick={clearAll} className="text-xs text-muted-foreground hover:text-foreground" data-testid={testId ? `${testId}-clear-all` : undefined}>
                Clear
              </button>
              <button type="button" onClick={() => { setOpen(false); setSearch(""); }} className="text-xs font-medium bg-primary text-primary-foreground px-3 py-1 rounded-md hover:bg-primary/90" data-testid={testId ? `${testId}-done` : undefined}>
                Done
              </button>
            </div>
          </div>
          <div className="max-h-[200px] overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <div className="py-4 text-center text-xs text-muted-foreground">No tasks found</div>
            ) : filtered.map((task) => {
              const tp = parseRecurrencePattern(task.recurrencePattern, task.recurrDays);
              return (
                <button
                  key={task.id}
                  type="button"
                  className={`relative flex w-full cursor-pointer select-none items-center rounded-sm py-1 pl-7 pr-2 text-xs outline-none hover:bg-accent hover:text-accent-foreground ${selectedSet.has(task.id) ? "bg-accent" : ""}`}
                  onClick={() => toggleTask(task.id)}
                  data-testid={testId ? `${testId}-option-${task.id}` : undefined}
                >
                  {selectedSet.has(task.id) && <Check className="absolute left-2 h-3.5 w-3.5" />}
                  <span>{task.name} ({tp ? describePattern(tp) : `${task.recurrDays ?? 365}d`})</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function AddRecurringDialog({ open, onClose, editItem, isAdmin }: { open: boolean; onClose: () => void; editItem: RecurringMaintenance | null; isAdmin: boolean }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [cabinId, setCabinId] = useState("");
  const [selectedCabins, setSelectedCabins] = useState<string[]>([]);
  const [recurringTaskId, setRecurringTaskId] = useState("");
  const [selectedTaskIds, setSelectedTaskIds] = useState<number[]>([]);
  const [description, setDescription] = useState("");
  const [assignedTo, setAssignedTo] = useState("Josh");
  const [priority, setPriority] = useState("High");
  const [status, setStatus] = useState("Active");
  const [recurrPattern, setRecurrPattern] = useState<RecurrencePattern>(defaultPattern());
  const [startDate, setStartDate] = useState("");
  const [lastDone, setLastDone] = useState("");

  const { data: cabins = [] } = useQuery<Cabin[]>({ queryKey: ["/api/cabins"] });
  const { data: people = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/people"] });
  const { data: dbPriorities = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/priorities"] });
  const { data: recurringStatuses = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/recurring-statuses"] });
  const { data: recurringTasks = [] } = useQuery<RecurringTask[]>({ queryKey: ["/api/validation/recurring-tasks"] });

  const isNewMode = !editItem;

  const selectedTask = useMemo(() => {
    if (isNewMode) return null;
    if (!recurringTaskId || recurringTaskId === "custom") return null;
    return recurringTasks.find((t) => t.id === parseInt(recurringTaskId)) || null;
  }, [recurringTaskId, recurringTasks, isNewMode]);

  useEffect(() => {
    if (open && editItem) {
      setCabinId(editItem.cabinId);
      setSelectedCabins([]);
      setRecurringTaskId(editItem.recurringTaskId?.toString() || "");
      setSelectedTaskIds([]);
      setDescription(editItem.description);
      setAssignedTo(editItem.assignedTo || "Josh");
      setPriority(editItem.priority || "High");
      setStatus(editItem.status || "Active");
      const parsed = parseRecurrencePattern(editItem.recurrencePattern, editItem.recurrDays);
      setRecurrPattern(parsed || defaultPattern());
      setStartDate(editItem.startDate || "");
      setLastDone(editItem.lastDone || "");
    } else if (open) {
      setCabinId("");
      setSelectedCabins([]);
      setRecurringTaskId("");
      setSelectedTaskIds([]);
      setDescription("");
      setAssignedTo("Josh");
      setPriority("High");
      setStatus("Active");
      setRecurrPattern(defaultPattern());
      setStartDate("");
      setLastDone("");
    }
  }, [open, editItem]);

  useEffect(() => {
    if (selectedTask) {
      setDescription(selectedTask.name);
      const parsed = parseRecurrencePattern(selectedTask.recurrencePattern, selectedTask.recurrDays);
      setRecurrPattern(parsed || defaultPattern());
    }
  }, [selectedTask]);

  const canSave = editItem
    ? cabinId && description.trim()
    : selectedCabins.length > 0 && (selectedTaskIds.length > 0 || description.trim());

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editItem) {
        const data: Record<string, unknown> = {
          cabinId,
          recurringTaskId: recurringTaskId && recurringTaskId !== "custom" ? parseInt(recurringTaskId) : null,
          description,
          assignedTo,
          priority,
          status,
          recurrencePattern: patternToJson(recurrPattern),
          recurrDays: recurrPattern.type === "daily" ? recurrPattern.interval : null,
        };
        data.startDate = startDate || null;
        if (isAdmin) data.lastDone = lastDone || null;
        return apiRequest("PATCH", `/api/recurring-maintenance/${editItem.id}`, data);
      }

      const tasksToCreate: { taskId: number | null; desc: string; pattern: string; recurrDays: number | null }[] = [];
      if (selectedTaskIds.length > 0) {
        for (const tid of selectedTaskIds) {
          const task = recurringTasks.find((t) => t.id === tid);
          if (task) {
            const tp = parseRecurrencePattern(task.recurrencePattern, task.recurrDays);
            tasksToCreate.push({
              taskId: task.id,
              desc: task.name,
              pattern: task.recurrencePattern || patternToJson(tp || defaultPattern()),
              recurrDays: tp?.type === "daily" ? tp.interval : null,
            });
          }
        }
      } else if (description.trim()) {
        tasksToCreate.push({
          taskId: null,
          desc: description.trim(),
          pattern: patternToJson(recurrPattern),
          recurrDays: recurrPattern.type === "daily" ? recurrPattern.interval : null,
        });
      }

      let createdCount = 0;
      for (const cId of selectedCabins) {
        for (const taskInfo of tasksToCreate) {
          await apiRequest("POST", "/api/recurring-maintenance", {
            cabinId: cId,
            recurringTaskId: taskInfo.taskId,
            description: taskInfo.desc,
            assignedTo,
            priority,
            status,
            startDate: startDate || null,
            recurrencePattern: taskInfo.pattern,
            recurrDays: taskInfo.recurrDays,
          });
          createdCount++;
        }
      }
      return { count: createdCount };
    },
    onSuccess: (result: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/recurring-maintenance"] });
      const count = result?.count || 1;
      toast({ title: editItem ? "Task updated" : `Created ${count} recurring task${count !== 1 ? "s" : ""}` });
      onClose();
    },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50" data-testid="recurring-form-dialog">
      <div className="fixed inset-0 bg-black/80" onClick={onClose} />
      <div className="fixed inset-0 z-50 border bg-background p-4 shadow-lg overflow-y-auto md:inset-auto md:left-[50%] md:top-[50%] md:w-full md:max-w-lg md:translate-x-[-50%] md:translate-y-[-50%] md:p-6 md:rounded-lg md:max-h-[90vh]">
        <div className="space-y-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-lg font-semibold leading-none tracking-tight">{editItem ? "Edit Recurring Task" : "New Recurring Task"}</h2>
            <div className="flex items-center gap-3">
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending || !canSave} data-testid="button-save-recurring">
                {saveMutation.isPending ? "Saving..." : editItem ? "Update" : "Create"}
              </Button>
            </div>
          </div>
          <div>
            <Label>{editItem ? "Cabin" : "Cabin(s)"}</Label>
            {editItem ? (
              <SearchableCabinSelect
                cabins={cabins}
                value={cabinId}
                onChange={setCabinId}
                disabled={true}
                placeholder="Select cabin..."
                testId="select-recurring-cabin"
              />
            ) : (
              <SearchableCabinSelect
                cabins={cabins}
                value=""
                onChange={(val) => {
                  if (!selectedCabins.includes(val)) setSelectedCabins([...selectedCabins, val]);
                }}
                multi={true}
                selectedCabins={selectedCabins}
                onMultiChange={setSelectedCabins}
                placeholder="Search & select cabins..."
                testId="select-recurring-cabin"
              />
            )}
          </div>
          <div>
            <Label>{editItem ? "Task" : "Task(s)"}</Label>
            {editItem ? (
              <Select value={recurringTaskId} onValueChange={setRecurringTaskId}>
                <SelectTrigger data-testid="select-recurring-task"><SelectValue placeholder="Select task..." /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="custom">Custom (no template)</SelectItem>
                  {[...recurringTasks].sort((a, b) => a.name.localeCompare(b.name)).map((t) => {
                    const tp = parseRecurrencePattern(t.recurrencePattern, t.recurrDays);
                    return <SelectItem key={t.id} value={t.id.toString()}>{t.name} ({tp ? describePattern(tp) : `${t.recurrDays ?? 365}d`})</SelectItem>;
                  })}
                </SelectContent>
              </Select>
            ) : (
              <MultiTaskSelect
                recurringTasks={recurringTasks}
                selectedTaskIds={selectedTaskIds}
                onMultiChange={setSelectedTaskIds}
                testId="select-recurring-task"
              />
            )}
          </div>
          {editItem && selectedTask && (
            <div className="bg-muted/50 rounded-md p-3 space-y-1">
              <p className="text-xs text-muted-foreground font-medium">Task Details (read-only)</p>
              <p className="text-sm"><span className="font-medium">Notes:</span> {selectedTask.notes || "—"}</p>
              <p className="text-sm"><span className="font-medium">Schedule:</span> {(() => { const tp = parseRecurrencePattern(selectedTask.recurrencePattern, selectedTask.recurrDays); return tp ? describePattern(tp) : `${selectedTask.recurrDays ?? 365} days`; })()}</p>
            </div>
          )}
          {editItem && (
            <div>
              <Label>Task</Label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} disabled={!!selectedTask} data-testid="input-recurring-description" />
            </div>
          )}
          {isNewMode && selectedTaskIds.length === 0 && (
            <div>
              <Label>Custom Task Description</Label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Enter custom task description..." data-testid="input-recurring-description" />
              <p className="text-[11px] text-muted-foreground mt-1">Only used when no task templates are selected above.</p>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Person</Label>
              <Select value={assignedTo} onValueChange={setAssignedTo}>
                <SelectTrigger data-testid="select-recurring-assigned"><SelectValue /></SelectTrigger>
                <SelectContent>{people.map((p) => <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Priority</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger data-testid="select-recurring-priority"><SelectValue /></SelectTrigger>
                <SelectContent>{dbPriorities.map((p) => <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger data-testid="select-recurring-status"><SelectValue /></SelectTrigger>
              <SelectContent>{recurringStatuses.map((s) => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {editItem && (
            <div>
              <Label>Schedule</Label>
              <p className="text-sm text-muted-foreground border rounded-md px-3 py-2 bg-muted/30" data-testid="text-recurring-schedule-readonly">{describePattern(recurrPattern)}</p>
              <p className="text-[11px] text-muted-foreground mt-1">Schedule is managed from the recurring task template in Data Validation.</p>
            </div>
          )}
          <div>
            <Label>Starting Date</Label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} data-testid="input-recurring-startdate" />
          </div>
          {isAdmin && editItem && (
            <div>
              <Label>Last Done</Label>
              <Input type="date" value={lastDone} onChange={(e) => setLastDone(e.target.value)} data-testid="input-recurring-lastdone" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function RecurringDetailDialog({ item, open, onOpenChange, cabinLookup, getDaysUntilDue, recurringTasks }: {
  item: RecurringMaintenance | null; open: boolean; onOpenChange: (o: boolean) => void;
  cabinLookup: Record<string, string>; getDaysUntilDue: (item: RecurringMaintenance) => number | null;
  recurringTasks: RecurringTask[];
}) {
  if (!item) return null;

  const daysUntilDue = getDaysUntilDue(item);
  const isOverdue = daysUntilDue !== null && daysUntilDue < 0;
  const isDueSoon = daysUntilDue !== null && daysUntilDue >= 0 && daysUntilDue <= 14;
  const linkedTask = item.recurringTaskId ? recurringTasks.find((t) => t.id === item.recurringTaskId) : null;
  const nextDueDateObj = getItemNextDueDate(item);
  const nextDueDate = nextDueDateObj ? nextDueDateObj.toLocaleDateString() : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto" data-testid="recurring-detail-dialog">
        <DialogHeader>
          <DialogTitle data-testid="text-recurring-detail-title">{item.cabinId} - {cabinLookup[item.cabinId] || item.cabinId}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-x-6 gap-y-3">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Cabin ID</p>
              <p className="text-sm" data-testid="text-recurring-detail-cabinid">{item.cabinId}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Cabin Name</p>
              <p className="text-sm" data-testid="text-recurring-detail-cabinname">{cabinLookup[item.cabinId] || "—"}</p>
            </div>
            <div className="col-span-2">
              <p className="text-xs text-muted-foreground font-medium">Task</p>
              <p className="text-sm" data-testid="text-recurring-detail-task">{item.description}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Person</p>
              <p className="text-sm" data-testid="text-recurring-detail-person">{item.assignedTo || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Priority</p>
              <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate ${PRIORITY_COLORS[item.priority || "High"]}`} data-testid="badge-recurring-detail-priority">{item.priority || "High"}</Badge>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Status</p>
              <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate ${STATUS_COLORS[item.status || "Active"]}`} data-testid="badge-recurring-detail-status">{item.status || "Active"}</Badge>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Schedule</p>
              <p className="text-sm" data-testid="text-recurring-detail-frequency">{getItemDescription(item)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Starting Date</p>
              <p className="text-sm" data-testid="text-recurring-detail-startdate">{displayDate(item.startDate) || "Not set"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Last Done</p>
              <p className="text-sm" data-testid="text-recurring-detail-lastdone">{displayDate(item.lastDone) || "Never"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Next Due</p>
              <div className="flex items-center gap-1.5" data-testid="text-recurring-detail-nextdue">
                {nextDueDate ? (
                  <>
                    <span className="text-sm">{nextDueDate}</span>
                    {isOverdue && (
                      <Badge variant="secondary" className="text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300">
                        {Math.abs(daysUntilDue!)}d overdue
                      </Badge>
                    )}
                    {isDueSoon && !isOverdue && (
                      <Badge variant="secondary" className="text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                        Due in {daysUntilDue}d
                      </Badge>
                    )}
                  </>
                ) : (
                  <span className="text-sm text-muted-foreground">—</span>
                )}
              </div>
            </div>
          </div>

          {linkedTask?.notes && (
            <div>
              <p className="text-xs text-muted-foreground font-medium">Notes</p>
              <p className="text-sm whitespace-pre-wrap bg-muted/50 rounded-md p-2 mt-1" data-testid="text-recurring-detail-notes">{linkedTask.notes}</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const RECURRING_COLUMNS: ColumnDef[] = [
  { key: "cabinId", label: "Cabin" },
  { key: "cabinName", label: "Name" },
  { key: "description", label: "Task" },
  { key: "assignedTo", label: "Person" },
  { key: "priority", label: "Priority" },
  { key: "status", label: "Status" },
  { key: "startDate", label: "Starting Date" },
  { key: "lastDone", label: "Last Done" },
  { key: "recurrDays", label: "Schedule" },
  { key: "nextDue", label: "Next Due" },
];

function RecurringBulkEditDialog({ open, onOpenChange, count, onSave, isPending }: {
  open: boolean; onOpenChange: (o: boolean) => void; count: number;
  onSave: (updates: Record<string, string>) => void; isPending: boolean;
}) {
  const UNCHANGED = "__unchanged__";
  const [assignedTo, setAssignedTo] = useState(UNCHANGED);
  const [priority, setPriority] = useState(UNCHANGED);
  const [status, setStatus] = useState(UNCHANGED);
  const { data: people = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/people"] });
  const { data: priorities = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/priorities"] });
  const { data: recurringStatuses = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/recurring-statuses"] });

  useEffect(() => { if (open) { setAssignedTo(UNCHANGED); setPriority(UNCHANGED); setStatus(UNCHANGED); } }, [open]);

  const hasChanges = assignedTo !== UNCHANGED || priority !== UNCHANGED || status !== UNCHANGED;
  const handleSave = () => {
    const updates: Record<string, string> = {};
    if (assignedTo !== UNCHANGED) updates.assignedTo = assignedTo;
    if (priority !== UNCHANGED) updates.priority = priority;
    if (status !== UNCHANGED) updates.status = status;
    onSave(updates);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md [&>button.absolute]:hidden" data-testid="recurring-bulk-edit-dialog">
        <div className="flex items-center justify-between">
          <DialogHeader className="p-0"><DialogTitle>Edit {count} Item{count !== 1 ? "s" : ""}</DialogTitle></DialogHeader>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button size="sm" onClick={handleSave} disabled={!hasChanges || isPending} data-testid="button-recurring-bulk-save">
              {isPending ? "Saving..." : `Update ${count}`}
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Only fields you change will be updated.</p>
        <div className="space-y-3">
          <div>
            <Label className="text-xs">Person</Label>
            <Select value={assignedTo} onValueChange={setAssignedTo}>
              <SelectTrigger className="h-8 text-xs" data-testid="recurring-bulk-select-assigned"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={UNCHANGED}>— No change —</SelectItem>
                {people.map((p) => <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Priority</Label>
            <Select value={priority} onValueChange={setPriority}>
              <SelectTrigger className="h-8 text-xs" data-testid="recurring-bulk-select-priority"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={UNCHANGED}>— No change —</SelectItem>
                {priorities.map((p) => <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-8 text-xs" data-testid="recurring-bulk-select-status"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={UNCHANGED}>— No change —</SelectItem>
                {recurringStatuses.map((s) => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function RecurringPage() {
  const colVis = useColumnVisibility("recurring-maintenance", RECURRING_COLUMNS);
  const colResize = useColumnResize("recurring-maintenance");
  const [search, setSearch] = useState("");
  const [selectedCabins, setSelectedCabins] = useState<Set<string>>(new Set());
  const [selectedAssigned, setSelectedAssigned] = useState<Set<string>>(new Set());
  const [selectedPriorities, setSelectedPriorities] = useState<Set<string>>(new Set());
  const [selectedStatuses, setSelectedStatuses] = useState<Set<string>>(new Set());
  const [selectedNextDue, setSelectedNextDue] = useState<Set<string>>(new Set());
  const [selectedFrequency, setSelectedFrequency] = useState<Set<string>>(new Set());
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editItem, setEditItem] = useState<RecurringMaintenance | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [detailItem, setDetailItem] = useState<RecurringMaintenance | null>(null);
  const [syncResults, setSyncResults] = useState<{ totalRecurring: number; updatedCount: number; updates: { cabinId: string; cabinName: string; task: string; completedDate: string }[] } | null>(null);
  const [runResults, setRunResults] = useState<{ totalActive: number; createdCount: number; skippedAlreadyOpenCount: number; skippedNotDueCount: number; created: { cabinId: string; cabinName: string; task: string }[] } | null>(null);
  const [page, setPage] = useState(1);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const pageSize = 50;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const handlePullRefresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["/api/recurring-maintenance"] });
  }, [queryClient]);
  const { containerRef: pullRef, pullDistance, isRefreshing } = usePullToRefresh({ onRefresh: handlePullRefresh });

  const { data: authData } = useQuery<{ role: string }>({ queryKey: ["/api/auth/me"] });
  const isAdmin = authData?.role === "Administrator";

  const { data: items, isLoading } = useQuery<RecurringMaintenance[]>({ queryKey: ["/api/recurring-maintenance"] });
  const { data: cabins } = useQuery<Cabin[]>({ queryKey: ["/api/cabins"] });
  const { data: recurringTasks = [] } = useQuery<RecurringTask[]>({ queryKey: ["/api/validation/recurring-tasks"] });
  const { data: autoRunStatus } = useQuery<{ lastRun: string | null }>({ queryKey: ["/api/recurring-maintenance/auto-run-status"] });

  const cabinLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of cabins || []) map[c.unitId] = c.name;
    return map;
  }, [cabins]);

  const recurringTaskNotesLookup = useMemo(() => {
    const map: Record<number, string> = {};
    for (const t of recurringTasks) if (t.notes) map[t.id] = t.notes;
    return map;
  }, [recurringTasks]);

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/recurring-maintenance/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/recurring-maintenance"] }); setDeleteId(null); toast({ title: "Task deleted" }); },
  });

  const bulkEditMutation = useMutation({
    mutationFn: (data: { ids: number[]; updates: Record<string, string> }) => apiRequest("POST", "/api/recurring-maintenance/bulk-edit", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/recurring-maintenance"] });
      toast({ title: `Updated ${selectedIds.size} item${selectedIds.size !== 1 ? "s" : ""}` });
      setSelectedIds(new Set());
      setBulkEditOpen(false);
    },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const syncMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/recurring-maintenance/sync-last-done");
      return await res.json() as { totalRecurring: number; updatedCount: number; updates: { cabinId: string; cabinName: string; task: string; completedDate: string }[] };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/recurring-maintenance"] });
      setSyncResults(data);
    },
    onError: (err: Error) => toast({ title: "Sync failed", description: err.message, variant: "destructive" }),
  });

  const runTasksMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/recurring-maintenance/run-tasks");
      return await res.json() as { totalActive: number; createdCount: number; skippedAlreadyOpenCount: number; skippedNotDueCount: number; created: { cabinId: string; cabinName: string; task: string }[] };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/recurring-maintenance"] });
      queryClient.invalidateQueries({ queryKey: ["/api/maintenance-logs"] });
      setRunResults(data);
    },
    onError: (err: Error) => toast({ title: "Run tasks failed", description: err.message, variant: "destructive" }),
  });

  const getDaysUntilDue = (item: RecurringMaintenance) => {
    const nextDue = getItemNextDueDate(item);
    if (!nextDue) return null;
    return Math.ceil((nextDue.getTime() - Date.now()) / 86400000);
  };

  const cabinOptions = useMemo(() => {
    const names = new Set<string>();
    for (const item of items || []) { const name = cabinLookup[item.cabinId] || item.cabinId; if (name) names.add(name); }
    return Array.from(names).sort();
  }, [items, cabinLookup]);

  const assignedOptions = useMemo(() => Array.from(new Set((items || []).filter((i) => i.assignedTo).map((i) => i.assignedTo!))).sort(), [items]);
  const priorityOptions = useMemo(() => Array.from(new Set((items || []).filter((i) => i.priority).map((i) => i.priority!))).sort(), [items]);
  const statusOptions = useMemo(() => Array.from(new Set((items || []).filter((i) => i.status).map((i) => i.status!))).sort(), [items]);
  const nextDueOptions = ["Past Due", "Next 7 Days", "More than 7 Days"];
  const frequencyOptions = useMemo(() => Array.from(new Set((items || []).map((i) => getItemDescription(i)))).sort(), [items]);

  const hasActiveFilters = selectedCabins.size > 0 || selectedAssigned.size > 0 || selectedPriorities.size > 0 || selectedStatuses.size > 0 || selectedNextDue.size > 0 || selectedFrequency.size > 0;

  const handleSort = useCallback((key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("asc"); }
  }, [sortKey]);

  const filtered = useMemo(() => {
    let result = items || [];
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter((item) => item.cabinId.toLowerCase().includes(q) || item.description.toLowerCase().includes(q) || (cabinLookup[item.cabinId] || "").toLowerCase().includes(q) || (item.assignedTo || "").toLowerCase().includes(q));
    }
    if (selectedCabins.size > 0) result = result.filter((item) => selectedCabins.has(cabinLookup[item.cabinId] || item.cabinId));
    if (selectedAssigned.size > 0) result = result.filter((item) => item.assignedTo && selectedAssigned.has(item.assignedTo));
    if (selectedPriorities.size > 0) result = result.filter((item) => item.priority && selectedPriorities.has(item.priority));
    if (selectedStatuses.size > 0) result = result.filter((item) => item.status && selectedStatuses.has(item.status));
    if (selectedNextDue.size > 0) {
      result = result.filter((item) => {
        const days = getDaysUntilDue(item);
        if (days === null) return selectedNextDue.has("More than 7 Days");
        if (days < 0) return selectedNextDue.has("Past Due");
        if (days <= 7) return selectedNextDue.has("Next 7 Days");
        return selectedNextDue.has("More than 7 Days");
      });
    }
    if (selectedFrequency.size > 0) result = result.filter((item) => selectedFrequency.has(getItemDescription(item)));

    if (sortKey) {
      const dir = sortDir === "asc" ? 1 : -1;
      result = result.slice().sort((a, b) => {
        let va: any, vb: any;
        if (sortKey === "cabinName") { va = cabinLookup[a.cabinId] || a.cabinId; vb = cabinLookup[b.cabinId] || b.cabinId; }
        else if (sortKey === "nextDue") { va = getDaysUntilDue(a) ?? 99999; vb = getDaysUntilDue(b) ?? 99999; return (va - vb) * dir; }
        else if (sortKey === "recurrDays") { va = getItemDescription(a); vb = getItemDescription(b); }
        else { va = a[sortKey as keyof RecurringMaintenance] ?? ""; vb = b[sortKey as keyof RecurringMaintenance] ?? ""; }
        return String(va).localeCompare(String(vb), undefined, { sensitivity: "base" }) * dir;
      });
    }
    return result;
  }, [items, search, selectedCabins, selectedAssigned, selectedPriorities, selectedStatuses, selectedNextDue, selectedFrequency, sortKey, sortDir, cabinLookup]);

  useEffect(() => { setPage(1); }, [search, selectedCabins, selectedAssigned, selectedPriorities, selectedStatuses, selectedNextDue, selectedFrequency, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginatedItems = useMemo(() => filtered.slice((page - 1) * pageSize, page * pageSize), [filtered, page, pageSize]);

  const clearAllFilters = () => { setSelectedCabins(new Set()); setSelectedAssigned(new Set()); setSelectedPriorities(new Set()); setSelectedStatuses(new Set()); setSelectedNextDue(new Set()); setSelectedFrequency(new Set()); };

  const hasHiddenColumns = colVis.visibleCount < RECURRING_COLUMNS.length;

  const csvColumnMap = [
    { key: "cabinId", header: "Cabin ID", getValue: (r: RecurringMaintenance) => r.cabinId },
    { key: "cabinName", header: "Cabin Name", getValue: (r: RecurringMaintenance) => cabinLookup[r.cabinId] || "" },
    { key: "description", header: "Task", getValue: (r: RecurringMaintenance) => r.description },
    { key: "assignedTo", header: "Person", getValue: (r: RecurringMaintenance) => r.assignedTo || "" },
    { key: "priority", header: "Priority", getValue: (r: RecurringMaintenance) => r.priority || "" },
    { key: "status", header: "Status", getValue: (r: RecurringMaintenance) => r.status || "" },
    { key: "startDate", header: "Starting Date", getValue: (r: RecurringMaintenance) => displayDate(r.startDate) || "" },
    { key: "lastDone", header: "Last Done", getValue: (r: RecurringMaintenance) => displayDate(r.lastDone) || "" },
    { key: "recurrDays", header: "Schedule", getValue: (r: RecurringMaintenance) => getItemDescription(r) },
    { key: "nextDue", header: "Next Due", getValue: (r: RecurringMaintenance) => {
      const nextDue = getItemNextDueDate(r);
      if (!nextDue) return "";
      const days = Math.ceil((nextDue.getTime() - Date.now()) / 86400000);
      if (days < 0) return `${nextDue.toLocaleDateString()} (${Math.abs(days)}d overdue)`;
      return `${nextDue.toLocaleDateString()} (${days}d)`;
    }},
  ];

  const exportCSV = ({ allColumns, allData }: { allColumns: boolean; allData: boolean }) => {
    const cols = allColumns ? csvColumnMap : csvColumnMap.filter((c) => colVis.isVisible(c.key));
    const sourceData = allData ? (items || []) : filtered;
    const headers = cols.map((c) => c.header);
    const rows = sourceData.map((r) => cols.map((c) => c.getValue(r)));
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${(v || "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `recurring-maintenance-${new Date().toISOString().split("T")[0]}.csv`; a.click();
    URL.revokeObjectURL(url);
    fetch("/api/audit-logs/export", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ page: "Recurring Maintenance" }) }).catch(() => {});
  };

  if (isLoading) return <div className="p-3 md:p-6 space-y-4"><Skeleton className="h-8 w-48" /><Skeleton className="h-96 w-full" /></div>;

  return (
    <div ref={pullRef} className="p-4 md:p-6 space-y-4 overflow-auto">
      <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg md:text-2xl font-bold tracking-tight" data-testid="text-recurring-title">Recurring Maintenance</h1>
          <p className="text-xs text-muted-foreground mt-1">
            {filtered.length} recurring task{filtered.length !== 1 ? "s" : ""}
            {hasActiveFilters && ` (filtered from ${(items || []).length})`}
            {autoRunStatus?.lastRun && (
              <span className="ml-2 inline-flex items-center gap-1">
                <Clock className="w-3 h-3" /> Auto-check last ran: {autoRunStatus.lastRun}
              </span>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <div className="hidden md:block"><ColumnVisibilityDropdown {...colVis} /></div>
          <Button size="sm" variant="outline" onClick={() => setExportDialogOpen(true)} className="hidden md:inline-flex" data-testid="button-export-csv">
            <Download className="w-4 h-4 mr-1" /> Export CSV
          </Button>
          <Button size="sm" variant="outline" onClick={() => runTasksMutation.mutate()} disabled={runTasksMutation.isPending} data-testid="button-run-tasks">
            <Play className={`w-4 h-4 mr-1 ${runTasksMutation.isPending ? "animate-pulse" : ""}`} />
            {runTasksMutation.isPending ? "Creating..." : "Create Tasks in Log"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending} data-testid="button-sync-last-done">
            <RefreshCw className={`w-4 h-4 mr-1 ${syncMutation.isPending ? "animate-spin" : ""}`} />
            {syncMutation.isPending ? "Checking..." : "Run Last Completed Check"}
          </Button>
          <Button size="sm" onClick={() => { setEditItem(null); setDialogOpen(true); }} className="bg-[#9a7352] text-white hidden md:inline-flex" data-testid="button-new-recurring">
            <Plus className="w-4 h-4 mr-1" /> New Task
          </Button>
        </div>
      </div>

      <div className="md:hidden">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input placeholder="Search tasks..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8 h-8 text-xs" data-testid="input-search-recurring-mobile" />
          </div>
          <MobileFilterPanel
            label="Filter & Sort"
            activeFilterCount={
              (selectedCabins.size > 0 ? 1 : 0) + (selectedAssigned.size > 0 ? 1 : 0) + (selectedPriorities.size > 0 ? 1 : 0) +
              (selectedStatuses.size > 0 ? 1 : 0) + (selectedNextDue.size > 0 ? 1 : 0) + (selectedFrequency.size > 0 ? 1 : 0)
            }
          >
            <MultiSelectFilter label="Cabin" options={cabinOptions} selected={selectedCabins} onChange={setSelectedCabins} testId="recurring-cabin" />
            <MultiSelectFilter label="Assigned" options={assignedOptions} selected={selectedAssigned} onChange={setSelectedAssigned} testId="recurring-assigned" />
            <MultiSelectFilter label="Priority" options={priorityOptions} selected={selectedPriorities} onChange={setSelectedPriorities} testId="recurring-priority" />
            <MultiSelectFilter label="Status" options={statusOptions} selected={selectedStatuses} onChange={setSelectedStatuses} testId="recurring-status" />
            <MultiSelectFilter label="Next Due" options={nextDueOptions} selected={selectedNextDue} onChange={setSelectedNextDue} testId="recurring-nextdue" />
            <MultiSelectFilter label="Schedule" options={frequencyOptions} selected={selectedFrequency} onChange={setSelectedFrequency} testId="recurring-frequency" />
            <div className="border-t pt-3 mt-1">
              <p className="text-sm font-medium mb-2">Sort By</p>
              <div className="flex items-center gap-1.5">
                <select
                  value={sortKey || "cabinName"}
                  onChange={(e) => setSortKey(e.target.value as SortKey)}
                  className="h-8 text-xs flex-1 border rounded-md px-2 bg-background"
                  data-testid="mobile-sort-recurring-field"
                >
                  {[
                    { value: "cabinId", label: "Cabin" },
                    { value: "cabinName", label: "Name" },
                    { value: "description", label: "Task" },
                    { value: "assignedTo", label: "Person" },
                    { value: "priority", label: "Priority" },
                    { value: "status", label: "Status" },
                    { value: "startDate", label: "Starting Date" },
                    { value: "lastDone", label: "Last Done" },
                    { value: "recurrDays", label: "Schedule" },
                    { value: "nextDue", label: "Next Due" },
                  ].map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                <select
                  value={sortDir}
                  onChange={(e) => setSortDir(e.target.value as "asc" | "desc")}
                  className="h-8 text-xs w-[100px] border rounded-md px-2 bg-background"
                  data-testid="mobile-sort-recurring-dir"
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

      <div className="hidden md:block">
        <MobileFilterPanel activeFilterCount={
          (selectedCabins.size > 0 ? 1 : 0) + (selectedAssigned.size > 0 ? 1 : 0) + (selectedPriorities.size > 0 ? 1 : 0) +
          (selectedStatuses.size > 0 ? 1 : 0) + (selectedNextDue.size > 0 ? 1 : 0) + (selectedFrequency.size > 0 ? 1 : 0)
        }>
          <Card>
            <CardContent className="p-4">
              <div className="flex flex-col gap-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="Search tasks..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8 h-8 text-xs" data-testid="input-search-recurring" />
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <MultiSelectFilter label="Cabin" options={cabinOptions} selected={selectedCabins} onChange={setSelectedCabins} testId="recurring-cabin" />
                  <MultiSelectFilter label="Assigned" options={assignedOptions} selected={selectedAssigned} onChange={setSelectedAssigned} testId="recurring-assigned" />
                  <MultiSelectFilter label="Priority" options={priorityOptions} selected={selectedPriorities} onChange={setSelectedPriorities} testId="recurring-priority" />
                  <MultiSelectFilter label="Status" options={statusOptions} selected={selectedStatuses} onChange={setSelectedStatuses} testId="recurring-status" />
                  <MultiSelectFilter label="Next Due" options={nextDueOptions} selected={selectedNextDue} onChange={setSelectedNextDue} testId="recurring-nextdue" />
                  <MultiSelectFilter label="Schedule" options={frequencyOptions} selected={selectedFrequency} onChange={setSelectedFrequency} testId="recurring-frequency" />
                  {hasActiveFilters && (
                    <>
                      <div className="h-6 w-px bg-border mx-1" />
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {Array.from(selectedCabins).map((v) => <Badge key={`c-${v}`} variant="secondary" className="gap-1 text-xs">{v}<X className="w-3 h-3 cursor-pointer" onClick={() => { const n = new Set(selectedCabins); n.delete(v); setSelectedCabins(n); }} /></Badge>)}
                        {Array.from(selectedAssigned).map((v) => <Badge key={`a-${v}`} variant="secondary" className="gap-1 text-xs">{v}<X className="w-3 h-3 cursor-pointer" onClick={() => { const n = new Set(selectedAssigned); n.delete(v); setSelectedAssigned(n); }} /></Badge>)}
                        {Array.from(selectedPriorities).map((v) => <Badge key={`p-${v}`} variant="secondary" className="gap-1 text-xs">{v}<X className="w-3 h-3 cursor-pointer" onClick={() => { const n = new Set(selectedPriorities); n.delete(v); setSelectedPriorities(n); }} /></Badge>)}
                        {Array.from(selectedStatuses).map((v) => <Badge key={`s-${v}`} variant="secondary" className="gap-1 text-xs">{v}<X className="w-3 h-3 cursor-pointer" onClick={() => { const n = new Set(selectedStatuses); n.delete(v); setSelectedStatuses(n); }} /></Badge>)}
                        {Array.from(selectedNextDue).map((v) => <Badge key={`nd-${v}`} variant="secondary" className="gap-1 text-xs">{v}<X className="w-3 h-3 cursor-pointer" onClick={() => { const n = new Set(selectedNextDue); n.delete(v); setSelectedNextDue(n); }} /></Badge>)}
                        {Array.from(selectedFrequency).map((v) => <Badge key={`f-${v}`} variant="secondary" className="gap-1 text-xs">{v}<X className="w-3 h-3 cursor-pointer" onClick={() => { const n = new Set(selectedFrequency); n.delete(v); setSelectedFrequency(n); }} /></Badge>)}
                        <Button variant="ghost" size="sm" className="text-xs text-muted-foreground" onClick={clearAllFilters} data-testid="button-clear-all-recurring-filters">Clear all</Button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </MobileFilterPanel>
      </div>

      <div className="md:hidden space-y-2">
        <div className="flex items-center gap-2 pb-1">
          <Checkbox
            checked={filtered.length > 0 && filtered.every((i) => selectedIds.has(i.id))}
            onCheckedChange={(checked) => {
              if (checked) setSelectedIds(new Set(filtered.map((i) => i.id)));
              else setSelectedIds(new Set());
            }}
            data-testid="checkbox-select-all-recurring-mobile"
          />
          <span className="text-xs text-muted-foreground">{selectedIds.size} of {filtered.length} selected</span>
          {selectedIds.size > 0 && (
            <Button size="sm" variant="outline" className="h-6 text-xs ml-auto" onClick={() => setBulkEditOpen(true)} data-testid="button-recurring-mobile-bulk-edit">
              <Pencil className="w-3 h-3 mr-1" /> Edit
            </Button>
          )}
        </div>
        {filtered.length === 0 ? (
          <div className="text-center py-10 text-muted-foreground text-sm" data-testid="text-no-recurring-mobile">No recurring tasks found</div>
        ) : filtered.map((item) => {
          const daysUntilDue = getDaysUntilDue(item);
          const isOverdue = daysUntilDue !== null && daysUntilDue < 0;
          const isDueSoon = daysUntilDue !== null && daysUntilDue >= 0 && daysUntilDue <= 14;
          return (
            <div key={item.id} className="flex items-start gap-2">
              <Checkbox
                checked={selectedIds.has(item.id)}
                onCheckedChange={(checked) => {
                  const next = new Set(selectedIds);
                  if (checked) next.add(item.id); else next.delete(item.id);
                  setSelectedIds(next);
                }}
                className="mt-3"
                data-testid={`checkbox-recurring-mobile-${item.id}`}
              />
              <div className="flex-1 min-w-0">
            <MobileCard
              testId={`card-recurring-${item.id}`}
              title={item.description}
              subtitle={cabinLookup[item.cabinId] || item.cabinId}
              onClick={() => setDetailItem(item)}
              badges={
                <>
                  <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate ${STATUS_COLORS[item.status || "Active"]}`}>{item.status || "Active"}</Badge>
                  <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate ${PRIORITY_COLORS[item.priority || "High"]}`}>{item.priority || "High"}</Badge>
                  {(() => {
                    const nextDue = getItemNextDueDate(item);
                    if (nextDue) {
                      const dateStr = nextDue.toLocaleDateString("en-US", { month: "short", day: "numeric" });
                      return (
                        <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate ${isOverdue ? "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300" : isDueSoon ? "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300" : "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300"}`}>
                          {dateStr}{isOverdue ? ` (${Math.abs(daysUntilDue!)}d overdue)` : ` (${daysUntilDue}d)`}
                        </Badge>
                      );
                    }
                    return null;
                  })()}
                </>
              }
              details={
                <>
                  {item.assignedTo && (
                    <div className="flex items-center gap-1">
                      <User className="w-3 h-3" />
                      <span>{item.assignedTo}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>{getItemDescription(item)}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    <span>Start: {displayDate(item.startDate) || "Not set"}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    <span>Last done: {displayDate(item.lastDone) || "Never"}</span>
                  </div>
                  {item.recurringTaskId && recurringTaskNotesLookup[item.recurringTaskId] && (
                    <div className="flex items-start gap-1 mt-0.5">
                      <FileText className="w-3 h-3 mt-0.5 shrink-0" />
                      <span className="line-clamp-2">{recurringTaskNotesLookup[item.recurringTaskId]}</span>
                    </div>
                  )}
                </>
              }
              actions={
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" data-testid={`button-actions-recurring-mobile-${item.id}`}>
                      <MoreHorizontal className="w-4 h-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setTimeout(() => { setEditItem(item); setDialogOpen(true); }, 0)} data-testid={`menu-edit-recurring-mobile-${item.id}`}>
                      <Pencil className="w-3.5 h-3.5 mr-2" /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setTimeout(() => setDeleteId(item.id), 0)} className="text-destructive" data-testid={`menu-delete-recurring-mobile-${item.id}`}>
                      <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              }
            />
              </div>
            </div>
          );
        })}
      </div>

      {selectedIds.size > 0 && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 md:hidden flex items-center gap-2 bg-primary/10 border border-primary/20 rounded-lg px-4 py-2 shadow-lg backdrop-blur-sm" data-testid="recurring-bulk-action-bar-mobile">
          <span className="text-sm font-medium">{selectedIds.size} selected</span>
          <Button size="sm" variant="outline" onClick={() => setBulkEditOpen(true)} data-testid="button-recurring-mobile-bulk-edit-fab">
            <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
          </Button>
        </div>
      )}

      {selectedIds.size > 0 && (
        <div className="hidden md:flex items-center gap-2 bg-primary/10 border border-primary/20 rounded-lg px-4 py-2 mb-2" data-testid="recurring-bulk-action-bar">
          <span className="text-sm font-medium">{selectedIds.size} selected</span>
          <Button size="sm" variant="outline" onClick={() => setBulkEditOpen(true)} data-testid="button-recurring-bulk-edit">
            <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())} className="text-xs text-muted-foreground ml-auto">Clear selection</Button>
        </div>
      )}

      <Card className="hidden md:block">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table style={{ tableLayout: colResize.isDragging ? "fixed" : "auto" }}>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs" style={{ width: 32 }}>
                    <Checkbox
                      checked={paginatedItems.length > 0 && paginatedItems.every((i) => selectedIds.has(i.id))}
                      onCheckedChange={(checked) => {
                        const next = new Set(selectedIds);
                        if (checked) paginatedItems.forEach((i) => next.add(i.id));
                        else paginatedItems.forEach((i) => next.delete(i.id));
                        setSelectedIds(next);
                      }}
                      data-testid="checkbox-select-all-recurring"
                    />
                  </TableHead>
                  <TableHead className="text-xs" style={{ width: 40 }}></TableHead>
                  {colVis.isVisible("cabinId") && <SortableHeader label="Cabin" sortKey="cabinId" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="cabinId" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("cabinId") }} />}
                  {colVis.isVisible("cabinName") && <SortableHeader label="Name" sortKey="cabinName" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="cabinName" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("cabinName") }} />}
                  {colVis.isVisible("description") && <SortableHeader label="Task" sortKey="description" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="description" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("description") }} />}
                  {colVis.isVisible("assignedTo") && <SortableHeader label="Person" sortKey="assignedTo" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="assignedTo" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("assignedTo") }} />}
                  {colVis.isVisible("priority") && <SortableHeader label="Priority" sortKey="priority" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="priority" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("priority") }} />}
                  {colVis.isVisible("status") && <SortableHeader label="Status" sortKey="status" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="status" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("status") }} />}
                  {colVis.isVisible("startDate") && <SortableHeader label="Starting Date" sortKey="startDate" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="startDate" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("startDate") }} />}
                  {colVis.isVisible("lastDone") && <SortableHeader label="Last Done" sortKey="lastDone" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="lastDone" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("lastDone") }} />}
                  {colVis.isVisible("recurrDays") && <SortableHeader label="Schedule" sortKey="recurrDays" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="recurrDays" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("recurrDays") }} />}
                  {colVis.isVisible("nextDue") && <SortableHeader label="Next Due" sortKey="nextDue" currentSort={sortKey} currentDir={sortDir} onSort={handleSort} colKey="nextDue" onResizeMouseDown={colResize.onMouseDown} onResizeDoubleClick={colResize.onDoubleClick} style={{ width: colResize.getWidth("nextDue") }} />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedItems.length === 0 ? (
                  <TableRow><TableCell colSpan={colVis.visibleCount + 2} className="text-center py-10 text-muted-foreground text-xs">No recurring tasks found</TableCell></TableRow>
                ) : paginatedItems.map((item) => {
                  const daysUntilDue = getDaysUntilDue(item);
                  const isOverdue = daysUntilDue !== null && daysUntilDue < 0;
                  const isDueSoon = daysUntilDue !== null && daysUntilDue >= 0 && daysUntilDue <= 14;
                  return (
                    <TableRow key={item.id} data-testid={`row-recurring-${item.id}`} className={selectedIds.has(item.id) ? "bg-primary/5" : ""}>
                      <TableCell className="py-1.5">
                        <Checkbox
                          checked={selectedIds.has(item.id)}
                          onCheckedChange={(checked) => {
                            const next = new Set(selectedIds);
                            if (checked) next.add(item.id); else next.delete(item.id);
                            setSelectedIds(next);
                          }}
                          data-testid={`checkbox-recurring-${item.id}`}
                        />
                      </TableCell>
                      <TableCell className="py-1.5">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-6 w-6 mobile-touch-target" data-testid={`button-actions-recurring-${item.id}`}>
                              <MoreHorizontal className="w-3.5 h-3.5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start">
                            <DropdownMenuItem onSelect={() => setTimeout(() => { setEditItem(item); setDialogOpen(true); }, 0)} data-testid={`menu-edit-recurring-${item.id}`}>
                              <Pencil className="w-3.5 h-3.5 mr-2" /> Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => setTimeout(() => setDeleteId(item.id), 0)} className="text-destructive" data-testid={`menu-delete-recurring-${item.id}`}>
                              <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                      {colVis.isVisible("cabinId") && <TableCell className="truncate-cell overflow-hidden py-1.5"><TruncatedCell text={item.cabinId} /></TableCell>}
                      {colVis.isVisible("cabinName") && <TableCell className="truncate-cell overflow-hidden font-medium py-1.5"><TruncatedCell text={cabinLookup[item.cabinId] || ""} /></TableCell>}
                      {colVis.isVisible("description") && <TableCell className="truncate-cell overflow-hidden py-1.5">
                        <TruncatedCell text={item.description} />
                      </TableCell>}
                      {colVis.isVisible("assignedTo") && <TableCell className="truncate-cell overflow-hidden py-1.5"><TruncatedCell text={item.assignedTo || ""} /></TableCell>}
                      {colVis.isVisible("priority") && <TableCell className="py-1.5"><Badge variant="secondary" className={`text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate ${PRIORITY_COLORS[item.priority || "High"]}`}>{item.priority}</Badge></TableCell>}
                      {colVis.isVisible("status") && <TableCell className="py-1.5"><Badge variant="secondary" className={`text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate ${STATUS_COLORS[item.status || "Active"]}`}>{item.status}</Badge></TableCell>}
                      {colVis.isVisible("startDate") && <TableCell className="truncate-cell overflow-hidden py-1.5"><TruncatedCell text={displayDate(item.startDate) || "Not set"} /></TableCell>}
                      {colVis.isVisible("lastDone") && <TableCell className="truncate-cell overflow-hidden py-1.5"><TruncatedCell text={displayDate(item.lastDone) || "Never"} /></TableCell>}
                      {colVis.isVisible("recurrDays") && <TableCell className="truncate-cell overflow-hidden py-1.5"><TruncatedCell text={getItemDescription(item)} /></TableCell>}
                      {colVis.isVisible("nextDue") && <TableCell className="py-1.5">
                        {(() => {
                          const nextDue = getItemNextDueDate(item);
                          if (!nextDue) return <span className="text-[11px] text-muted-foreground">--</span>;
                          const dateStr = nextDue.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
                          return (
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px]">{dateStr}</span>
                              <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 no-default-hover-elevate no-default-active-elevate ${isOverdue ? "bg-red-100 text-red-800" : isDueSoon ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800"}`}>
                                {isOverdue ? `${Math.abs(daysUntilDue!)}d overdue` : `${daysUntilDue}d`}
                              </Badge>
                            </div>
                          );
                        })()}
                      </TableCell>}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t px-4 py-3">
              <p className="text-xs text-muted-foreground">
                Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} of {filtered.length}
              </p>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon" className="h-7 w-7" disabled={page <= 1} onClick={() => setPage(page - 1)} data-testid="button-prev-page-recurring">
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 2)
                  .reduce<(number | "ellipsis")[]>((acc, p, idx, arr) => {
                    if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("ellipsis");
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((p, idx) =>
                    p === "ellipsis" ? (
                      <span key={`e-${idx}`} className="px-1 text-xs text-muted-foreground">…</span>
                    ) : (
                      <Button key={p} variant={p === page ? "default" : "outline"} size="icon" className="h-7 w-7 text-xs" onClick={() => setPage(p as number)} data-testid={`button-page-recurring-${p}`}>
                        {p}
                      </Button>
                    )
                  )}
                <Button variant="outline" size="icon" className="h-7 w-7" disabled={page >= totalPages} onClick={() => setPage(page + 1)} data-testid="button-next-page-recurring">
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <RecurringBulkEditDialog
        open={bulkEditOpen}
        onOpenChange={setBulkEditOpen}
        count={selectedIds.size}
        onSave={(updates) => bulkEditMutation.mutate({ ids: Array.from(selectedIds), updates })}
        isPending={bulkEditMutation.isPending}
      />

      <AddRecurringDialog open={dialogOpen} onClose={() => { setDialogOpen(false); setEditItem(null); }} editItem={editItem} isAdmin={isAdmin} />

      <RecurringDetailDialog
        item={detailItem}
        open={detailItem !== null}
        onOpenChange={(o) => !o && setDetailItem(null)}
        cabinLookup={cabinLookup}
        getDaysUntilDue={getDaysUntilDue}
        recurringTasks={recurringTasks}
      />

      <AlertDialog open={deleteId !== null} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Recurring Task?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently remove this recurring maintenance item.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)} data-testid="button-confirm-delete-recurring">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={syncResults !== null} onOpenChange={(open) => !open && setSyncResults(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>Last Completed Check Results</DialogTitle>
          </DialogHeader>
          {syncResults && (
            <div className="space-y-4 overflow-hidden flex flex-col">
              <p className="text-sm">
                Updated <span className="font-bold">{syncResults.updatedCount}</span> of{" "}
                <span className="font-bold">{syncResults.totalRecurring}</span> recurring tasks
              </p>
              {syncResults.updates.length > 0 ? (
                <div className="overflow-auto flex-1 border rounded-md">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Cabin</TableHead>
                        <TableHead className="text-xs">Task</TableHead>
                        <TableHead className="text-xs">Completed Date</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {syncResults.updates.map((u, i) => (
                        <TableRow key={i} data-testid={`row-sync-result-${i}`}>
                          <TableCell className="text-[11px] py-1.5">{u.cabinId} - {u.cabinName}</TableCell>
                          <TableCell className="text-[11px] py-1.5">{u.task}</TableCell>
                          <TableCell className="text-[11px] py-1.5">{displayDate(u.completedDate)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No updates needed — all recurring tasks are already up to date.</p>
              )}
              <div className="flex justify-end">
                <Button variant="outline" onClick={() => setSyncResults(null)} data-testid="button-close-sync-results">Close</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={runResults !== null} onOpenChange={(open) => !open && setRunResults(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>Run Tasks Results</DialogTitle>
          </DialogHeader>
          {runResults && (
            <div className="space-y-4 overflow-hidden flex flex-col">
              <div className="text-sm space-y-1">
                <p>Created <span className="font-bold">{runResults.createdCount}</span> new maintenance log{runResults.createdCount !== 1 ? "s" : ""} from <span className="font-bold">{runResults.totalActive}</span> active recurring tasks</p>
                {runResults.skippedAlreadyOpenCount > 0 && (
                  <p className="text-muted-foreground">Skipped {runResults.skippedAlreadyOpenCount} — already have open maintenance records</p>
                )}
                {runResults.skippedNotDueCount > 0 && (
                  <p className="text-muted-foreground">Skipped {runResults.skippedNotDueCount} — not due within 7 days</p>
                )}
              </div>
              {runResults.created.length > 0 ? (
                <div className="overflow-auto flex-1 border rounded-md">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Cabin</TableHead>
                        <TableHead className="text-xs">Task</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {runResults.created.map((c, i) => (
                        <TableRow key={i} data-testid={`row-run-result-${i}`}>
                          <TableCell className="text-[11px] py-1.5">{c.cabinId} - {c.cabinName}</TableCell>
                          <TableCell className="text-[11px] py-1.5">{c.task}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No new maintenance logs needed — all due tasks already have open records.</p>
              )}
              <div className="flex justify-end">
                <Button variant="outline" onClick={() => setRunResults(null)} data-testid="button-close-run-results">Close</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ExportDialog
        open={exportDialogOpen}
        onOpenChange={setExportDialogOpen}
        hasFilters={hasActiveFilters}
        hasHiddenColumns={hasHiddenColumns}
        onExport={exportCSV}
      />

      <Button
        onClick={() => { setEditItem(null); setDialogOpen(true); }}
        className="fixed bottom-20 right-4 z-[41] w-14 h-14 rounded-full bg-[#9a7352] text-white shadow-lg md:hidden"
        data-testid="button-fab-new-recurring"
      >
        <Plus className="w-6 h-6" />
      </Button>
    </div>
  );
}
