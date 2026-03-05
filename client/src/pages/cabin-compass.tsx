import { useState, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Search, ArrowUpDown, ArrowUp, ArrowDown, Check, ChevronDown, X, Download, EyeOff, Eye, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import { useColumnResize } from "@/hooks/use-column-resize";
import type { ColumnDef } from "@/hooks/use-column-visibility";
import { ColumnVisibilityDropdown } from "@/components/column-visibility-dropdown";
import { ExportDialog } from "@/components/export-dialog";
import { MobileCard } from "@/components/mobile-card";
import { MobileFilterPanel, useInlineFilter } from "@/components/mobile-filter-panel";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

type CompassRow = {
  date: string;
  cabinId: string;
  cabinName: string;
  address: string;
  type: string;
  snowNotes: string;
  reserved: boolean;
  checkIn: boolean;
  checkOut: boolean;
  turn: boolean;
  guestCheckingIn: string;
  guestCheckingOut: string;
  am: string;
  noon: string;
  pm: string;
  status: string;
};

type SortKey = keyof CompassRow;
type SortDir = "asc" | "desc";

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatDateFull(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function TimeslotBadge({ value, testId }: { value: string; testId: string }) {
  if (!value) return <span className="text-muted-foreground text-[11px]" data-testid={testId}>—</span>;
  if (value === "Occupied") {
    return (
      <Badge
        variant="secondary"
        className="text-[10px] px-1.5 py-0 bg-red-100 text-red-800 no-default-hover-elevate no-default-active-elevate"
        data-testid={testId}
      >
        Occupied
      </Badge>
    );
  }
  if (value === "Open") {
    return (
      <Badge
        variant="secondary"
        className="text-[10px] px-1.5 py-0 bg-green-100 text-green-800 no-default-hover-elevate no-default-active-elevate"
        data-testid={testId}
      >
        Open
      </Badge>
    );
  }
  return (
    <Badge
      variant="secondary"
      className="text-[10px] px-1.5 py-0 bg-yellow-100 text-yellow-800 whitespace-nowrap no-default-hover-elevate no-default-active-elevate"
      data-testid={testId}
    >
      {value}
    </Badge>
  );
}

function ReservedBadge({ value, testId }: { value: boolean; testId: string }) {
  if (!value) return (
    <Badge
      variant="secondary"
      className="text-[10px] px-1.5 py-0 bg-red-100 text-red-800 no-default-hover-elevate no-default-active-elevate"
      data-testid={testId}
    >
      <X className="w-2.5 h-2.5 mr-0.5" />
      No
    </Badge>
  );
  return (
    <Badge
      variant="secondary"
      className="text-[10px] px-1.5 py-0 bg-green-100 text-green-800 no-default-hover-elevate no-default-active-elevate"
      data-testid={testId}
    >
      <Check className="w-2.5 h-2.5 mr-0.5" />
      Yes
    </Badge>
  );
}

function BoolBadge({ value, testId }: { value: boolean; testId: string }) {
  if (!value) return <span data-testid={testId} />;
  return (
    <Badge
      variant="secondary"
      className="text-[10px] px-1.5 py-0 bg-green-100 text-green-800 no-default-hover-elevate no-default-active-elevate"
      data-testid={testId}
    >
      <Check className="w-2.5 h-2.5 mr-0.5" />
      Yes
    </Badge>
  );
}

function CompassDetailSheet({ item, open, onOpenChange }: { item: CompassRow | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  if (!item) return null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-lg" data-testid="compass-detail-sheet">
        <SheetHeader>
          <SheetTitle>{item.cabinName}</SheetTitle>
        </SheetHeader>
        <div className="space-y-4 mt-4">
          <div className="grid grid-cols-2 gap-x-6 gap-y-3">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Date</p>
              <p className="text-sm">{formatDateFull(item.date)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Cabin ID</p>
              <p className="text-sm">{item.cabinId}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Cabin Name</p>
              <p className="text-sm">{item.cabinName}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Address</p>
              <p className="text-sm">{item.address || "\u2014"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Type</p>
              <p className="text-sm">{item.type || "\u2014"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Status</p>
              {item.status ? <StatusBadge value={item.status} /> : <p className="text-sm">{"\u2014"}</p>}
            </div>
          </div>

          <div>
            <p className="text-xs text-muted-foreground font-medium mb-1.5">Timeslots</p>
            <div className="grid grid-cols-3 gap-2">
              <div className="text-center p-2 rounded-md bg-muted/50">
                <p className="text-xs text-muted-foreground mb-1">AM</p>
                <TimeslotBadge value={item.am} testId="detail-am" />
              </div>
              <div className="text-center p-2 rounded-md bg-muted/50">
                <p className="text-xs text-muted-foreground mb-1">Noon</p>
                <TimeslotBadge value={item.noon} testId="detail-noon" />
              </div>
              <div className="text-center p-2 rounded-md bg-muted/50">
                <p className="text-xs text-muted-foreground mb-1">PM</p>
                <TimeslotBadge value={item.pm} testId="detail-pm" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-3">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Reserved</p>
              <ReservedBadge value={item.reserved} testId="detail-reserved" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Turn</p>
              <p className="text-sm">{item.turn ? "Yes" : "No"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Check-In</p>
              <p className="text-sm">{item.checkIn ? "Yes" : "No"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Check-Out</p>
              <p className="text-sm">{item.checkOut ? "Yes" : "No"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Guest Checking In</p>
              <p className="text-sm">{item.guestCheckingIn || "\u2014"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Guest Checking Out</p>
              <p className="text-sm">{item.guestCheckingOut || "\u2014"}</p>
            </div>
          </div>

          <div>
            <p className="text-xs text-muted-foreground font-medium">Snow Notes</p>
            <p className="text-sm whitespace-pre-wrap bg-muted/50 rounded-md p-2 mt-1">{item.snowNotes || "\u2014"}</p>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function StatusBadge({ value }: { value: string }) {
  if (!value) return null;
  if (value === "Turn") {
    return (
      <Badge variant="secondary" className="text-[10px] px-1.5 py-0 bg-amber-100 text-amber-800 no-default-hover-elevate no-default-active-elevate">
        Turn
      </Badge>
    );
  }
  if (value === "Occupied") {
    return (
      <Badge variant="secondary" className="text-[10px] px-1.5 py-0 bg-red-100 text-red-800 no-default-hover-elevate no-default-active-elevate">
        Occupied
      </Badge>
    );
  }
  if (value.startsWith("Open all morning")) {
    return (
      <Badge variant="secondary" className="text-[10px] px-1.5 py-0 bg-blue-100 text-blue-800 whitespace-nowrap no-default-hover-elevate no-default-active-elevate">
        {value}
      </Badge>
    );
  }
  if (value.startsWith("Check-out")) {
    return (
      <Badge variant="secondary" className="text-[10px] px-1.5 py-0 bg-orange-100 text-orange-800 whitespace-nowrap no-default-hover-elevate no-default-active-elevate">
        {value}
      </Badge>
    );
  }
  if (value.startsWith("Open all day")) {
    return (
      <Badge variant="secondary" className="text-[10px] px-1.5 py-0 bg-green-100 text-green-800 whitespace-nowrap no-default-hover-elevate no-default-active-elevate">
        {value}
      </Badge>
    );
  }
  return <span className="text-[11px] text-muted-foreground">{value}</span>;
}

function MultiSelectFilter({
  label,
  options,
  selected,
  onChange,
  testId,
}: {
  label: string;
  options: string[];
  selected: Set<string>;
  onChange: (val: Set<string>) => void;
  testId: string;
}) {
  const isInline = useInlineFilter();
  const [open, setOpen] = useState(false);
  const [filterText, setFilterText] = useState("");

  const filteredOptions = useMemo(() => {
    if (!filterText.trim()) return options;
    const q = filterText.toLowerCase();
    return options.filter((o) => o.toLowerCase().includes(q));
  }, [options, filterText]);

  const toggle = useCallback(
    (val: string) => {
      const next = new Set(selected);
      if (next.has(val)) next.delete(val);
      else next.add(val);
      onChange(next);
    },
    [selected, onChange]
  );

  const content = (
    <>
      <div className="p-2 border-b">
        <Input
          placeholder={`Search ${label.toLowerCase()}...`}
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          className="h-8 text-sm"
          data-testid={`input-filter-search-${testId}`}
        />
      </div>
      <div className="max-h-56 overflow-auto p-1">
        {filteredOptions.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">No matches</p>
        ) : (
          filteredOptions.map((opt) => (
            <label
              key={opt}
              className="flex items-center gap-2 px-2 py-1.5 rounded-md cursor-pointer hover-elevate text-sm"
              data-testid={`option-${testId}-${opt}`}
            >
              <Checkbox
                checked={selected.has(opt)}
                onCheckedChange={() => toggle(opt)}
                data-testid={`checkbox-${testId}-${opt}`}
              />
              <span className="truncate">{opt}</span>
            </label>
          ))
        )}
      </div>
      <div className="border-t p-1.5 flex gap-1">
        <Button variant="ghost" size="sm" className="flex-1 text-xs h-7" onClick={() => onChange(new Set(options))} data-testid={`button-selectall-${testId}`}>Select All</Button>
        <Button variant="ghost" size="sm" className="flex-1 text-xs h-7" onClick={() => onChange(new Set())} data-testid={`button-clear-${testId}`}>Clear All</Button>
      </div>
    </>
  );

  if (isInline) {
    return (
      <div className="border rounded-md" data-testid={`inline-filter-${testId}`}>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="flex items-center justify-between w-full px-3 py-2 text-sm font-medium"
        >
          <span>{selected.size === 0 ? label : `${label} (${selected.size})`}</span>
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {open && content}
      </div>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="gap-1 h-7 px-2 text-xs justify-between"
          data-testid={`button-filter-${testId}`}
        >
          <span className="truncate">
            {selected.size === 0 ? label : `${label} (${selected.size})`}
          </span>
          <ChevronDown className="w-3 h-3 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start">
        {content}
      </PopoverContent>
    </Popover>
  );
}

function SortableHeader({
  label,
  sortKey,
  currentSort,
  currentDir,
  onSort,
  className = "",
  style,
  colKey,
  onResizeMouseDown,
  onResizeDoubleClick,
}: {
  label: string;
  sortKey: SortKey;
  currentSort: SortKey | null;
  currentDir: SortDir;
  onSort: (key: SortKey) => void;
  className?: string;
  style?: React.CSSProperties;
  colKey?: string;
  onResizeMouseDown?: (key: string, e: React.MouseEvent) => void;
  onResizeDoubleClick?: (key: string) => void;
}) {
  const isActive = currentSort === sortKey;
  return (
    <th
      className={`px-1.5 py-1 font-medium cursor-pointer select-none text-left text-xs resizable-th ${className}`}
      style={style}
      onClick={() => onSort(sortKey)}
      data-testid={`th-sort-${sortKey}`}
    >
      <span className="inline-flex items-center gap-0.5">
        {label}
        {isActive ? (
          currentDir === "asc" ? (
            <ArrowUp className="w-3 h-3" />
          ) : (
            <ArrowDown className="w-3 h-3" />
          )
        ) : (
          <ArrowUpDown className="w-3 h-3 opacity-30" />
        )}
      </span>
      {colKey && onResizeMouseDown && <div className="resize-handle" onMouseDown={(e) => { e.stopPropagation(); onResizeMouseDown(colKey, e); }} onDoubleClick={(e2) => { e2.stopPropagation(); onResizeDoubleClick?.(colKey!); }} />}
    </th>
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

const COMPASS_COLUMNS: ColumnDef[] = [
  { key: "date", label: "Date" },
  { key: "cabinId", label: "Cabin ID" },
  { key: "cabinName", label: "Cabin Name" },
  { key: "address", label: "Address" },
  { key: "type", label: "Type" },
  { key: "snowNotes", label: "Snow Notes" },
  { key: "reserved", label: "Reserved" },
  { key: "turn", label: "Turn" },
  { key: "checkOut", label: "Check-Out" },
  { key: "guestCheckingOut", label: "Guest Checking Out" },
  { key: "checkIn", label: "Check-In" },
  { key: "guestCheckingIn", label: "Guest Checking In" },
  { key: "am", label: "AM" },
  { key: "noon", label: "Noon" },
  { key: "pm", label: "PM" },
  { key: "status", label: "Status" },
];

export default function CabinCompassPage() {
  const isMobile = useIsMobile();
  const colVis = useColumnVisibility("cabin-compass", COMPASS_COLUMNS);
  const colResize = useColumnResize("cabin-compass");
  const [search, setSearch] = useState("");
  const [selectedDates, setSelectedDates] = useState<Set<string>>(new Set());
  const [selectedCabins, setSelectedCabins] = useState<Set<string>>(new Set());
  const [filterReserved, setFilterReserved] = useState<Set<string>>(new Set());
  const [filterCheckIn, setFilterCheckIn] = useState<Set<string>>(new Set());
  const [filterCheckOut, setFilterCheckOut] = useState<Set<string>>(new Set());
  const [filterTurn, setFilterTurn] = useState<Set<string>>(new Set());
  const [filterAm, setFilterAm] = useState<Set<string>>(new Set());
  const [filterNoon, setFilterNoon] = useState<Set<string>>(new Set());
  const [filterPm, setFilterPm] = useState<Set<string>>(new Set());
  const [filterStatus, setFilterStatus] = useState<Set<string>>(new Set());
  const [filterHold, setFilterHold] = useState<Set<string>>(new Set());
  const [hideOccupied, setHideOccupied] = useState(true);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey | null>("date");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [compassDays, setCompassDays] = useState(10);
  const [refreshOpen, setRefreshOpen] = useState(false);
  const [tempDays, setTempDays] = useState(10);
  const [detailItem, setDetailItem] = useState<CompassRow | null>(null);

  const { data, isLoading } = useQuery<{ rows: CompassRow[]; dates: string[] }>({
    queryKey: ["/api/cabin-compass", compassDays],
    queryFn: async () => { const res = await fetch(`/api/cabin-compass?days=${compassDays}`, { credentials: "include" }); if (!res.ok) throw new Error("Failed"); return res.json(); },
  });

  const rows = data?.rows ?? [];
  const dates = data?.dates ?? [];

  const dateOptions = useMemo(() => dates.map((d) => formatDateFull(d)), [dates]);
  const cabinOptions = useMemo(() => {
    const names = new Set(rows.map((r) => r.cabinName));
    return Array.from(names).sort();
  }, [rows]);

  const dateDisplayToRaw = useMemo(() => {
    const map = new Map<string, string>();
    dates.forEach((d) => map.set(formatDateFull(d), d));
    return map;
  }, [dates]);

  const boolYesNo = useMemo(() => ["Yes", "No"], []);
  const timeslotOptions = useMemo(() => {
    const vals = new Set<string>();
    rows.forEach((r) => { if (r.am) vals.add(r.am); if (r.noon) vals.add(r.noon); if (r.pm) vals.add(r.pm); });
    return Array.from(vals).sort();
  }, [rows]);
  const holdTypes = useMemo(() => ["Maintenance", "Housekeeping", "Other"], []);
  const statusCategories = useMemo(() => ["Turn", "Open all morning", "Check-out", "Open all day", "Occupied"], []);

  const getStatusCategory = useCallback((status: string): string => {
    if (status === "Turn") return "Turn";
    if (status === "Occupied") return "Occupied";
    if (status.startsWith("Open all morning")) return "Open all morning";
    if (status.startsWith("Check-out")) return "Check-out";
    if (status.startsWith("Open all day")) return "Open all day";
    return status;
  }, []);

  const getRowHoldType = useCallback((r: CompassRow): string | null => {
    const slots = [r.am, r.noon, r.pm];
    for (const s of slots) {
      if (s && s !== "Occupied" && s !== "Open") return s;
    }
    return null;
  }, []);

  const hasActiveFilters = selectedDates.size > 0 || selectedCabins.size > 0 ||
    filterReserved.size > 0 || filterCheckIn.size > 0 || filterCheckOut.size > 0 ||
    filterTurn.size > 0 || filterAm.size > 0 || filterNoon.size > 0 || filterPm.size > 0 ||
    filterStatus.size > 0 || filterHold.size > 0;

  const filtered = useMemo(() => {
    let result = rows;

    if (selectedDates.size > 0) {
      const rawDates = new Set(Array.from(selectedDates).map((d) => dateDisplayToRaw.get(d)).filter(Boolean));
      result = result.filter((r) => rawDates.has(r.date));
    }
    if (selectedCabins.size > 0) {
      result = result.filter((r) => selectedCabins.has(r.cabinName));
    }
    const boolMatch = (val: boolean, filter: Set<string>) => {
      if (filter.size === 0) return true;
      const s = val ? "Yes" : "No";
      return filter.has(s);
    };
    if (filterReserved.size > 0) result = result.filter((r) => boolMatch(r.reserved, filterReserved));
    if (filterCheckIn.size > 0) result = result.filter((r) => boolMatch(r.checkIn, filterCheckIn));
    if (filterCheckOut.size > 0) result = result.filter((r) => boolMatch(r.checkOut, filterCheckOut));
    if (filterTurn.size > 0) result = result.filter((r) => boolMatch(r.turn, filterTurn));
    if (filterAm.size > 0) result = result.filter((r) => filterAm.has(r.am));
    if (filterNoon.size > 0) result = result.filter((r) => filterNoon.has(r.noon));
    if (filterPm.size > 0) result = result.filter((r) => filterPm.has(r.pm));
    if (filterStatus.size > 0) result = result.filter((r) => filterStatus.has(getStatusCategory(r.status)));
    if (filterHold.size > 0) result = result.filter((r) => { const h = getRowHoldType(r); return h !== null && filterHold.has(h); });
    if (hideOccupied) {
      result = result.filter((r) => !(r.am === "Occupied" && r.noon === "Occupied" && r.pm === "Occupied"));
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (r) =>
          r.cabinName.toLowerCase().includes(q) ||
          r.cabinId.toLowerCase().includes(q) ||
          r.address.toLowerCase().includes(q) ||
          r.date.includes(q)
      );
    }
    if (sortKey) {
      result = [...result].sort((a, b) => {
        let aVal: any = a[sortKey];
        let bVal: any = b[sortKey];
        if (typeof aVal === "boolean") {
          aVal = aVal ? 1 : 0;
          bVal = bVal ? 1 : 0;
        }
        if (aVal < bVal) return sortDir === "asc" ? -1 : 1;
        if (aVal > bVal) return sortDir === "asc" ? 1 : -1;
        if (sortKey !== "cabinName") {
          if (a.cabinName < b.cabinName) return -1;
          if (a.cabinName > b.cabinName) return 1;
        }
        return 0;
      });
    }
    return result;
  }, [rows, search, selectedDates, selectedCabins, dateDisplayToRaw, filterReserved, filterCheckIn, filterCheckOut, filterTurn, filterAm, filterNoon, filterPm, filterStatus, filterHold, getStatusCategory, getRowHoldType, hideOccupied, sortKey, sortDir]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const clearAllFilters = () => {
    setSelectedDates(new Set());
    setSelectedCabins(new Set());
    setFilterReserved(new Set());
    setFilterCheckIn(new Set());
    setFilterCheckOut(new Set());
    setFilterTurn(new Set());
    setFilterAm(new Set());
    setFilterNoon(new Set());
    setFilterPm(new Set());
    setFilterStatus(new Set());
    setFilterHold(new Set());
  };

  const hasHiddenColumns = colVis.visibleCount < COMPASS_COLUMNS.length;

  const csvColumnMap = [
    { key: "date", header: "Date", getValue: (r: CompassRow) => r.date },
    { key: "cabinId", header: "Cabin ID", getValue: (r: CompassRow) => r.cabinId },
    { key: "cabinName", header: "Cabin Name", getValue: (r: CompassRow) => r.cabinName },
    { key: "address", header: "Address", getValue: (r: CompassRow) => r.address },
    { key: "type", header: "Type", getValue: (r: CompassRow) => r.type },
    { key: "snowNotes", header: "Snow Notes", getValue: (r: CompassRow) => r.snowNotes },
    { key: "reserved", header: "Reserved", getValue: (r: CompassRow) => r.reserved ? "Yes" : "No" },
    { key: "turn", header: "Turn", getValue: (r: CompassRow) => r.turn ? "Yes" : "No" },
    { key: "checkOut", header: "Check-Out", getValue: (r: CompassRow) => r.checkOut ? "Yes" : "No" },
    { key: "guestCheckingOut", header: "Guest Checking Out", getValue: (r: CompassRow) => r.guestCheckingOut },
    { key: "checkIn", header: "Check-In", getValue: (r: CompassRow) => r.checkIn ? "Yes" : "No" },
    { key: "guestCheckingIn", header: "Guest Checking In", getValue: (r: CompassRow) => r.guestCheckingIn },
    { key: "am", header: "AM", getValue: (r: CompassRow) => r.am },
    { key: "noon", header: "Noon", getValue: (r: CompassRow) => r.noon },
    { key: "pm", header: "PM", getValue: (r: CompassRow) => r.pm },
    { key: "status", header: "Status", getValue: (r: CompassRow) => r.status },
  ];

  const exportCSV = ({ allColumns, allData }: { allColumns: boolean; allData: boolean }) => {
    const cols = allColumns ? csvColumnMap : csvColumnMap.filter((c) => colVis.isVisible(c.key));
    const sourceData = allData ? rows : filtered;
    const headers = cols.map((c) => c.header);
    const csvRows = sourceData.map((r) => cols.map((c) => c.getValue(r)));
    const csv = [headers, ...csvRows].map((r) => r.map((v) => `"${(v || "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cabin-compass-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    fetch("/api/audit-logs/export", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ page: "Cabin Compass" }) }).catch(() => {});
  };

  const sh = (label: string, key: SortKey) => ({
    label,
    sortKey: key,
    currentSort: sortKey,
    currentDir: sortDir,
    onSort: handleSort,
    colKey: key,
    onResizeMouseDown: colResize.onMouseDown,
    onResizeDoubleClick: colResize.onDoubleClick,
    style: { width: colResize.getWidth(key) },
  });

  if (isLoading) {
    return (
      <div className="p-3 md:p-6 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

  const dateRange = dates.length >= 2
    ? `${formatDateFull(dates[0])} — ${formatDateFull(dates[dates.length - 1])}`
    : "";

  return (
    <div className="p-3 md:p-6 space-y-3">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg md:text-2xl font-bold tracking-tight" data-testid="text-compass-title">
            Cabin Compass
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {filtered.length.toLocaleString()} rows across {dates.length} days
            {dateRange && ` (${dateRange})`}
            {hasActiveFilters && " (filtered)"}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button onClick={() => { setTempDays(compassDays); setRefreshOpen(true); }} className="bg-[#9a7352] hover:bg-[#856645] text-white" size="sm" data-testid="button-refresh-compass">
            <RefreshCw className="w-4 h-4 mr-1" /> Change Report Dates
          </Button>
          {!isMobile && <ColumnVisibilityDropdown {...colVis} />}
          <Button variant="outline" size="sm" onClick={() => setExportDialogOpen(true)} data-testid="button-export-csv">
            <Download className="w-4 h-4 mr-1" /> <span className="hidden md:inline">Export CSV</span><span className="md:hidden">Export</span>
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by cabin name, ID, address, or date..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
            data-testid="input-search-compass"
          />
        </div>

        <MobileFilterPanel activeFilterCount={
          (selectedDates.size > 0 ? 1 : 0) + (selectedCabins.size > 0 ? 1 : 0) +
          (filterReserved.size > 0 ? 1 : 0) + (filterCheckIn.size > 0 ? 1 : 0) +
          (filterCheckOut.size > 0 ? 1 : 0) + (filterTurn.size > 0 ? 1 : 0) +
          (filterAm.size > 0 ? 1 : 0) + (filterNoon.size > 0 ? 1 : 0) +
          (filterPm.size > 0 ? 1 : 0) + (filterStatus.size > 0 ? 1 : 0) +
          (filterHold.size > 0 ? 1 : 0) + (hideOccupied ? 1 : 0)
        } label="Filter & Sort" sheetTitle="Filter & Sort">
          {isMobile && (
            <div className="space-y-2 pb-3 mb-3 border-b">
              <p className="text-sm font-medium">Sort By</p>
              <div className="flex items-center gap-1.5">
                <Select value={sortKey || "date"} onValueChange={(k) => setSortKey(k as SortKey)}>
                  <SelectTrigger className="h-9 text-xs flex-1" data-testid="mobile-sort-compass-field">
                    <SelectValue placeholder="Sort by" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="date">Date</SelectItem>
                    <SelectItem value="cabinId">Cabin ID</SelectItem>
                    <SelectItem value="cabinName">Cabin Name</SelectItem>
                    <SelectItem value="status">Status</SelectItem>
                    <SelectItem value="type">Type</SelectItem>
                    <SelectItem value="am">AM</SelectItem>
                    <SelectItem value="noon">Noon</SelectItem>
                    <SelectItem value="pm">PM</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={sortDir} onValueChange={(v) => setSortDir(v as SortDir)}>
                  <SelectTrigger className="h-9 text-xs w-[90px]" data-testid="mobile-sort-compass-dir">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="asc">A → Z</SelectItem>
                    <SelectItem value="desc">Z → A</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <div className="flex items-center gap-2 flex-wrap">
            <MultiSelectFilter
              label="Date"
              options={dateOptions}
              selected={selectedDates}
              onChange={setSelectedDates}
              testId="date"
            />
            <MultiSelectFilter
              label="Cabin"
              options={cabinOptions}
              selected={selectedCabins}
              onChange={setSelectedCabins}
              testId="cabin"
            />
            <MultiSelectFilter label="Reserved" options={boolYesNo} selected={filterReserved} onChange={setFilterReserved} testId="reserved" />
            <MultiSelectFilter label="Check-In" options={boolYesNo} selected={filterCheckIn} onChange={setFilterCheckIn} testId="checkin" />
            <MultiSelectFilter label="Check-Out" options={boolYesNo} selected={filterCheckOut} onChange={setFilterCheckOut} testId="checkout" />
            <MultiSelectFilter label="Turn" options={boolYesNo} selected={filterTurn} onChange={setFilterTurn} testId="turn" />
            <MultiSelectFilter label="AM" options={timeslotOptions} selected={filterAm} onChange={setFilterAm} testId="am" />
            <MultiSelectFilter label="Noon" options={timeslotOptions} selected={filterNoon} onChange={setFilterNoon} testId="noon" />
            <MultiSelectFilter label="PM" options={timeslotOptions} selected={filterPm} onChange={setFilterPm} testId="pm" />
            <MultiSelectFilter label="Status" options={statusCategories} selected={filterStatus} onChange={setFilterStatus} testId="status" />
            <MultiSelectFilter label="Hold" options={holdTypes} selected={filterHold} onChange={setFilterHold} testId="hold" />

            <div className="h-6 w-px bg-border mx-0.5" />
            <Button
              variant={hideOccupied ? "default" : "outline"}
              size="sm"
              className="gap-1 h-7 px-2 text-xs"
              onClick={() => setHideOccupied(!hideOccupied)}
              data-testid="button-hide-occupied"
            >
              {hideOccupied ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              {hideOccupied ? "Unhide" : "Hide"} Occupied
            </Button>

            {hasActiveFilters && (
              <>
                <div className="h-6 w-px bg-border mx-1" />
                <div className="flex items-center gap-1.5 flex-wrap">
                  {Array.from(selectedDates).map((v) => (
                    <Badge key={`d-${v}`} variant="secondary" className="gap-1 text-xs" data-testid={`chip-date-${v}`}>
                      {v}
                      <X
                        className="w-3 h-3 cursor-pointer"
                        onClick={() => {
                          const next = new Set(selectedDates);
                          next.delete(v);
                          setSelectedDates(next);
                        }}
                        data-testid={`button-remove-date-${v}`}
                      />
                    </Badge>
                  ))}
                  {Array.from(selectedCabins).map((v) => (
                    <Badge key={`c-${v}`} variant="secondary" className="gap-1 text-xs" data-testid={`chip-cabin-${v}`}>
                      {v}
                      <X
                        className="w-3 h-3 cursor-pointer"
                        onClick={() => {
                          const next = new Set(selectedCabins);
                          next.delete(v);
                          setSelectedCabins(next);
                        }}
                        data-testid={`button-remove-cabin-${v}`}
                      />
                    </Badge>
                  ))}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs text-muted-foreground"
                    onClick={clearAllFilters}
                    data-testid="button-clear-all-filters"
                  >
                    Clear all
                  </Button>
                </div>
              </>
            )}
          </div>
        </MobileFilterPanel>

      </div>

      <div className="md:hidden space-y-2" data-testid="mobile-card-list-compass">
        {filtered.length === 0 ? (
          <p className="text-center text-muted-foreground text-sm py-12">
            No rows match your search or filters
          </p>
        ) : (
          filtered.map((r) => (
            <MobileCard
              key={`${r.date}-${r.cabinId}`}
              testId={`card-compass-${r.date}-${r.cabinId}`}
              title={r.cabinName}
              onClick={() => setDetailItem(r)}
              subtitle={
                <span>
                  {formatDateFull(r.date)}
                  {r.address ? ` \u00B7 ${r.address}` : ""}
                </span>
              }
              badges={
                <>
                  <TimeslotBadge value={r.am} testId={`card-badge-am-${r.date}-${r.cabinId}`} />
                  <TimeslotBadge value={r.noon} testId={`card-badge-noon-${r.date}-${r.cabinId}`} />
                  <TimeslotBadge value={r.pm} testId={`card-badge-pm-${r.date}-${r.cabinId}`} />
                </>
              }
              details={
                <>
                  {r.status && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-muted-foreground">Status:</span>
                      <StatusBadge value={r.status} />
                    </div>
                  )}
                  {r.type && (
                    <p><span className="text-muted-foreground">Type:</span> {r.type}</p>
                  )}
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="flex items-center gap-1">
                      <span className="text-muted-foreground">Reserved:</span>
                      <ReservedBadge value={r.reserved} testId={`card-badge-reserved-${r.date}-${r.cabinId}`} />
                    </span>
                    {r.turn && (
                      <span className="flex items-center gap-1">
                        <span className="text-muted-foreground">Turn:</span>
                        <BoolBadge value={r.turn} testId={`card-badge-turn-${r.date}-${r.cabinId}`} />
                      </span>
                    )}
                    {r.checkIn && (
                      <span className="flex items-center gap-1">
                        <span className="text-muted-foreground">Check-In:</span>
                        <BoolBadge value={r.checkIn} testId={`card-badge-checkin-${r.date}-${r.cabinId}`} />
                      </span>
                    )}
                    {r.checkOut && (
                      <span className="flex items-center gap-1">
                        <span className="text-muted-foreground">Check-Out:</span>
                        <BoolBadge value={r.checkOut} testId={`card-badge-checkout-${r.date}-${r.cabinId}`} />
                      </span>
                    )}
                  </div>
                  {r.guestCheckingIn && (
                    <p><span className="text-muted-foreground">Guest In:</span> {r.guestCheckingIn}</p>
                  )}
                  {r.guestCheckingOut && (
                    <p><span className="text-muted-foreground">Guest Out:</span> {r.guestCheckingOut}</p>
                  )}
                  {r.snowNotes && (
                    <p><span className="text-muted-foreground">Snow:</span> {r.snowNotes}</p>
                  )}
                </>
              }
            />
          ))
        )}
      </div>

      <Card className="hidden md:block">
        <CardContent className="p-0">
          <div className="overflow-auto max-h-[calc(100vh-300px)]">
            <table className="w-full text-[11px]" style={{ tableLayout: colResize.isDragging ? "fixed" : "auto" }} data-testid="table-cabin-compass">
              <thead className="bg-muted sticky top-0 z-10">
                <tr>
                  {colVis.isVisible("date") && <SortableHeader {...sh("Date", "date")} />}
                  {colVis.isVisible("cabinId") && <SortableHeader {...sh("Cabin ID", "cabinId")} />}
                  {colVis.isVisible("cabinName") && <SortableHeader {...sh("Cabin Name", "cabinName")} />}
                  {colVis.isVisible("address") && <SortableHeader {...sh("Address", "address")} />}
                  {colVis.isVisible("type") && <SortableHeader {...sh("Type", "type")} />}
                  {colVis.isVisible("snowNotes") && <SortableHeader {...sh("Snow Notes", "snowNotes")} />}
                  {colVis.isVisible("reserved") && <SortableHeader {...sh("Reserved", "reserved")} />}
                  {colVis.isVisible("turn") && <SortableHeader {...sh("Turn", "turn")} />}
                  {colVis.isVisible("checkOut") && <SortableHeader {...sh("Check-Out", "checkOut")} />}
                  {colVis.isVisible("guestCheckingOut") && <SortableHeader {...sh("Guest Checking Out", "guestCheckingOut")} />}
                  {colVis.isVisible("checkIn") && <SortableHeader {...sh("Check-In", "checkIn")} />}
                  {colVis.isVisible("guestCheckingIn") && <SortableHeader {...sh("Guest Checking In", "guestCheckingIn")} />}
                  {colVis.isVisible("am") && <SortableHeader {...sh("AM", "am")} />}
                  {colVis.isVisible("noon") && <SortableHeader {...sh("Noon", "noon")} />}
                  {colVis.isVisible("pm") && <SortableHeader {...sh("PM", "pm")} />}
                  {colVis.isVisible("status") && <SortableHeader {...sh("Status", "status")} />}
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={colVis.visibleCount} className="py-12 text-center text-muted-foreground text-sm">
                      No rows match your search or filters
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => (
                    <tr
                      key={`${r.date}-${r.cabinId}`}
                      className="border-t hover-elevate"
                      data-testid={`row-compass-${r.date}-${r.cabinId}`}
                    >
                      {colVis.isVisible("date") && <td className="px-1.5 py-1 overflow-hidden font-medium truncate-cell"><TruncatedCell text={formatDate(r.date)} /></td>}
                      {colVis.isVisible("cabinId") && <td className="px-1.5 py-1 overflow-hidden text-muted-foreground truncate-cell"><TruncatedCell text={r.cabinId} /></td>}
                      {colVis.isVisible("cabinName") && <td className="px-1.5 py-1 overflow-hidden font-medium truncate-cell"><TruncatedCell text={r.cabinName} /></td>}
                      {colVis.isVisible("address") && <td className="px-1.5 py-1 overflow-hidden text-muted-foreground truncate-cell"><TruncatedCell text={r.address} /></td>}
                      {colVis.isVisible("type") && <td className="px-1.5 py-1 overflow-hidden truncate-cell"><TruncatedCell text={r.type || "—"} /></td>}
                      {colVis.isVisible("snowNotes") && <td className="px-1.5 py-1 overflow-hidden text-muted-foreground truncate-cell"><TruncatedCell text={r.snowNotes} /></td>}
                      {colVis.isVisible("reserved") && (
                        <td className="px-1.5 py-1 overflow-hidden text-center">
                          <ReservedBadge value={r.reserved} testId={`badge-reserved-${r.date}-${r.cabinId}`} />
                        </td>
                      )}
                      {colVis.isVisible("turn") && (
                        <td className="px-1.5 py-1 overflow-hidden text-center">
                          <BoolBadge value={r.turn} testId={`badge-turn-${r.date}-${r.cabinId}`} />
                        </td>
                      )}
                      {colVis.isVisible("checkOut") && (
                        <td className="px-1.5 py-1 overflow-hidden text-center">
                          <BoolBadge value={r.checkOut} testId={`badge-checkout-${r.date}-${r.cabinId}`} />
                        </td>
                      )}
                      {colVis.isVisible("guestCheckingOut") && (
                        <td className="px-1.5 py-1 overflow-hidden truncate-cell" data-testid={`text-guest-out-${r.date}-${r.cabinId}`}>
                          <TruncatedCell text={r.guestCheckingOut || ""} />
                        </td>
                      )}
                      {colVis.isVisible("checkIn") && (
                        <td className="px-1.5 py-1 overflow-hidden text-center">
                          <BoolBadge value={r.checkIn} testId={`badge-checkin-${r.date}-${r.cabinId}`} />
                        </td>
                      )}
                      {colVis.isVisible("guestCheckingIn") && (
                        <td className="px-1.5 py-1 overflow-hidden truncate-cell" data-testid={`text-guest-in-${r.date}-${r.cabinId}`}>
                          <TruncatedCell text={r.guestCheckingIn || ""} />
                        </td>
                      )}
                      {colVis.isVisible("am") && (
                        <td className="px-1.5 py-1 overflow-hidden text-center">
                          <TimeslotBadge value={r.am} testId={`badge-am-${r.date}-${r.cabinId}`} />
                        </td>
                      )}
                      {colVis.isVisible("noon") && (
                        <td className="px-1.5 py-1 overflow-hidden text-center">
                          <TimeslotBadge value={r.noon} testId={`badge-noon-${r.date}-${r.cabinId}`} />
                        </td>
                      )}
                      {colVis.isVisible("pm") && (
                        <td className="px-1.5 py-1 overflow-hidden text-center">
                          <TimeslotBadge value={r.pm} testId={`badge-pm-${r.date}-${r.cabinId}`} />
                        </td>
                      )}
                      {colVis.isVisible("status") && (
                        <td className="px-1.5 py-1 overflow-hidden" data-testid={`status-${r.date}-${r.cabinId}`}>
                          <StatusBadge value={r.status} />
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <ExportDialog
        open={exportDialogOpen}
        onOpenChange={setExportDialogOpen}
        hasFilters={hasActiveFilters}
        hasHiddenColumns={hasHiddenColumns}
        onExport={exportCSV}
      />

      <CompassDetailSheet item={detailItem} open={detailItem !== null} onOpenChange={(o) => !o && setDetailItem(null)} />

      <Dialog open={refreshOpen} onOpenChange={setRefreshOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Change Report Dates</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>How many days do you want to include (includes today):</Label>
              <Input type="number" value={tempDays} onChange={(e) => setTempDays(Math.max(1, parseInt(e.target.value) || 1))} min={1} max={365} className="mt-2" data-testid="input-compass-days" />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRefreshOpen(false)}>Cancel</Button>
              <Button onClick={() => { setCompassDays(tempDays); setRefreshOpen(false); }} className="bg-[#9a7352] hover:bg-[#856645] text-white" data-testid="button-apply-compass-days">Apply</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
