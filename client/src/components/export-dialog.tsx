import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

export function ExportDialog({
  open,
  onOpenChange,
  hasFilters,
  hasHiddenColumns,
  onExport,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  hasFilters: boolean;
  hasHiddenColumns: boolean;
  onExport: (opts: { allColumns: boolean; allData: boolean }) => void;
}) {
  const [columns, setColumns] = useState<"all" | "visible">("visible");
  const [data, setData] = useState<"all" | "filtered">("filtered");

  useEffect(() => {
    if (open) {
      setColumns("visible");
      setData("filtered");
    }
  }, [open]);

  const handleExport = () => {
    onExport({ allColumns: columns === "all", allData: data === "all" });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm" data-testid="export-dialog">
        <div className="flex items-center justify-between mb-2">
          <DialogHeader className="p-0"><DialogTitle>Export CSV</DialogTitle></DialogHeader>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button size="sm" onClick={handleExport} data-testid="button-export-confirm">Export</Button>
          </div>
        </div>
        <div className="space-y-4">
          <div>
            <p className="text-sm font-medium mb-2">Columns</p>
            <RadioGroup value={columns} onValueChange={(v) => setColumns(v as "all" | "visible")}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="visible" id="cols-visible" data-testid="radio-cols-visible" />
                <Label htmlFor="cols-visible" className="text-sm cursor-pointer">
                  Visible columns only{hasHiddenColumns ? "" : " (all shown)"}
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="all" id="cols-all" data-testid="radio-cols-all" />
                <Label htmlFor="cols-all" className="text-sm cursor-pointer">All columns</Label>
              </div>
            </RadioGroup>
          </div>
          <div>
            <p className="text-sm font-medium mb-2">Data</p>
            <RadioGroup value={data} onValueChange={(v) => setData(v as "all" | "filtered")}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="filtered" id="data-filtered" data-testid="radio-data-filtered" />
                <Label htmlFor="data-filtered" className="text-sm cursor-pointer">
                  {hasFilters ? "Filtered data only" : "Current data"}
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="all" id="data-all" data-testid="radio-data-all" />
                <Label htmlFor="data-all" className="text-sm cursor-pointer">All data</Label>
              </div>
            </RadioGroup>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
