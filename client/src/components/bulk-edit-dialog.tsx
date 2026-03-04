import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import type { ValidationItem } from "@shared/schema";

const UNCHANGED = "__unchanged__";

export function BulkEditDialog({
  open,
  onOpenChange,
  count,
  onSave,
  isPending,
  showStatus = true,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  count: number;
  onSave: (updates: Record<string, string>) => void;
  isPending: boolean;
  showStatus?: boolean;
}) {
  const [assignedTo, setAssignedTo] = useState(UNCHANGED);
  const [assigned, setAssigned] = useState(UNCHANGED);
  const [priority, setPriority] = useState(UNCHANGED);
  const [status, setStatus] = useState(UNCHANGED);
  const [notes, setNotes] = useState("");
  const [notesChanged, setNotesChanged] = useState(false);
  const [comment, setComment] = useState("");
  const [commentChanged, setCommentChanged] = useState(false);

  const { data: people = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/people"] });
  const { data: priorities = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/priorities"] });
  const { data: maintStatuses = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/maint-statuses"] });

  useEffect(() => {
    if (open) {
      setAssignedTo(UNCHANGED);
      setAssigned(UNCHANGED);
      setPriority(UNCHANGED);
      setStatus(UNCHANGED);
      setNotes("");
      setNotesChanged(false);
      setComment("");
      setCommentChanged(false);
    }
  }, [open]);

  const handleSave = () => {
    const updates: Record<string, string> = {};
    if (assignedTo !== UNCHANGED) updates.assignedTo = assignedTo;
    if (assigned !== UNCHANGED) updates.assigned = assigned;
    if (priority !== UNCHANGED) updates.priority = priority;
    if (status !== UNCHANGED) updates.status = status;
    if (notesChanged) updates.notes = notes;
    if (commentChanged) updates.comment = comment;
    onSave(updates);
  };

  const hasChanges = assignedTo !== UNCHANGED || assigned !== UNCHANGED || priority !== UNCHANGED || status !== UNCHANGED || notesChanged || commentChanged;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" data-testid="bulk-edit-dialog">
        <div className="flex items-center justify-between mb-2">
          <DialogHeader className="p-0"><DialogTitle>Edit {count} Item{count !== 1 ? "s" : ""}</DialogTitle></DialogHeader>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button size="sm" onClick={handleSave} disabled={!hasChanges || isPending} data-testid="button-bulk-save">
              {isPending ? "Saving..." : `Update ${count} Item${count !== 1 ? "s" : ""}`}
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Only fields you change will be updated. Unchanged fields will be left as-is on each item.</p>
        <div className="space-y-3">
          <div>
            <Label className="text-xs">Person</Label>
            <Select value={assignedTo} onValueChange={setAssignedTo}>
              <SelectTrigger className="h-8 text-xs" data-testid="bulk-select-assigned">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={UNCHANGED}>— No change —</SelectItem>
                {people.map((p) => <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Assigned</Label>
            <Select value={assigned} onValueChange={setAssigned}>
              <SelectTrigger className="h-8 text-xs" data-testid="bulk-select-assigned-checkbox">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={UNCHANGED}>— No change —</SelectItem>
                <SelectItem value="true">Yes</SelectItem>
                <SelectItem value="false">No</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Priority</Label>
            <Select value={priority} onValueChange={setPriority}>
              <SelectTrigger className="h-8 text-xs" data-testid="bulk-select-priority">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={UNCHANGED}>— No change —</SelectItem>
                {priorities.map((p) => <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {showStatus && (
            <div>
              <Label className="text-xs">Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="h-8 text-xs" data-testid="bulk-select-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNCHANGED}>— No change —</SelectItem>
                  {maintStatuses.filter((s) => s.name !== "Complete").map((s) => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <div>
            <div className="flex items-center gap-2">
              <Label className="text-xs">Notes</Label>
              <span className="text-[10px] text-muted-foreground">{notesChanged ? "(will overwrite)" : "(unchanged)"}</span>
            </div>
            <Textarea
              value={notes}
              onChange={(e) => { setNotes(e.target.value); setNotesChanged(true); }}
              placeholder="Leave empty to keep existing notes..."
              rows={2}
              className="resize-none text-xs"
              data-testid="bulk-input-notes"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <Label className="text-xs">Comment</Label>
              <span className="text-[10px] text-muted-foreground">{commentChanged ? "(will overwrite)" : "(unchanged)"}</span>
            </div>
            <Textarea
              value={comment}
              onChange={(e) => { setComment(e.target.value); setCommentChanged(true); }}
              placeholder="Leave empty to keep existing comment..."
              rows={1}
              className="text-xs"
              data-testid="bulk-input-comment"
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
