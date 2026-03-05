import { useState, useRef, useMemo, useCallback, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { displayDate } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { Upload, Search, FileSpreadsheet, ChevronDown, X, ArrowUpDown, ArrowUp, ArrowDown, ChevronLeft, ChevronRight, Trash2, Clock, Download } from "lucide-react";
import { DynamicDateFilter, EMPTY_DATE_FILTER, type DateFilterValue } from "@/components/dynamic-date-filter";
import { queryClient } from "@/lib/queryClient";
import type { Booking } from "@shared/schema";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import type { ColumnDef } from "@/hooks/use-column-visibility";
import { ExportDialog } from "@/components/export-dialog";
import { ColumnVisibilityDropdown } from "@/components/column-visibility-dropdown";
import { MobileFilterPanel } from "@/components/mobile-filter-panel";

function formatEasternTime(isoString: string): string {
  const date = new Date(isoString);
  return date.toLocaleString("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }) + " ET";
}

type SortKey = keyof Booking | "guest";
type SortDir = "asc" | "desc";

const PAGE_SIZE = 100;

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

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="gap-1 min-w-[120px] justify-between"
          data-testid={`button-filter-${testId}`}
        >
          <span className="truncate text-sm">
            {selected.size === 0 ? label : `${label} (${selected.size})`}
          </span>
          <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start">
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
                />
                <span className="truncate">{opt}</span>
              </label>
            ))
          )}
        </div>
        {selected.size > 0 && (
          <div className="border-t p-2">
            <Button
              variant="ghost"
              size="sm"
              className="w-full text-xs"
              onClick={() => onChange(new Set())}
              data-testid={`button-clear-${testId}`}
            >
              Clear all
            </Button>
          </div>
        )}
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
  align = "left",
  testId,
}: {
  label: string;
  sortKey: SortKey;
  currentSort: SortKey | null;
  currentDir: SortDir;
  onSort: (key: SortKey) => void;
  align?: "left" | "right";
  testId: string;
}) {
  const isActive = currentSort === sortKey;
  return (
    <th
      className={`px-2 py-1.5 font-medium whitespace-nowrap cursor-pointer select-none ${align === "right" ? "text-right" : "text-left"}`}
      onClick={() => onSort(sortKey)}
      data-testid={testId}
    >
      <span className="inline-flex items-center gap-1">
        {label}
        {isActive ? (
          currentDir === "asc" ? (
            <ArrowUp className="w-3.5 h-3.5" />
          ) : (
            <ArrowDown className="w-3.5 h-3.5" />
          )
        ) : (
          <ArrowUpDown className="w-3.5 h-3.5 opacity-30" />
        )}
      </span>
    </th>
  );
}

const BOOKINGS_COLUMNS: ColumnDef[] = [
  { key: "resId", label: "Res ID" },
  { key: "bookingId", label: "Booking ID" },
  { key: "creationDate", label: "Created" },
  { key: "guest", label: "Guest" },
  { key: "email", label: "Email" },
  { key: "phone", label: "Phone" },
  { key: "type", label: "Type" },
  { key: "cabinName", label: "Cabin" },
  { key: "unitId", label: "Unit" },
  { key: "firstNight", label: "Check In" },
  { key: "lastNight", label: "Last Night" },
  { key: "nights", label: "Nights" },
  { key: "adults", label: "Adults" },
  { key: "children", label: "Children" },
  { key: "people", label: "Guests" },
  { key: "fees", label: "Fees" },
  { key: "tax", label: "Tax" },
  { key: "total", label: "Total" },
  { key: "rent", label: "Rent" },
  { key: "payments", label: "Payments" },
  { key: "balDue", label: "Bal Due" },
  { key: "source", label: "Source" },
];

const FINANCIAL_COLUMNS = new Set(["fees", "tax", "total", "rent", "payments", "balDue"]);

export default function BookingsPage() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCabins, setSelectedCabins] = useState<Set<string>>(new Set());
  const [selectedSources, setSelectedSources] = useState<Set<string>>(new Set());
  const [selectedTypes, setSelectedTypes] = useState<Set<string>>(new Set());
  const [filterCheckIn, setFilterCheckIn] = useState<DateFilterValue>(EMPTY_DATE_FILTER);
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [page, setPage] = useState(1);
  const [importing, setImporting] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const { data: authData } = useQuery<{ role: string }>({ queryKey: ["/api/auth/me"] });
  const hideFinancials = authData?.role === "Super User";

  const visibleColumns = useMemo(() =>
    hideFinancials ? BOOKINGS_COLUMNS.filter((c) => !FINANCIAL_COLUMNS.has(c.key)) : BOOKINGS_COLUMNS,
    [hideFinancials]
  );
  const colVis = useColumnVisibility("bookings", visibleColumns);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, selectedCabins, selectedSources, selectedTypes, filterCheckIn, sortKey, sortDir]);

  const apiSortKey = sortKey === "guest" ? "firstName" : sortKey;

  const queryParams = useMemo(() => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", String(PAGE_SIZE));
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (selectedCabins.size > 0) params.set("cabins", Array.from(selectedCabins).join(","));
    if (selectedSources.size > 0) params.set("sources", Array.from(selectedSources).join(","));
    if (selectedTypes.size > 0) params.set("types", Array.from(selectedTypes).join(","));
    if (filterCheckIn.from) params.set("checkInFrom", filterCheckIn.from);
    if (filterCheckIn.to) params.set("checkInTo", filterCheckIn.to);
    if (apiSortKey) {
      params.set("sortKey", apiSortKey);
      params.set("sortDir", sortDir);
    }
    return params.toString();
  }, [page, debouncedSearch, selectedCabins, selectedSources, selectedTypes, filterCheckIn, apiSortKey, sortDir]);

  const { data, isLoading, isFetching } = useQuery<{ data: Booking[]; total: number }>({
    queryKey: ["/api/bookings", queryParams],
    queryFn: async () => {
      const res = await fetch(`/api/bookings?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch bookings");
      return res.json();
    },
    placeholderData: (prev) => prev,
  });

  const bookings = data?.data ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const { data: filterOptions } = useQuery<{ cabins: string[]; sources: string[]; types: string[] }>({
    queryKey: ["/api/bookings/filter-options"],
  });

  const { data: lastImportData } = useQuery<{ lastImport: string | null }>({
    queryKey: ["/api/bookings/last-import"],
  });

  const cabinOptions = filterOptions?.cabins ?? [];
  const sourceOptions = filterOptions?.sources ?? [];
  const typeOptions = filterOptions?.types ?? [];

  const hasActiveFilters = selectedCabins.size > 0 || selectedSources.size > 0 || selectedTypes.size > 0 || filterCheckIn.from !== "" || filterCheckIn.to !== "";
  const hasHiddenColumns = colVis.visibleCount < visibleColumns.length;

  const csvColumnMap = useMemo(() => {
    const allCols = [
      { key: "resId", header: "Res ID", getValue: (b: Booking) => b.resId || "" },
      { key: "bookingId", header: "Booking ID", getValue: (b: Booking) => b.bookingId || "" },
      { key: "creationDate", header: "Created", getValue: (b: Booking) => displayDate(b.creationDate) || "" },
      { key: "guest", header: "Guest", getValue: (b: Booking) => [b.firstName, b.lastName].filter(Boolean).join(" ") },
      { key: "email", header: "Email", getValue: (b: Booking) => b.email || "" },
      { key: "phone", header: "Phone", getValue: (b: Booking) => b.phone || "" },
      { key: "type", header: "Type", getValue: (b: Booking) => b.type || "" },
      { key: "cabinName", header: "Cabin", getValue: (b: Booking) => b.cabinName || "" },
      { key: "unitId", header: "Unit", getValue: (b: Booking) => b.unitId || "" },
      { key: "firstNight", header: "Check In", getValue: (b: Booking) => displayDate(b.firstNight) || "" },
      { key: "lastNight", header: "Last Night", getValue: (b: Booking) => displayDate(b.lastNight) || "" },
      { key: "nights", header: "Nights", getValue: (b: Booking) => String(b.nights ?? "") },
      { key: "adults", header: "Adults", getValue: (b: Booking) => String(b.adults ?? "") },
      { key: "children", header: "Children", getValue: (b: Booking) => String(b.children ?? "") },
      { key: "people", header: "Guests", getValue: (b: Booking) => String(b.people ?? "") },
      { key: "fees", header: "Fees", getValue: (b: Booking) => b.fees || "" },
      { key: "tax", header: "Tax", getValue: (b: Booking) => b.tax || "" },
      { key: "total", header: "Total", getValue: (b: Booking) => b.total || "" },
      { key: "rent", header: "Rent", getValue: (b: Booking) => b.rent || "" },
      { key: "payments", header: "Payments", getValue: (b: Booking) => b.payments || "" },
      { key: "balDue", header: "Bal Due", getValue: (b: Booking) => b.balDue || "" },
      { key: "source", header: "Source", getValue: (b: Booking) => b.source || "" },
    ];
    return hideFinancials ? allCols.filter((c) => !FINANCIAL_COLUMNS.has(c.key)) : allCols;
  }, [hideFinancials]);

  const exportCSV = async ({ allColumns, allData }: { allColumns: boolean; allData: boolean }) => {
    const cols = allColumns ? csvColumnMap : csvColumnMap.filter((c) => colVis.isVisible(c.key));
    let sourceData: Booking[] = bookings;
    if (allData) {
      try {
        const res = await fetch(`/api/bookings?page=1&limit=200&${hasActiveFilters ? "" : ""}`, { credentials: "include" });
        if (res.ok) {
          const allResult = await res.json();
          sourceData = allResult.data;
          let fetchedTotal = allResult.total;
          while (sourceData.length < fetchedTotal) {
            const nextPage = Math.floor(sourceData.length / 200) + 1;
            const nextRes = await fetch(`/api/bookings?page=${nextPage + 1}&limit=200`, { credentials: "include" });
            if (!nextRes.ok) break;
            const nextResult = await nextRes.json();
            if (nextResult.data.length === 0) break;
            sourceData = [...sourceData, ...nextResult.data];
          }
        }
      } catch {
        toast({ title: "Failed to fetch all data for export", variant: "destructive" });
        return;
      }
    }
    const headers = cols.map((c) => c.header);
    const rows = sourceData.map((b) => cols.map((c) => c.getValue(b)));
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${(v || "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `bookings-${new Date().toISOString().split("T")[0]}.csv`; a.click();
    URL.revokeObjectURL(url);
    fetch("/api/audit-logs/export", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ page: "Bookings" }) }).catch(() => {});
  };

  const handleSort = useCallback(
    (key: SortKey) => {
      if (sortKey === key) {
        setSortDir((d) => (d === "asc" ? "desc" : "asc"));
      } else {
        setSortKey(key);
        setSortDir("asc");
      }
    },
    [sortKey]
  );

  const clearAllFilters = () => {
    setSelectedCabins(new Set());
    setSelectedSources(new Set());
    setSelectedTypes(new Set());
    setFilterCheckIn(EMPTY_DATE_FILTER);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/bookings/import", {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok) {
        toast({ title: "Import complete", description: `${data.imported} bookings imported successfully.` });
        queryClient.invalidateQueries({ queryKey: ["/api/bookings"] });
        queryClient.invalidateQueries({ queryKey: ["/api/bookings/last-import"] });
      } else {
        toast({ title: "Import failed", description: data.message, variant: "destructive" });
      }
    } catch {
      toast({ title: "Error", description: "Failed to import file", variant: "destructive" });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleClear = async () => {
    if (!window.confirm("Are you sure you want to clear all booking data? This cannot be undone.")) return;
    setClearing(true);
    try {
      const res = await fetch("/api/bookings/clear", { method: "POST", credentials: "include" });
      if (res.ok) {
        toast({ title: "Data cleared", description: "All booking data has been removed." });
        queryClient.invalidateQueries({ queryKey: ["/api/bookings"] });
      } else {
        toast({ title: "Error", description: "Failed to clear data", variant: "destructive" });
      }
    } catch {
      toast({ title: "Error", description: "Failed to clear data", variant: "destructive" });
    } finally {
      setClearing(false);
    }
  };

  const sh = (label: string, key: SortKey, align?: "left" | "right") => ({
    label,
    sortKey: key,
    currentSort: sortKey,
    currentDir: sortDir,
    onSort: handleSort,
    align: align || ("left" as const),
    testId: `th-sort-${key}`,
  });

  const startRow = (page - 1) * PAGE_SIZE + 1;
  const endRow = Math.min(page * PAGE_SIZE, total);

  return (
    <div className="p-3 md:p-6 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg md:text-2xl font-bold tracking-tight" data-testid="text-bookings-title">
            Bookings
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {total > 0
              ? `Showing ${startRow.toLocaleString()}\u2013${endRow.toLocaleString()} of ${total.toLocaleString()} reservations`
              : "No reservations"}
            {hasActiveFilters && " (filtered)"}
            {isFetching && !isLoading && " \u2022 Loading..."}
          </p>
          {lastImportData?.lastImport && (
            <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1" data-testid="text-last-import">
              <Clock className="w-3 h-3" />
              Last imported: {formatEasternTime(lastImportData.lastImport)}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={handleImport}
            data-testid="input-file-import"
          />
          <div className="hidden md:flex items-center gap-2">
            <ColumnVisibilityDropdown {...colVis} />
            <Button
              onClick={handleClear}
              disabled={clearing || total === 0}
              className="bg-[#9a7352] text-white"
              data-testid="button-clear-bookings"
            >
              <Trash2 className="w-4 h-4 mr-2" />
              {clearing ? "Clearing..." : "Clear Data"}
            </Button>
            <Button
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="bg-[#9a7352] text-white"
              data-testid="button-reimport"
            >
              <Upload className="w-4 h-4 mr-2" />
              {importing ? "Importing..." : "Re-Import Data"}
            </Button>
          </div>
          <Button variant="outline" size="sm" onClick={() => setExportDialogOpen(true)} data-testid="button-export-csv">
            <Download className="w-4 h-4 mr-1" /> <span className="hidden md:inline">Export CSV</span><span className="md:hidden">Export</span>
          </Button>
        </div>
      </div>

      <MobileFilterPanel activeFilterCount={
        (selectedCabins.size > 0 ? 1 : 0) + (selectedSources.size > 0 ? 1 : 0) +
        (selectedTypes.size > 0 ? 1 : 0) + (filterCheckIn.from !== "" || filterCheckIn.to !== "" ? 1 : 0)
      }>
        <div className="flex flex-col gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search by name, cabin, email, booking ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
              data-testid="input-bookings-search"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <MultiSelectFilter
              label="Cabin"
              options={cabinOptions}
              selected={selectedCabins}
              onChange={setSelectedCabins}
              testId="cabin"
            />
            <MultiSelectFilter
              label="Source"
              options={sourceOptions}
              selected={selectedSources}
              onChange={setSelectedSources}
              testId="source"
            />
            <MultiSelectFilter
              label="Booking Type"
              options={typeOptions}
              selected={selectedTypes}
              onChange={setSelectedTypes}
              testId="type"
            />
            <DynamicDateFilter
              label="Check-In"
              value={filterCheckIn}
              onChange={setFilterCheckIn}
              testId="filter-checkin"
            />

            {hasActiveFilters && (
              <>
                <div className="h-6 w-px bg-border mx-1" />
                <div className="flex items-center gap-1.5 flex-wrap">
                  {Array.from(selectedCabins).map((v) => (
                    <Badge key={`c-${v}`} variant="secondary" className="gap-1 text-xs">
                      {v}
                      <X
                        className="w-3 h-3 cursor-pointer"
                        onClick={() => {
                          const next = new Set(selectedCabins);
                          next.delete(v);
                          setSelectedCabins(next);
                        }}
                      />
                    </Badge>
                  ))}
                  {Array.from(selectedSources).map((v) => (
                    <Badge key={`s-${v}`} variant="secondary" className="gap-1 text-xs">
                      {v}
                      <X
                        className="w-3 h-3 cursor-pointer"
                        onClick={() => {
                          const next = new Set(selectedSources);
                          next.delete(v);
                          setSelectedSources(next);
                        }}
                      />
                    </Badge>
                  ))}
                  {Array.from(selectedTypes).map((v) => (
                    <Badge key={`t-${v}`} variant="secondary" className="gap-1 text-xs">
                      {v}
                      <X
                        className="w-3 h-3 cursor-pointer"
                        onClick={() => {
                          const next = new Set(selectedTypes);
                          next.delete(v);
                          setSelectedTypes(next);
                        }}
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
        </div>
      </MobileFilterPanel>

      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground">Loading bookings...</div>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-auto max-h-[calc(100vh-320px)]">
              <table className="w-full text-[11px]" data-testid="table-bookings">
                <thead className="bg-muted sticky top-0 z-10">
                  <tr>
                    {colVis.isVisible("resId") && <SortableHeader {...sh("Res ID", "resId")} />}
                    {colVis.isVisible("bookingId") && <SortableHeader {...sh("Booking ID", "bookingId")} />}
                    {colVis.isVisible("creationDate") && <SortableHeader {...sh("Created", "creationDate")} />}
                    {colVis.isVisible("guest") && <SortableHeader {...sh("Guest", "guest")} />}
                    {colVis.isVisible("email") && <SortableHeader {...sh("Email", "email")} />}
                    {colVis.isVisible("phone") && <SortableHeader {...sh("Phone", "phone")} />}
                    {colVis.isVisible("type") && <SortableHeader {...sh("Type", "type")} />}
                    {colVis.isVisible("cabinName") && <SortableHeader {...sh("Cabin", "cabinName")} />}
                    {colVis.isVisible("unitId") && <SortableHeader {...sh("Unit", "unitId")} />}
                    {colVis.isVisible("firstNight") && <SortableHeader {...sh("Check In", "firstNight")} />}
                    {colVis.isVisible("lastNight") && <SortableHeader {...sh("Last Night", "lastNight")} />}
                    {colVis.isVisible("nights") && <SortableHeader {...sh("Nights", "nights", "right")} />}
                    {colVis.isVisible("adults") && <SortableHeader {...sh("Adults", "adults", "right")} />}
                    {colVis.isVisible("children") && <SortableHeader {...sh("Children", "children", "right")} />}
                    {colVis.isVisible("people") && <SortableHeader {...sh("Guests", "people", "right")} />}
                    {!hideFinancials && colVis.isVisible("fees") && <SortableHeader {...sh("Fees", "fees", "right")} />}
                    {!hideFinancials && colVis.isVisible("tax") && <SortableHeader {...sh("Tax", "tax", "right")} />}
                    {!hideFinancials && colVis.isVisible("total") && <SortableHeader {...sh("Total", "total", "right")} />}
                    {!hideFinancials && colVis.isVisible("rent") && <SortableHeader {...sh("Rent", "rent", "right")} />}
                    {!hideFinancials && colVis.isVisible("payments") && <SortableHeader {...sh("Payments", "payments", "right")} />}
                    {!hideFinancials && colVis.isVisible("balDue") && <SortableHeader {...sh("Bal Due", "balDue", "right")} />}
                    {colVis.isVisible("source") && <SortableHeader {...sh("Source", "source")} />}
                  </tr>
                </thead>
                <tbody>
                  {bookings.length === 0 ? (
                    <tr>
                      <td colSpan={colVis.visibleCount} className="py-12 text-center">
                        <div className="flex flex-col items-center gap-2">
                          <FileSpreadsheet className="w-12 h-12 text-muted-foreground/40" />
                          <p className="text-muted-foreground font-medium">No bookings found</p>
                          <p className="text-sm text-muted-foreground">
                            {total === 0 && !debouncedSearch && !hasActiveFilters
                              ? "Import a CSV or Excel file to get started."
                              : "Try adjusting your search or filters."}
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    bookings.map((b) => (
                      <tr key={b.id} className="border-t hover-elevate" data-testid={`row-booking-${b.id}`}>
                        {colVis.isVisible("resId") && <td className="px-2 py-1.5 whitespace-nowrap">{b.resId}</td>}
                        {colVis.isVisible("bookingId") && <td className="px-2 py-1.5 whitespace-nowrap text-muted-foreground">{b.bookingId}</td>}
                        {colVis.isVisible("creationDate") && <td className="px-2 py-1.5 whitespace-nowrap text-muted-foreground">{displayDate(b.creationDate)}</td>}
                        {colVis.isVisible("guest") && <td className="px-2 py-1.5 whitespace-nowrap">{b.firstName} {b.lastName}</td>}
                        {colVis.isVisible("email") && <td className="px-2 py-1.5 whitespace-nowrap text-muted-foreground">{b.email}</td>}
                        {colVis.isVisible("phone") && <td className="px-2 py-1.5 whitespace-nowrap text-muted-foreground">{b.phone}</td>}
                        {colVis.isVisible("type") && <td className="px-2 py-1.5 whitespace-nowrap">{b.type}</td>}
                        {colVis.isVisible("cabinName") && <td className="px-2 py-1.5 whitespace-nowrap font-medium">{b.cabinName}</td>}
                        {colVis.isVisible("unitId") && <td className="px-2 py-1.5 whitespace-nowrap">{b.unitId}</td>}
                        {colVis.isVisible("firstNight") && <td className="px-2 py-1.5 whitespace-nowrap">{displayDate(b.firstNight)}</td>}
                        {colVis.isVisible("lastNight") && <td className="px-2 py-1.5 whitespace-nowrap">{displayDate(b.lastNight)}</td>}
                        {colVis.isVisible("nights") && <td className="px-2 py-1.5 whitespace-nowrap text-right">{b.nights}</td>}
                        {colVis.isVisible("adults") && <td className="px-2 py-1.5 whitespace-nowrap text-right">{b.adults}</td>}
                        {colVis.isVisible("children") && <td className="px-2 py-1.5 whitespace-nowrap text-right">{b.children}</td>}
                        {colVis.isVisible("people") && <td className="px-2 py-1.5 whitespace-nowrap text-right">{b.people}</td>}
                        {!hideFinancials && colVis.isVisible("fees") && <td className="px-2 py-1.5 whitespace-nowrap text-right">{b.fees}</td>}
                        {!hideFinancials && colVis.isVisible("tax") && <td className="px-2 py-1.5 whitespace-nowrap text-right">{b.tax}</td>}
                        {!hideFinancials && colVis.isVisible("total") && <td className="px-2 py-1.5 whitespace-nowrap text-right">{b.total}</td>}
                        {!hideFinancials && colVis.isVisible("rent") && <td className="px-2 py-1.5 whitespace-nowrap text-right">{b.rent}</td>}
                        {!hideFinancials && colVis.isVisible("payments") && <td className="px-2 py-1.5 whitespace-nowrap text-right">{b.payments}</td>}
                        {!hideFinancials && colVis.isVisible("balDue") && <td className="px-2 py-1.5 whitespace-nowrap text-right">{b.balDue}</td>}
                        {colVis.isVisible("source") && <td className="px-2 py-1.5 whitespace-nowrap text-muted-foreground">{b.source}</td>}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t">
                <p className="text-sm text-muted-foreground">
                  Page {page} of {totalPages.toLocaleString()}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    data-testid="button-prev-page"
                  >
                    <ChevronLeft className="w-4 h-4 mr-1" />
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    data-testid="button-next-page"
                  >
                    Next
                    <ChevronRight className="w-4 h-4 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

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
