import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import type { ValidationItem } from "@shared/schema";

export function BulkCompleteDialog({
  open,
  onOpenChange,
  count,
  onComplete,
  isPending,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  count: number;
  onComplete: (completedDate: string, completedBy: string) => void;
  isPending: boolean;
}) {
  const [completedDate, setCompletedDate] = useState(new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }));
  const [completedBy, setCompletedBy] = useState("");
  const { data: people = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/people"] });
  const { data: authData } = useQuery<{ email: string; role: string }>({ queryKey: ["/api/auth/me"] });

  useEffect(() => {
    if (open) {
      setCompletedDate(new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }));
      if (authData?.email && people.length > 0) {
        const match = people.find((p) => authData.email.toLowerCase().startsWith(p.name.toLowerCase()));
        setCompletedBy(match ? match.name : "");
      } else {
        setCompletedBy("");
      }
    }
  }, [open, authData, people]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm" data-testid="bulk-complete-dialog">
        <div className="flex items-center justify-between mb-2">
          <DialogHeader className="p-0"><DialogTitle>Mark {count} Item{count !== 1 ? "s" : ""} Complete</DialogTitle></DialogHeader>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button size="sm" onClick={() => onComplete(completedDate, completedBy)} disabled={isPending || !completedBy} data-testid="button-bulk-complete">
              {isPending ? "Completing..." : `Complete ${count}`}
            </Button>
          </div>
        </div>
        <div className="space-y-3">
          <div>
            <Label className="text-xs">Completed Date</Label>
            <Input type="date" value={completedDate} onChange={(e) => setCompletedDate(e.target.value)} className="h-8 text-xs" data-testid="bulk-input-completed-date" />
          </div>
          <div>
            <Label className="text-xs">Completed By</Label>
            <Select value={completedBy} onValueChange={setCompletedBy}>
              <SelectTrigger className="h-8 text-xs" data-testid="bulk-select-completed-by">
                <SelectValue placeholder="Select..." />
              </SelectTrigger>
              <SelectContent>
                {people.map((p) => <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
