import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { ArrowUpDown, X, Search } from "lucide-react";
import { MultiSelectFilter } from "@/components/multi-select-filter";
import { MobileFilterPanel } from "@/components/mobile-filter-panel";
import { useIsMobile } from "@/hooks/use-mobile";
import type { Cabin } from "@shared/schema";

type CalendarBooking = {
  unitId: string;
  cabinName: string;
  firstNight: string;
  lastNight: string;
  type: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  nights: number | null;
  fees: string | null;
  tax: string | null;
  total: string | null;
  rent: string | null;
  payments: string | null;
  balDue: string | null;
  adults: number | null;
  children: number | null;
  people: number | null;
};

type CellEntry = {
  type: string;
  firstName: string;
  lastName: string;
  firstNight: string;
  lastNight: string;
  email: string;
  phone: string;
  nights: number | null;
  fees: string;
  tax: string;
  total: string;
  rent: string;
  payments: string;
  balDue: string;
  adults: number | null;
  children: number | null;
  people: number | null;
};

function fmtCurrency(val: string): string {
  if (!val) return "";
  const num = parseFloat(val.replace(/[^0-9.-]/g, ""));
  if (isNaN(num)) return val;
  return "$" + num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const TYPE_COLORS: Record<string, { bg: string; text: string; letter: string }> = {
  Reservation: { bg: "bg-green-300", text: "text-green-900", letter: "R" },
  Maintenance: { bg: "bg-purple-300", text: "text-purple-900", letter: "M" },
  Housekeeping: { bg: "bg-blue-300", text: "text-blue-900", letter: "H" },
  Other: { bg: "bg-yellow-300", text: "text-yellow-900", letter: "O" },
};

const DAY_ABBR = ["S", "M", "T", "W", "T", "F", "S"];

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const OCCUPANCY_OPTIONS = Array.from({ length: 20 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }));
const BEDROOM_OPTIONS = Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }));
const BATHROOM_OPTIONS = Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }));

function getMonthStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date: Date, n: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + n, 1);
}

function formatDate(d: Date): string {
  return d.toISOString().split("T")[0];
}

function generateDays(start: Date, end: Date): Date[] {
  const days: Date[] = [];
  const cur = new Date(start);
  while (cur <= end) {
    days.push(new Date(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return days;
}

type MonthGroup = {
  label: string;
  year: number;
  month: number;
  span: number;
};

function groupDaysByMonth(days: Date[]): MonthGroup[] {
  const groups: MonthGroup[] = [];
  let currentMonth = -1;
  let currentYear = -1;
  for (const d of days) {
    const m = d.getMonth();
    const y = d.getFullYear();
    if (m !== currentMonth || y !== currentYear) {
      groups.push({ label: MONTH_NAMES[m], year: y, month: m, span: 1 });
      currentMonth = m;
      currentYear = y;
    } else {
      groups[groups.length - 1].span++;
    }
  }
  return groups;
}

type HoverInfo = {
  x: number;
  y: number;
  cabinName: string;
  date: string;
  entry: CellEntry | null;
  flipBelow: boolean;
} | null;

const ID_COL_W = 50;
const NAME_COL_W = 150;
const CELL_W = 28;
const MOBILE_ID_COL_W = 36;
const MOBILE_NAME_COL_W = 90;
const MOBILE_CELL_W = 20;

export default function BookingCalendarPage() {
  const isMobile = useIsMobile();
  const today = useMemo(() => new Date(), []);

  const monthOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [];
    for (let i = 0; i < 18; i++) {
      const d = new Date(today.getFullYear(), today.getMonth() + i, 1);
      const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = `${MONTH_NAMES[d.getMonth()].substring(0, 3)} '${String(d.getFullYear()).slice(2)}`;
      opts.push({ value: val, label });
    }
    return opts;
  }, [today]);

  const defaultSelectedMonths = useMemo(() => {
    return monthOptions.slice(0, 3).map((o) => o.value);
  }, [monthOptions]);

  const [selectedMonths, setSelectedMonths] = useState<string[]>(defaultSelectedMonths);
  const [filterCabins, setFilterCabins] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<"name" | "unitId">("name");
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo>(null);
  const hoveredColRef = useRef<number | null>(null);
  const styleRef = useRef<HTMLStyleElement | null>(null);
  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (styleRef.current) {
        styleRef.current.remove();
        styleRef.current = null;
      }
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    };
  }, []);

  const [availFrom, setAvailFrom] = useState("");
  const [availTo, setAvailTo] = useState("");
  const [includeBlocked, setIncludeBlocked] = useState(false);

  const [filterOccupancy, setFilterOccupancy] = useState<string[]>([]);
  const [filterBedrooms, setFilterBedrooms] = useState<string[]>([]);
  const [filterBathrooms, setFilterBathrooms] = useState<string[]>([]);

  const { data: authData } = useQuery<{ role: string }>({ queryKey: ["/api/auth/me"] });
  const showFinancials = authData?.role === "Administrator";

  const startDate = useMemo(() => {
    if (selectedMonths.length === 0) return getMonthStart(today);
    const sorted = [...selectedMonths].sort();
    const [y, m] = sorted[0].split("-").map(Number);
    return new Date(y, m - 1, 1);
  }, [selectedMonths, today]);

  const endDate = useMemo(() => {
    if (selectedMonths.length === 0) {
      const end = addMonths(today, 1);
      end.setDate(end.getDate() - 1);
      return end;
    }
    const sorted = [...selectedMonths].sort();
    const [y, m] = sorted[sorted.length - 1].split("-").map(Number);
    const end = new Date(y, m, 0);
    return end;
  }, [selectedMonths, today]);

  const days = useMemo(() => generateDays(startDate, endDate), [startDate, endDate]);
  const monthGroups = useMemo(() => groupDaysByMonth(days), [days]);

  const { data: cabins = [] } = useQuery<Cabin[]>({
    queryKey: ["/api/cabins"],
  });

  const { data: calendarBookings = [], isLoading } = useQuery<CalendarBooking[]>({
    queryKey: ["/api/bookings/calendar", formatDate(startDate), formatDate(endDate)],
    queryFn: async () => {
      const res = await fetch(`/api/bookings/calendar?startDate=${formatDate(startDate)}&endDate=${formatDate(endDate)}`, { credentials: "include" });
      return res.json();
    },
  });

  const cabinOptions = useMemo(() => {
    return cabins
      .map((c) => ({ value: c.unitId, label: `${c.name} - ${c.unitId}` }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [cabins]);

  const sortedCabins = useMemo(() => {
    let filtered = cabins;
    if (filterCabins.length > 0) {
      filtered = cabins.filter((c) => filterCabins.includes(c.unitId));
    }
    return [...filtered].sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      return a.unitId.localeCompare(b.unitId);
    });
  }, [cabins, filterCabins, sortBy]);

  const { bookingMap, departureMap } = useMemo(() => {
    const bMap = new Map<string, CellEntry>();
    const dMap = new Map<string, CellEntry>();
    for (const b of calendarBookings) {
      if (!b.unitId || !b.firstNight || !b.lastNight) continue;
      const start = new Date(b.firstNight + "T00:00:00");
      const end = new Date(b.lastNight + "T00:00:00");
      const cur = new Date(start);
      const entry: CellEntry = {
        type: b.type || "Other",
        firstName: b.firstName || "",
        lastName: b.lastName || "",
        firstNight: b.firstNight,
        lastNight: b.lastNight,
        email: b.email || "",
        phone: b.phone || "",
        nights: b.nights,
        fees: b.fees || "",
        tax: b.tax || "",
        total: b.total || "",
        rent: b.rent || "",
        payments: b.payments || "",
        balDue: b.balDue || "",
        adults: b.adults,
        children: b.children,
        people: b.people,
      };
      while (cur <= end) {
        const key = `${b.unitId}_${formatDate(cur)}`;
        if (!bMap.has(key) || b.type === "Reservation") {
          bMap.set(key, entry);
        }
        cur.setDate(cur.getDate() + 1);
      }
      const checkout = new Date(end);
      checkout.setDate(checkout.getDate() + 1);
      const checkoutKey = `${b.unitId}_${formatDate(checkout)}`;
      if (!dMap.has(checkoutKey) || b.type === "Reservation") {
        dMap.set(checkoutKey, entry);
      }
    }
    return { bookingMap: bMap, departureMap: dMap };
  }, [calendarBookings]);

  const bookingSpans = useMemo(() => {
    const spans = new Map<string, { startIdx: number; endIdx: number; type: string }[]>();
    const dayStrings = days.map((d) => formatDate(d));
    for (const b of calendarBookings) {
      if (!b.unitId || !b.firstNight || !b.lastNight) continue;
      const bStart = b.firstNight;
      const bEnd = b.lastNight;
      let startIdx = dayStrings.findIndex((d) => d >= bStart);
      if (startIdx === -1) continue;
      let endIdx = dayStrings.findIndex((d) => d > bEnd);
      if (endIdx === -1) endIdx = dayStrings.length;
      endIdx--;
      if (endIdx < startIdx) continue;
      startIdx = Math.max(0, startIdx);
      endIdx = Math.min(dayStrings.length - 1, endIdx);
      const cabinSpans = spans.get(b.unitId) || [];
      cabinSpans.push({ startIdx, endIdx, type: b.type || "Other" });
      spans.set(b.unitId, cabinSpans);
    }
    return spans;
  }, [calendarBookings, days]);

  const availFilterActive = availFrom !== "" && availTo !== "" && availFrom <= availTo;

  const { data: availBookings = [] } = useQuery<CalendarBooking[]>({
    queryKey: ["/api/bookings/calendar/avail", availFrom, availTo],
    queryFn: async () => {
      const res = await fetch(`/api/bookings/calendar?startDate=${availFrom}&endDate=${availTo}`, { credentials: "include" });
      return res.json();
    },
    enabled: availFilterActive,
  });

  const availBookingMap = useMemo(() => {
    if (!availFilterActive) return new Map<string, string>();
    const map = new Map<string, string>();
    for (const b of availBookings) {
      if (!b.unitId || !b.firstNight || !b.lastNight) continue;
      const start = new Date(b.firstNight + "T00:00:00");
      const end = new Date(b.lastNight + "T00:00:00");
      const cur = new Date(start);
      const bType = b.type || "Other";
      while (cur <= end) {
        const key = `${b.unitId}_${formatDate(cur)}`;
        if (!map.has(key) || bType === "Reservation") {
          map.set(key, bType);
        }
        cur.setDate(cur.getDate() + 1);
      }
    }
    return map;
  }, [availBookings, availFilterActive]);

  const availFilteredCabins = useMemo(() => {
    if (!availFilterActive) return sortedCabins;

    return sortedCabins.filter((cabin) => {
      const filterStart = new Date(availFrom + "T00:00:00");
      const filterEnd = new Date(availTo + "T00:00:00");
      const cur = new Date(filterStart);

      while (cur <= filterEnd) {
        const key = `${cabin.unitId}_${formatDate(cur)}`;
        const bType = availBookingMap.get(key);
        if (bType) {
          if (includeBlocked) {
            if (bType === "Reservation") return false;
          } else {
            return false;
          }
        }
        cur.setDate(cur.getDate() + 1);
      }
      return true;
    });
  }, [sortedCabins, availFrom, availTo, availFilterActive, includeBlocked, availBookingMap]);

  const selectedMonthCount = selectedMonths.length;

  const idColW = isMobile ? MOBILE_ID_COL_W : ID_COL_W;
  const nameColW = isMobile ? MOBILE_NAME_COL_W : NAME_COL_W;
  const cellW = isMobile ? MOBILE_CELL_W : CELL_W;
  const stickyWidth = idColW + nameColW;

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filterCabins.length > 0) count++;
    if (selectedMonths.length !== defaultSelectedMonths.length || selectedMonths.some((m, i) => m !== defaultSelectedMonths[i])) count++;
    if (filterOccupancy.length > 0) count++;
    if (filterBedrooms.length > 0) count++;
    if (filterBathrooms.length > 0) count++;
    if (availFilterActive) count++;
    if (sortBy !== "name") count++;
    return count;
  }, [filterCabins, selectedMonths, defaultSelectedMonths, filterOccupancy, filterBedrooms, filterBathrooms, availFilterActive, sortBy]);

  const updateColHighlight = useCallback((colIdx: number | null) => {
    if (hoveredColRef.current === colIdx) return;
    hoveredColRef.current = colIdx;
    if (!styleRef.current) {
      styleRef.current = document.createElement("style");
      document.head.appendChild(styleRef.current);
    }
    if (colIdx === null) {
      styleRef.current.textContent = "";
    } else {
      styleRef.current.textContent = `[data-col="${colIdx}"] { background-color: rgba(147, 197, 253, 0.25) !important; }`;
    }
  }, []);

  const handleCellHover = useCallback((e: React.MouseEvent, cabinName: string, date: string, entry: CellEntry | undefined, colIdx: number) => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const nearTop = rect.top < 300;
    const rawX = rect.left + rect.width / 2;
    const rawY = nearTop ? rect.bottom + 4 : rect.top - 4;
    const clampedX = Math.max(160, Math.min(rawX, window.innerWidth - 160));
    updateColHighlight(colIdx);
    setHoverInfo({
      x: clampedX,
      y: rawY,
      cabinName,
      date,
      entry: entry || null,
      flipBelow: nearTop,
    });
  }, [updateColHighlight]);

  const handleCellLeave = useCallback(() => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setHoverInfo(null);
      updateColHighlight(null);
    }, 150);
  }, [updateColHighlight]);

  const handleTooltipEnter = useCallback(() => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
  }, []);

  const handleTooltipLeave = useCallback(() => {
    setHoverInfo(null);
    updateColHighlight(null);
  }, [updateColHighlight]);

  const clearAvailFilter = () => {
    setAvailFrom("");
    setAvailTo("");
    setIncludeBlocked(false);
  };

  if (isLoading && calendarBookings.length === 0) {
    return (
      <div className="p-4 md:p-6 space-y-4">
        <h1 className="text-lg md:text-2xl font-bold tracking-tight" data-testid="text-calendar-title">Reservation Grid</h1>
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-2 md:p-6 space-y-2 md:space-y-3 overflow-hidden">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-base md:text-2xl font-bold tracking-tight truncate" data-testid="text-calendar-title">Reservation Grid</h1>
          <p className="text-[10px] md:text-xs text-muted-foreground mt-0.5">
            {availFilteredCabins.length} cabin{availFilteredCabins.length !== 1 ? "s" : ""} · {selectedMonthCount} month{selectedMonthCount !== 1 ? "s" : ""} selected
          </p>
        </div>
        {isMobile && (
          <MobileFilterPanel
            activeFilterCount={activeFilterCount}
            label="Filters"
            sheetTitle="Filters & Sort"
            sheetDescription="Filter and sort the reservation grid"
          >
            <div className="space-y-4">
              <div>
                <Label className="text-xs font-medium mb-1.5 block">Sort By</Label>
                <Select value={sortBy} onValueChange={(v) => setSortBy(v as "name" | "unitId")}>
                  <SelectTrigger className="w-full" data-testid="select-sort-calendar-mobile">
                    <ArrowUpDown className="w-3 h-3 mr-1" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="name">Unit Name</SelectItem>
                    <SelectItem value="unitId">Unit Code</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs font-medium mb-1.5 block">Cabins</Label>
                <MultiSelectFilter
                  label="All Cabins"
                  options={cabinOptions}
                  selected={filterCabins}
                  onChange={setFilterCabins}
                  testId="select-filter-cabin-mobile"
                  searchable
                />
              </div>
              <div>
                <Label className="text-xs font-medium mb-1.5 block">Months</Label>
                <MultiSelectFilter
                  label="Months"
                  options={monthOptions}
                  selected={selectedMonths}
                  onChange={setSelectedMonths}
                  testId="select-months-mobile"
                />
              </div>
              <div>
                <Label className="text-xs font-medium mb-1.5 block">Availability Search</Label>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={availFrom}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAvailFrom(val);
                        if (val && val.length === 10 && (!availTo || val > availTo)) {
                          setAvailTo(val);
                        }
                      }}
                      className="flex-1 h-9 text-sm border rounded-md px-2 bg-transparent"
                      data-testid="input-avail-from-mobile"
                    />
                    <span className="text-xs text-muted-foreground">to</span>
                    <input
                      type="date"
                      value={availTo}
                      onChange={(e) => setAvailTo(e.target.value)}
                      min={availFrom || undefined}
                      className="flex-1 h-9 text-sm border rounded-md px-2 bg-transparent"
                      data-testid="input-avail-to-mobile"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="include-blocked-mobile"
                      checked={includeBlocked}
                      onCheckedChange={(v) => setIncludeBlocked(v === true)}
                      data-testid="checkbox-include-blocked-mobile"
                    />
                    <label htmlFor="include-blocked-mobile" className="text-xs text-muted-foreground cursor-pointer">
                      Include Blocked
                    </label>
                    {availFilterActive && (
                      <button className="ml-auto text-xs text-destructive" onClick={clearAvailFilter} data-testid="button-clear-avail-mobile">
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label className="text-xs font-medium mb-1.5 block">Occupancy</Label>
                  <MultiSelectFilter
                    label="Any"
                    options={OCCUPANCY_OPTIONS}
                    selected={filterOccupancy}
                    onChange={setFilterOccupancy}
                    testId="select-filter-occupancy-mobile"
                  />
                </div>
                <div>
                  <Label className="text-xs font-medium mb-1.5 block">Bedrooms</Label>
                  <MultiSelectFilter
                    label="Any"
                    options={BEDROOM_OPTIONS}
                    selected={filterBedrooms}
                    onChange={setFilterBedrooms}
                    testId="select-filter-bedrooms-mobile"
                  />
                </div>
                <div>
                  <Label className="text-xs font-medium mb-1.5 block">Bathrooms</Label>
                  <MultiSelectFilter
                    label="Any"
                    options={BATHROOM_OPTIONS}
                    selected={filterBathrooms}
                    onChange={setFilterBathrooms}
                    testId="select-filter-bathrooms-mobile"
                  />
                </div>
              </div>
            </div>
          </MobileFilterPanel>
        )}
      </div>

      {!isMobile && (
        <div className="flex items-center gap-2 flex-wrap">
          <MultiSelectFilter
            label="All Cabins"
            options={cabinOptions}
            selected={filterCabins}
            onChange={setFilterCabins}
            testId="select-filter-cabin"
            searchable
          />
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as "name" | "unitId")}>
            <SelectTrigger className="h-8 text-xs w-[120px]" data-testid="select-sort-calendar">
              <ArrowUpDown className="w-3 h-3 mr-1" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="name">Unit Name</SelectItem>
              <SelectItem value="unitId">Unit Code</SelectItem>
            </SelectContent>
          </Select>
          <MultiSelectFilter
            label="Months"
            options={monthOptions}
            selected={selectedMonths}
            onChange={setSelectedMonths}
            testId="select-months"
          />

          <div className="w-px h-5 bg-border" />

          <div className={`flex items-center gap-1 border rounded-md px-1.5 py-0.5 ${availFilterActive ? "border-primary bg-primary/5" : ""}`}>
            <Search className="w-3 h-3 text-muted-foreground flex-shrink-0" />
            <span className="text-[11px] text-muted-foreground flex-shrink-0">Open</span>
            <input
              type="date"
              value={availFrom}
              onChange={(e) => {
                const val = e.target.value;
                setAvailFrom(val);
                if (val && val.length === 10 && (!availTo || val > availTo)) {
                  setAvailTo(val);
                }
              }}
              className="h-7 text-[11px] w-[110px] border-0 px-0.5 bg-transparent outline-none"
              data-testid="input-avail-from"
            />
            <span className="text-[11px] text-muted-foreground">–</span>
            <input
              type="date"
              value={availTo}
              onChange={(e) => setAvailTo(e.target.value)}
              min={availFrom || undefined}
              className="h-7 text-[11px] w-[110px] border-0 px-0.5 bg-transparent outline-none"
              data-testid="input-avail-to"
            />
            <div className="flex items-center gap-1 border-l pl-1.5">
              <Checkbox
                id="include-blocked"
                checked={includeBlocked}
                onCheckedChange={(v) => setIncludeBlocked(v === true)}
                className="h-3.5 w-3.5"
                data-testid="checkbox-include-blocked"
              />
              <label htmlFor="include-blocked" className="text-[11px] text-muted-foreground cursor-pointer whitespace-nowrap">
                Include Blocked
              </label>
            </div>
            {availFilterActive && (
              <button className="ml-0.5 p-0.5 rounded hover:bg-muted" onClick={clearAvailFilter} data-testid="button-clear-avail">
                <X className="w-3 h-3 text-muted-foreground" />
              </button>
            )}
          </div>

          <MultiSelectFilter
            label="Occupancy"
            options={OCCUPANCY_OPTIONS}
            selected={filterOccupancy}
            onChange={setFilterOccupancy}
            testId="select-filter-occupancy"
          />
          <MultiSelectFilter
            label="Bedrooms"
            options={BEDROOM_OPTIONS}
            selected={filterBedrooms}
            onChange={setFilterBedrooms}
            testId="select-filter-bedrooms"
          />
          <MultiSelectFilter
            label="Bathrooms"
            options={BATHROOM_OPTIONS}
            selected={filterBathrooms}
            onChange={setFilterBathrooms}
            testId="select-filter-bathrooms"
          />
        </div>
      )}

      <div className="flex items-center gap-2 md:gap-3 text-[10px] md:text-xs flex-wrap">
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 md:w-4 md:h-4 rounded bg-green-300 flex items-center justify-center">
            <span className="text-[7px] md:text-[9px] font-bold text-green-900">R</span>
          </div>
          <span className="text-muted-foreground">Res</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 md:w-4 md:h-4 rounded bg-purple-300 flex items-center justify-center">
            <span className="text-[7px] md:text-[9px] font-bold text-purple-900">M</span>
          </div>
          <span className="text-muted-foreground">Maint</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 md:w-4 md:h-4 rounded bg-blue-300 flex items-center justify-center">
            <span className="text-[7px] md:text-[9px] font-bold text-blue-900">H</span>
          </div>
          <span className="text-muted-foreground">House</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 md:w-4 md:h-4 rounded bg-yellow-300 flex items-center justify-center">
            <span className="text-[7px] md:text-[9px] font-bold text-yellow-900">O</span>
          </div>
          <span className="text-muted-foreground">Other</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 md:w-4 md:h-4 rounded border border-gray-200" />
          <span className="text-muted-foreground">Open</span>
        </div>
      </div>

      {hoverInfo && (
        <div
          ref={(el) => {
            if (!el) return;
            const rect = el.getBoundingClientRect();
            if (rect.top < 0) {
              el.style.top = "4px";
              el.style.transform = "translateX(-50%)";
            } else if (rect.bottom > window.innerHeight) {
              el.style.top = (window.innerHeight - rect.height - 4) + "px";
              el.style.transform = "translateX(-50%)";
            }
          }}
          className="fixed z-[10000] bg-popover text-popover-foreground border rounded-md shadow-md px-3 py-2 text-xs min-w-[200px] max-w-[320px]"
          style={{
            left: hoverInfo.x,
            top: hoverInfo.flipBelow ? hoverInfo.y : hoverInfo.y,
            transform: hoverInfo.flipBelow ? "translateX(-50%)" : "translate(-50%, -100%)",
          }}
          data-testid="calendar-tooltip"
          onMouseEnter={handleTooltipEnter}
          onMouseLeave={handleTooltipLeave}
        >
              <p className="font-semibold text-sm mb-1">{hoverInfo.cabinName}</p>
              {hoverInfo.entry ? (
                <div className="space-y-0.5">
                  <p className="font-medium">{hoverInfo.entry.type}</p>
                  <div className="border-t pt-1 mt-1 space-y-0.5">
                    <p><span className="text-muted-foreground">Check-in:</span> {hoverInfo.entry.firstNight}</p>
                    <p><span className="text-muted-foreground">Last Night:</span> {hoverInfo.entry.lastNight}</p>
                    {hoverInfo.entry.nights != null && <p><span className="text-muted-foreground">Nights:</span> {hoverInfo.entry.nights}</p>}
                  </div>
                  {(hoverInfo.entry.firstName || hoverInfo.entry.lastName) && (
                    <div className="border-t pt-1 mt-1 space-y-0.5">
                      <p><span className="text-muted-foreground">Name:</span> {`${hoverInfo.entry.firstName} ${hoverInfo.entry.lastName}`.trim()}</p>
                      {hoverInfo.entry.email && <p><span className="text-muted-foreground">Email:</span> {hoverInfo.entry.email}</p>}
                      {hoverInfo.entry.phone && <p><span className="text-muted-foreground">Phone:</span> {hoverInfo.entry.phone}</p>}
                    </div>
                  )}
                  {(hoverInfo.entry.adults != null || hoverInfo.entry.children != null || hoverInfo.entry.people != null) && (
                    <div className="border-t pt-1 mt-1 space-y-0.5">
                      {hoverInfo.entry.adults != null && <p><span className="text-muted-foreground">Adults:</span> {hoverInfo.entry.adults}</p>}
                      {hoverInfo.entry.children != null && <p><span className="text-muted-foreground">Children:</span> {hoverInfo.entry.children}</p>}
                      {hoverInfo.entry.people != null && <p><span className="text-muted-foreground">Total Guests:</span> {hoverInfo.entry.people}</p>}
                    </div>
                  )}
                  {showFinancials && (hoverInfo.entry.rent || hoverInfo.entry.fees || hoverInfo.entry.total) && (
                    <div className="border-t pt-1 mt-1 space-y-0.5">
                      {hoverInfo.entry.rent && <p><span className="text-muted-foreground">Rent:</span> {fmtCurrency(hoverInfo.entry.rent)}</p>}
                      {hoverInfo.entry.fees && <p><span className="text-muted-foreground">Fees:</span> {fmtCurrency(hoverInfo.entry.fees)}</p>}
                      {hoverInfo.entry.tax && <p><span className="text-muted-foreground">Tax:</span> {fmtCurrency(hoverInfo.entry.tax)}</p>}
                      {hoverInfo.entry.total && <p><span className="text-muted-foreground">Total:</span> {fmtCurrency(hoverInfo.entry.total)}</p>}
                      {hoverInfo.entry.payments && <p><span className="text-muted-foreground">Payments:</span> {fmtCurrency(hoverInfo.entry.payments)}</p>}
                      {hoverInfo.entry.balDue && <p><span className="text-muted-foreground">Bal Due:</span> {fmtCurrency(hoverInfo.entry.balDue)}</p>}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-muted-foreground">{hoverInfo.date} · Open</p>
              )}
            </div>
          )}
      <div className="border rounded-lg overflow-hidden bg-background relative">
        <div className="overflow-auto max-h-[calc(100vh-220px)] md:max-h-[calc(100vh-280px)]" ref={scrollContainerRef}>
          <div style={{ minWidth: stickyWidth + days.length * cellW }}>
            <table className="border-collapse" style={{ tableLayout: "fixed", width: stickyWidth + days.length * cellW }}>
              <thead className="sticky top-0 z-20 bg-background">
                <tr>
                  <th
                    className="sticky left-0 z-30 bg-muted border-b border-r text-left px-1 md:px-1.5 py-0.5 md:py-1 text-[8px] md:text-[10px] font-semibold"
                    style={{ width: idColW, minWidth: idColW }}
                    rowSpan={isMobile ? 2 : 3}
                  >
                    ID
                  </th>
                  <th
                    className="sticky z-30 bg-muted border-b border-r text-left px-1 md:px-2 py-0.5 md:py-1 text-[8px] md:text-[10px] font-semibold"
                    style={{ width: nameColW, minWidth: nameColW, left: idColW }}
                    rowSpan={isMobile ? 2 : 3}
                  >
                    Name
                  </th>
                  {monthGroups.map((mg, i) => (
                    <th
                      key={`month-${i}`}
                      colSpan={mg.span}
                      className="border-b border-r bg-muted text-center text-[8px] md:text-[10px] font-semibold py-0.5 px-0"
                    >
                      {isMobile ? `${mg.label.substring(0, 3)}` : `${mg.label} ${mg.year}`}
                    </th>
                  ))}
                </tr>
                {!isMobile && (
                  <tr>
                    {days.map((d, i) => (
                      <th
                        key={`dow-${i}`}
                        data-col={i}
                        className={`border-b border-r border-gray-200/50 text-[9px] font-medium py-0 px-0 text-center ${
                          d.getDay() === 0 || d.getDay() === 6 ? "bg-muted/80" : "bg-muted/40"
                        }`}
                        style={{ width: cellW, minWidth: cellW }}
                        onMouseEnter={() => updateColHighlight(i)}
                        onMouseLeave={() => updateColHighlight(null)}
                      >
                        {DAY_ABBR[d.getDay()]}
                      </th>
                    ))}
                  </tr>
                )}
                <tr>
                  {days.map((d, i) => (
                    <th
                      key={`day-${i}`}
                      data-col={i}
                      data-date={formatDate(d)}
                      className={`border-b border-r border-gray-200/50 text-[7px] md:text-[9px] font-medium py-0 px-0 text-center ${
                        d.getDay() === 0 || d.getDay() === 6 ? "bg-muted/80" : "bg-muted/40"
                      }`}
                      style={{ width: cellW, minWidth: cellW }}
                      onMouseEnter={() => updateColHighlight(i)}
                      onMouseLeave={() => updateColHighlight(null)}
                    >
                      {d.getDate()}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {availFilteredCabins.length === 0 ? (
                  <tr>
                    <td colSpan={days.length + 2} className="text-center py-10 text-muted-foreground text-xs">
                      {availFilterActive ? "No cabins available for the selected dates" : "No cabins found"}
                    </td>
                  </tr>
                ) : (
                  availFilteredCabins.map((cabin) => (
                    <CabinRow
                      key={cabin.unitId}
                      cabin={cabin}
                      days={days}
                      bookingMap={bookingMap}
                      departureMap={departureMap}
                      bookingSpans={bookingSpans.get(cabin.unitId) || []}
                      onCellHover={handleCellHover}
                      onCellLeave={handleCellLeave}
                      idColW={idColW}
                      nameColW={nameColW}
                      cellW={cellW}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function CabinRow({
  cabin,
  days,
  bookingMap,
  departureMap,
  bookingSpans,
  onCellHover,
  onCellLeave,
  idColW,
  nameColW,
  cellW,
}: {
  cabin: Cabin;
  days: Date[];
  bookingMap: Map<string, CellEntry>;
  departureMap: Map<string, CellEntry>;
  bookingSpans: { startIdx: number; endIdx: number; type: string }[];
  onCellHover: (e: React.MouseEvent, cabinName: string, date: string, entry: CellEntry | undefined, colIdx: number) => void;
  onCellLeave: () => void;
  idColW: number;
  nameColW: number;
  cellW: number;
}) {
  const cellHeight = cellW < 24 ? 18 : 24;
  return (
    <tr className="group" data-testid={`row-calendar-${cabin.unitId}`}>
      <td
        className="sticky left-0 z-10 bg-background group-hover:bg-muted/30 border-b border-r px-1 md:px-1.5 py-0 md:py-0.5 transition-colors"
        style={{ width: idColW, minWidth: idColW }}
      >
        <span className="text-[8px] md:text-[10px] font-bold leading-tight truncate block" data-testid={`calendar-unit-${cabin.unitId}`}>
          {cabin.unitId}
        </span>
      </td>
      <td
        className="sticky z-10 bg-background group-hover:bg-muted/30 border-b border-r px-1 md:px-2 py-0 md:py-0.5 transition-colors"
        style={{ width: nameColW, minWidth: nameColW, left: idColW }}
      >
        <span className="text-[8px] md:text-[10px] text-muted-foreground leading-tight truncate block">
          {cabin.name}
        </span>
      </td>
      {days.map((d, i) => {
        const dateStr = formatDate(d);
        const cellKey = `${cabin.unitId}_${dateStr}`;
        const entry = bookingMap.get(cellKey);
        const departing = departureMap.get(cellKey);

        const stayStyle = entry ? (TYPE_COLORS[entry.type] || TYPE_COLORS.Other) : null;
        const departStyle = departing ? (TYPE_COLORS[departing.type] || TYPE_COLORS.Other) : null;

        const span = bookingSpans.find((s) => i >= s.startIdx && i <= s.endIdx);
        const isSpanStart = span && i === span.startIdx;
        const isSpanEnd = span && i === span.endIdx;
        const isSecondCell = span && i === span.startIdx + 1 && span.endIdx > span.startIdx;

        const hoverEntry = entry || departing;

        return (
          <td
            key={`cell-${i}`}
            data-col={i}
            className="border-b border-r border-gray-200/50 text-center py-0 px-0 relative"
            style={{ width: cellW, minWidth: cellW, height: cellHeight }}
            data-testid={`cell-${cabin.unitId}-${dateStr}`}
            onMouseEnter={(e) => onCellHover(e, cabin.name, dateStr, hoverEntry, i)}
            onMouseLeave={onCellLeave}
          >
            {departing && entry && isSpanStart ? (
              <>
                <div
                  className={`absolute inset-y-0.5 left-0 right-0 ${departStyle!.bg}`}
                  style={{ clipPath: "polygon(0 0, 75% 0, 25% 100%, 0 100%)" }}
                />
                <div
                  className={`absolute inset-y-0.5 left-0 right-0 ${stayStyle!.bg}`}
                  style={{ clipPath: "polygon(75% 0, 100% 0, 100% 100%, 25% 100%)" }}
                />
                <svg className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none">
                  <line x1="75%" y1="0" x2="25%" y2="100%" stroke="white" strokeWidth="2" />
                </svg>
              </>
            ) : departing && !entry ? (
              <div
                className={`absolute inset-y-0.5 left-0 right-0 ${departStyle!.bg}`}
                style={{ clipPath: "polygon(0 0, 75% 0, 25% 100%, 0 100%)" }}
              />
            ) : stayStyle ? (
              <div
                className={`absolute inset-y-0.5 left-0 right-0 ${stayStyle.bg} flex items-center justify-center`}
                style={
                  isSpanStart
                    ? { clipPath: "polygon(75% 0, 100% 0, 100% 100%, 25% 100%)" }
                    : undefined
                }
              >
                {isSecondCell && (
                  <span className={`text-[8px] font-bold ${stayStyle.text} leading-none`}>
                    {stayStyle.letter}
                  </span>
                )}
              </div>
            ) : null}
          </td>
        );
      })}
    </tr>
  );
}
