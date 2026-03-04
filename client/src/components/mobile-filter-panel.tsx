import { createContext, useContext, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { SlidersHorizontal } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";

const InlineFilterContext = createContext(false);
export function useInlineFilter() { return useContext(InlineFilterContext); }

interface MobileFilterPanelProps {
  activeFilterCount: number;
  children: React.ReactNode;
  label?: string;
  sheetTitle?: string;
  sheetDescription?: string;
  applyLabel?: string;
}

export function MobileFilterPanel({ activeFilterCount, children, label = "Filters", sheetTitle, sheetDescription, applyLabel }: MobileFilterPanelProps) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);

  if (!isMobile) {
    return <>{children}</>;
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="gap-2"
        onClick={() => setOpen(true)}
        data-testid="button-mobile-filters"
      >
        <SlidersHorizontal className="w-4 h-4" />
        {label}
        {activeFilterCount > 0 && (
          <Badge variant="default" className="ml-1 px-1.5 py-0 text-[10px] min-w-[18px] h-[18px] flex items-center justify-center">
            {activeFilterCount}
          </Badge>
        )}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-lg">
          <SheetHeader className="pb-4">
            <SheetTitle>{sheetTitle || label}</SheetTitle>
            <SheetDescription>{sheetDescription || "Narrow down and order your results"}</SheetDescription>
          </SheetHeader>
          <InlineFilterContext.Provider value={true}>
            <div className="space-y-3 pb-4">
              {children}
            </div>
          </InlineFilterContext.Provider>
          <div className="pt-2 border-t">
            <Button className="w-full" onClick={() => setOpen(false)} data-testid="button-apply-filters">
              {applyLabel || "Apply"}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
