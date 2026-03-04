import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ArrowUpDown } from "lucide-react";

interface SortOption {
  value: string;
  label: string;
}

interface MobileSortControlsProps {
  options: SortOption[];
  sortKey: string;
  sortDir: "asc" | "desc";
  onSortKeyChange: (key: string) => void;
  onSortDirChange: (dir: "asc" | "desc") => void;
  testIdPrefix?: string;
}

export function MobileSortControls({
  options,
  sortKey,
  sortDir,
  onSortKeyChange,
  onSortDirChange,
  testIdPrefix = "mobile-sort",
}: MobileSortControlsProps) {
  return (
    <div className="flex items-center gap-1.5 md:hidden">
      <ArrowUpDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
      <Select value={sortKey} onValueChange={onSortKeyChange}>
        <SelectTrigger className="h-8 text-xs min-w-[100px] flex-1" data-testid={`${testIdPrefix}-field`}>
          <SelectValue placeholder="Sort by" />
        </SelectTrigger>
        <SelectContent>
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value} data-testid={`${testIdPrefix}-option-${opt.value}`}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={sortDir} onValueChange={(v) => onSortDirChange(v as "asc" | "desc")}>
        <SelectTrigger className="h-8 text-xs w-[90px]" data-testid={`${testIdPrefix}-dir`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="asc" data-testid={`${testIdPrefix}-dir-asc`}>A → Z</SelectItem>
          <SelectItem value="desc" data-testid={`${testIdPrefix}-dir-desc`}>Z → A</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
