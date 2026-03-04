import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useInlineFilter } from "@/components/mobile-filter-panel";

export function MultiSelectFilter({ label, options, selected, onChange, testId, searchable, inline: inlineProp }: {
  label: string;
  options: { value: string; label: string }[];
  selected: string[];
  onChange: (vals: string[]) => void;
  testId: string;
  searchable?: boolean;
  inline?: boolean;
}) {
  const isInlineContext = useInlineFilter();
  const inline = inlineProp ?? isInlineContext;
  const [open, setOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const toggle = (val: string) => {
    onChange(selected.includes(val) ? selected.filter((v) => v !== val) : [...selected, val]);
  };
  const displayText = selected.length === 0 ? label : selected.length === 1 ? options.find((o) => o.value === selected[0])?.label || selected[0] : `${selected.length} selected`;
  const filteredOptions = useMemo(() => {
    if (!searchable || !searchText.trim()) return options;
    const q = searchText.toLowerCase();
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, searchText, searchable]);

  const optionsList = (
    <>
      {searchable && (
        <div className={inline ? "mb-2" : "p-2 border-b"}>
          <Input placeholder="Search..." value={searchText} onChange={(e) => setSearchText(e.target.value)} className="h-7 text-xs" data-testid={`${testId}-search`} />
        </div>
      )}
      <div className={inline ? "flex gap-1 mb-1" : "border-b p-1.5 flex gap-1"}>
        <Button variant="ghost" size="sm" className="flex-1 text-xs h-7" onClick={() => onChange(options.map((o) => o.value))} data-testid={`${testId}-select-all`}>
          Select All
        </Button>
        <Button variant="ghost" size="sm" className="flex-1 text-xs h-7" onClick={() => onChange([])} data-testid={`${testId}-clear`}>
          Clear All
        </Button>
      </div>
      <div className={inline ? "max-h-[200px] overflow-y-auto" : "p-2 max-h-[260px] overflow-y-auto"}>
        {filteredOptions.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-3">No matches</p>
        ) : filteredOptions.map((opt) => (
          <label key={opt.value} className="flex items-center gap-2 px-2 py-1.5 text-xs cursor-pointer hover:bg-muted rounded-sm">
            <Checkbox checked={selected.includes(opt.value)} onCheckedChange={() => toggle(opt.value)} className="h-3.5 w-3.5" />
            <span className="truncate">{opt.label}</span>
          </label>
        ))}
      </div>
    </>
  );

  if (inline) {
    return (
      <div data-testid={testId}>
        <button
          type="button"
          className="flex items-center justify-between w-full h-9 px-3 text-xs font-normal border rounded-md bg-background hover:bg-muted/50"
          onClick={() => { setOpen(!open); if (open) setSearchText(""); }}
        >
          <span className="truncate">{displayText}</span>
          {open ? <ChevronUp className="w-3 h-3 ml-1 shrink-0 opacity-50" /> : <ChevronDown className="w-3 h-3 ml-1 shrink-0 opacity-50" />}
        </button>
        {open && (
          <div className="mt-1 border rounded-md p-2 bg-background">
            {optionsList}
          </div>
        )}
      </div>
    );
  }

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setSearchText(""); }}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 text-xs justify-between min-w-[120px] max-w-[180px] font-normal" data-testid={testId}>
          <span className="truncate">{displayText}</span>
          <ChevronDown className="w-3 h-3 ml-1 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[220px] p-0" align="start">
        {optionsList}
      </PopoverContent>
    </Popover>
  );
}
