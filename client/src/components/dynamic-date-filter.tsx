import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { useInlineFilter } from "@/components/mobile-filter-panel";

type PresetKey = "today" | "yesterday" | "last7" | "last14" | "last30" | "last90" | "next7" | "next14" | "next30" | "thisMonth" | "lastMonth" | "thisYear" | "custom";

interface Preset {
  key: PresetKey;
  label: string;
  getRange: () => { from: string; to: string };
}

function fmt(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function endOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}

const PRESETS: Preset[] = [
  { key: "today", label: "Today", getRange: () => { const t = fmt(new Date()); return { from: t, to: t }; } },
  { key: "yesterday", label: "Yesterday", getRange: () => { const d = new Date(); d.setDate(d.getDate() - 1); const t = fmt(d); return { from: t, to: t }; } },
  { key: "last7", label: "Last 7 Days", getRange: () => { const d = new Date(); const f = new Date(); f.setDate(f.getDate() - 6); return { from: fmt(f), to: fmt(d) }; } },
  { key: "last14", label: "Last 14 Days", getRange: () => { const d = new Date(); const f = new Date(); f.setDate(f.getDate() - 13); return { from: fmt(f), to: fmt(d) }; } },
  { key: "last30", label: "Last 30 Days", getRange: () => { const d = new Date(); const f = new Date(); f.setDate(f.getDate() - 29); return { from: fmt(f), to: fmt(d) }; } },
  { key: "last90", label: "Last 90 Days", getRange: () => { const d = new Date(); const f = new Date(); f.setDate(f.getDate() - 89); return { from: fmt(f), to: fmt(d) }; } },
  { key: "next7", label: "Next 7 Days", getRange: () => { const d = new Date(); const t = new Date(); t.setDate(t.getDate() + 6); return { from: fmt(d), to: fmt(t) }; } },
  { key: "next14", label: "Next 14 Days", getRange: () => { const d = new Date(); const t = new Date(); t.setDate(t.getDate() + 13); return { from: fmt(d), to: fmt(t) }; } },
  { key: "next30", label: "Next 30 Days", getRange: () => { const d = new Date(); const t = new Date(); t.setDate(t.getDate() + 29); return { from: fmt(d), to: fmt(t) }; } },
  { key: "thisMonth", label: "This Month", getRange: () => { const d = new Date(); return { from: fmt(startOfMonth(d)), to: fmt(endOfMonth(d)) }; } },
  { key: "lastMonth", label: "Last Month", getRange: () => { const d = new Date(); d.setMonth(d.getMonth() - 1); return { from: fmt(startOfMonth(d)), to: fmt(endOfMonth(d)) }; } },
  { key: "thisYear", label: "This Year", getRange: () => { const d = new Date(); return { from: fmt(new Date(d.getFullYear(), 0, 1)), to: fmt(new Date(d.getFullYear(), 11, 31)) }; } },
];

export interface DateFilterValue {
  from: string;
  to: string;
  presetKey: PresetKey | null;
}

interface DynamicDateFilterProps {
  label: string;
  value: DateFilterValue;
  onChange: (value: DateFilterValue) => void;
  testId?: string;
}

export const EMPTY_DATE_FILTER: DateFilterValue = { from: "", to: "", presetKey: null };

export function DynamicDateFilter({ label, value, onChange, testId }: DynamicDateFilterProps) {
  const isInlineContext = useInlineFilter();
  const [open, setOpen] = useState(false);
  const [customFrom, setCustomFrom] = useState(value.presetKey === "custom" ? value.from : "");
  const [customTo, setCustomTo] = useState(value.presetKey === "custom" ? value.to : "");

  const isActive = value.from !== "" || value.to !== "";

  const displayText = useMemo(() => {
    if (!isActive) return label;
    if (value.presetKey && value.presetKey !== "custom") {
      const preset = PRESETS.find(p => p.key === value.presetKey);
      return preset?.label || label;
    }
    if (value.from && value.to && value.from === value.to) return value.from;
    if (value.from && value.to) return `${value.from} – ${value.to}`;
    if (value.from) return `From ${value.from}`;
    return `To ${value.to}`;
  }, [value, label, isActive]);

  const handlePreset = (preset: Preset) => {
    const range = preset.getRange();
    onChange({ from: range.from, to: range.to, presetKey: preset.key });
    if (!isInlineContext) setOpen(false);
  };

  const applyCustom = () => {
    onChange({ from: customFrom, to: customTo, presetKey: "custom" });
    if (!isInlineContext) setOpen(false);
  };

  const clear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(EMPTY_DATE_FILTER);
    setCustomFrom("");
    setCustomTo("");
  };

  const content = (
    <div className={isInlineContext ? "" : "max-h-[400px] overflow-y-auto"}>
      <div className={isInlineContext ? "pb-2" : "p-2 border-b"}>
        <p className="text-xs font-medium text-muted-foreground px-1 pb-1">Quick Ranges</p>
        <div className="grid grid-cols-2 gap-1">
          {PRESETS.map((preset) => (
            <button
              key={preset.key}
              className={`text-left text-xs px-2 py-1.5 rounded hover:bg-accent transition-colors ${value.presetKey === preset.key ? "bg-primary/10 font-medium" : ""}`}
              onClick={() => handlePreset(preset)}
              data-testid={`${testId}-preset-${preset.key}`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>
      <div className={isInlineContext ? "pt-2 border-t" : "p-2"}>
        <p className="text-xs font-medium text-muted-foreground px-1 pb-1">Custom Range</p>
        <div className="flex flex-col gap-2 px-1">
          <div className="flex items-center gap-2">
            <label className="text-xs text-muted-foreground w-10">From</label>
            <Input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="h-7 text-xs flex-1"
              data-testid={`${testId}-custom-from`}
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-muted-foreground w-10">To</label>
            <Input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="h-7 text-xs flex-1"
              data-testid={`${testId}-custom-to`}
            />
          </div>
          <Button size="sm" className="h-7 text-xs" onClick={applyCustom} data-testid={`${testId}-apply-custom`}>
            Apply
          </Button>
        </div>
      </div>
    </div>
  );

  if (isInlineContext) {
    return (
      <div data-testid={testId}>
        <button
          type="button"
          className={`flex items-center justify-between w-full h-9 px-3 text-xs font-normal border rounded-md bg-background hover:bg-muted/50 ${isActive ? "border-primary bg-primary/5" : ""}`}
          onClick={() => setOpen(!open)}
        >
          <span className="truncate">{displayText}</span>
          <span className="flex items-center gap-0.5 ml-1 shrink-0">
            {isActive && (
              <X className="w-3 h-3 opacity-50 hover:opacity-100" onClick={clear} data-testid={`${testId}-clear`} />
            )}
            {open ? <ChevronUp className="w-3 h-3 opacity-50" /> : <ChevronDown className="w-3 h-3 opacity-50" />}
          </span>
        </button>
        {open && (
          <div className="mt-1 border rounded-md p-2 bg-background">
            {content}
          </div>
        )}
      </div>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={`h-8 text-xs justify-between min-w-[120px] max-w-[220px] font-normal ${isActive ? "border-primary bg-primary/5" : ""}`}
          data-testid={testId}
        >
          <span className="truncate">{displayText}</span>
          <span className="flex items-center gap-0.5 ml-1 shrink-0">
            {isActive && (
              <X className="w-3 h-3 opacity-50 hover:opacity-100" onClick={clear} data-testid={`${testId}-clear`} />
            )}
            <ChevronDown className="w-3 h-3 opacity-50" />
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[280px] p-0" align="start">
        {content}
      </PopoverContent>
    </Popover>
  );
}
