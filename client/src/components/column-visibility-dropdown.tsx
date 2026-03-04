import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Columns3 } from "lucide-react";
import type { ColumnDef } from "@/hooks/use-column-visibility";

export function ColumnVisibilityDropdown({
  columns,
  visibility,
  toggle,
  showAll,
  hideAll,
  visibleCount,
}: {
  columns: ColumnDef[];
  visibility: Record<string, boolean>;
  toggle: (key: string) => void;
  showAll: () => void;
  hideAll: () => void;
  visibleCount: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1 h-8 px-2 text-xs" data-testid="button-column-visibility">
          <Columns3 className="w-3.5 h-3.5" />
          Columns ({visibleCount}/{columns.length})
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-0" align="end">
        <div className="max-h-64 overflow-auto p-1">
          {columns.map((col) => (
            <label
              key={col.key}
              className="flex items-center gap-2 px-2 py-1.5 rounded-md cursor-pointer hover:bg-muted text-xs"
              data-testid={`col-toggle-${col.key}`}
            >
              <Checkbox
                checked={visibility[col.key] !== false}
                onCheckedChange={() => toggle(col.key)}
              />
              <span className="truncate">{col.label}</span>
            </label>
          ))}
        </div>
        <div className="border-t p-1.5 flex gap-1">
          <Button variant="ghost" size="sm" className="flex-1 text-xs h-7" onClick={hideAll} data-testid="button-clear-all-cols">
            Clear All
          </Button>
          <Button variant="ghost" size="sm" className="flex-1 text-xs h-7" onClick={showAll} data-testid="button-show-all-cols">
            Show All
          </Button>
          <Button variant="default" size="sm" className="flex-1 text-xs h-7" onClick={() => setOpen(false)} data-testid="button-ok-cols">
            Ok
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
