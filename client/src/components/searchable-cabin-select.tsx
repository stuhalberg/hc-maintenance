import { useState, useRef, useEffect } from "react";
import { ChevronsUpDown, Check, Search, X } from "lucide-react";
import type { Cabin } from "@shared/schema";

interface SearchableCabinSelectProps {
  cabins: Cabin[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  testId?: string;
  multi?: boolean;
  selectedCabins?: string[];
  onMultiChange?: (cabinIds: string[]) => void;
}

export function SearchableCabinSelect({
  cabins,
  value,
  onChange,
  disabled = false,
  placeholder = "Select a cabin...",
  testId,
  multi = false,
  selectedCabins = [],
  onMultiChange,
}: SearchableCabinSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const sorted = cabins.slice().sort((a, b) => a.name.localeCompare(b.name));

  const filtered = search.trim()
    ? sorted.filter((c) => {
        const q = search.toLowerCase();
        return c.name.toLowerCase().includes(q) || c.unitId.toLowerCase().includes(q);
      })
    : sorted;

  const selectedCabin = cabins.find((c) => c.unitId === value);
  const displayText = selectedCabin ? `${selectedCabin.name} - ${selectedCabin.unitId}` : "";

  const selectedSet = new Set(selectedCabins);

  const toggleCabin = (unitId: string) => {
    if (!onMultiChange) return;
    const next = new Set(selectedSet);
    if (next.has(unitId)) {
      next.delete(unitId);
    } else {
      next.add(unitId);
    }
    onMultiChange(Array.from(next));
  };

  const selectAll = () => {
    if (!onMultiChange) return;
    onMultiChange(filtered.map((c) => c.unitId));
  };

  const clearAll = () => {
    if (!onMultiChange) return;
    onMultiChange([]);
  };

  const removeCabin = (unitId: string) => {
    if (!onMultiChange) return;
    onMultiChange(selectedCabins.filter((id) => id !== unitId));
  };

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
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [open]);

  if (multi) {
    const selectedCabinObjects = selectedCabins
      .map((id) => cabins.find((c) => c.unitId === id))
      .filter(Boolean) as Cabin[];

    return (
      <div ref={containerRef} className="relative" data-testid={testId}>
        <button
          type="button"
          onClick={() => {
            if (!disabled) {
              setOpen(!open);
              setSearch("");
            }
          }}
          disabled={disabled}
          className={`flex min-h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background ${
            disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-accent/50"
          } ${selectedCabins.length === 0 ? "text-muted-foreground" : ""}`}
          data-testid={testId ? `${testId}-trigger` : undefined}
        >
          <span className="truncate">
            {selectedCabins.length === 0
              ? placeholder
              : `${selectedCabins.length} cabin${selectedCabins.length !== 1 ? "s" : ""} selected`}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </button>

        {selectedCabinObjects.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1.5" data-testid={testId ? `${testId}-tags` : undefined}>
            {selectedCabinObjects.map((cabin) => (
              <span
                key={cabin.unitId}
                className="inline-flex items-center gap-1 rounded-md bg-blue-100 text-blue-800 px-2 py-0.5 text-xs font-medium"
              >
                {cabin.name}
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); removeCabin(cabin.unitId); }}
                  className="hover:text-blue-600"
                  data-testid={testId ? `${testId}-remove-${cabin.unitId}` : undefined}
                >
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
                placeholder="Search cabins..."
                className="flex h-9 w-full bg-transparent py-2 text-sm outline-none placeholder:text-muted-foreground"
                data-testid={testId ? `${testId}-search` : undefined}
              />
            </div>
            <div className="flex items-center justify-between px-3 py-1.5 border-b">
              <button
                type="button"
                onClick={selectAll}
                className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                data-testid={testId ? `${testId}-select-all` : undefined}
              >
                Select All ({filtered.length})
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={clearAll}
                  className="text-xs text-muted-foreground hover:text-foreground"
                  data-testid={testId ? `${testId}-clear-all` : undefined}
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => { setOpen(false); setSearch(""); }}
                  className="text-xs font-medium bg-primary text-primary-foreground px-3 py-1 rounded-md hover:bg-primary/90"
                  data-testid={testId ? `${testId}-done` : undefined}
                >
                  Done
                </button>
              </div>
            </div>
            <div className="max-h-[200px] overflow-y-auto p-1">
              {filtered.length === 0 ? (
                <div className="py-4 text-center text-xs text-muted-foreground">No cabins found</div>
              ) : (
                filtered.map((cabin) => (
                  <button
                    key={cabin.id}
                    type="button"
                    className={`relative flex w-full cursor-pointer select-none items-center rounded-sm py-1 pl-7 pr-2 text-xs outline-none hover:bg-accent hover:text-accent-foreground ${
                      selectedSet.has(cabin.unitId) ? "bg-accent" : ""
                    }`}
                    onClick={() => toggleCabin(cabin.unitId)}
                    data-testid={testId ? `${testId}-option-${cabin.unitId}` : undefined}
                  >
                    {selectedSet.has(cabin.unitId) && (
                      <Check className="absolute left-2 h-3.5 w-3.5" />
                    )}
                    <span>{cabin.name} - {cabin.unitId}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative" data-testid={testId}>
      <button
        type="button"
        onClick={() => {
          if (!disabled) {
            setOpen(!open);
            setSearch("");
          }
        }}
        disabled={disabled}
        className={`flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background ${
          disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-accent/50"
        } ${!value ? "text-muted-foreground" : ""}`}
        data-testid={testId ? `${testId}-trigger` : undefined}
      >
        <span className="truncate">{displayText || placeholder}</span>
        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-md border bg-popover text-popover-foreground shadow-md">
          <div className="flex items-center border-b px-3">
            <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
            <input
              ref={inputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search cabins..."
              className="flex h-9 w-full bg-transparent py-2 text-sm outline-none placeholder:text-muted-foreground"
              data-testid={testId ? `${testId}-search` : undefined}
            />
          </div>
          <div className="max-h-[200px] overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <div className="py-4 text-center text-sm text-muted-foreground">No cabins found</div>
            ) : (
              filtered.map((cabin) => (
                <button
                  key={cabin.id}
                  type="button"
                  className={`relative flex w-full cursor-pointer select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none hover:bg-accent hover:text-accent-foreground ${
                    value === cabin.unitId ? "bg-accent" : ""
                  }`}
                  onClick={() => {
                    onChange(cabin.unitId);
                    setOpen(false);
                    setSearch("");
                  }}
                  data-testid={testId ? `${testId}-option-${cabin.unitId}` : undefined}
                >
                  {value === cabin.unitId && (
                    <Check className="absolute left-2 h-4 w-4" />
                  )}
                  <span>{cabin.name} - {cabin.unitId}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
