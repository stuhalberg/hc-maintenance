import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useIsMobile } from "@/hooks/use-mobile";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Database, Plus, Pencil, Trash2, Users, AlertTriangle, Search,
  ListChecks, RefreshCw, Home, Loader2, ClipboardList, Calendar,
} from "lucide-react";
import type { Cabin, ValidationItem, RecurringTask } from "@shared/schema";
import {
  RecurrencePattern,
  describePattern,
  parseRecurrencePattern,
  patternToJson,
  defaultPattern,
} from "@shared/recurrence";

type TabKey = "cabins" | "people" | "priorities" | "maintStatuses" | "recurringStatuses" | "recurringTasks";

const TABS: { key: TabKey; label: string; icon: typeof Database }[] = [
  { key: "cabins", label: "Cabins", icon: Home },
  { key: "people", label: "People", icon: Users },
  { key: "priorities", label: "Priorities", icon: AlertTriangle },
  { key: "maintStatuses", label: "Maintenance Status", icon: ListChecks },
  { key: "recurringTasks", label: "Recurring Tasks", icon: ClipboardList },
  { key: "recurringStatuses", label: "Recurring Task Status", icon: RefreshCw },
];

function SimpleValidationTable({ apiPath, queryKey, title }: { apiPath: string; queryKey: string; title: string }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const [editId, setEditId] = useState<number | null>(null);
  const [editValue, setEditValue] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [addValue, setAddValue] = useState("");
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const { data: items = [], isLoading } = useQuery<ValidationItem[]>({ queryKey: [queryKey] });

  const createMutation = useMutation({
    mutationFn: (name: string) => apiRequest("POST", apiPath, { name }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: [queryKey] }); setAddOpen(false); setAddValue(""); toast({ title: `${title} added` }); },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) => apiRequest("PATCH", `${apiPath}/${id}`, { name }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: [queryKey] }); setEditId(null); toast({ title: `${title} updated` }); },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `${apiPath}/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: [queryKey] }); setDeleteId(null); toast({ title: `${title} deleted` }); },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  if (isLoading) return <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;

  return (
    <>
      <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
        <h3 className="text-lg font-semibold" data-testid={`text-validation-${queryKey}`}>{title}</h3>
        <Button onClick={() => setAddOpen(true)} className="bg-[#9a7352] text-white" data-testid={`button-add-${queryKey}`}>
          <Plus className="w-4 h-4 mr-2" /> Add New
        </Button>
      </div>

      {isMobile ? (
        <div className="space-y-2">
          {items.map((item, idx) => (
            <Card key={item.id} data-testid={`row-validation-${queryKey}-${item.id}`}>
              <CardContent className="p-3">
                {editId === item.id ? (
                  <div className="space-y-2">
                    <Input value={editValue} onChange={(e) => setEditValue(e.target.value)} className="w-full text-sm" data-testid={`input-edit-${queryKey}`}
                      onKeyDown={(e) => { if (e.key === "Enter" && editValue.trim()) updateMutation.mutate({ id: item.id, name: editValue.trim() }); if (e.key === "Escape") setEditId(null); }} autoFocus />
                    <div className="flex items-center gap-2">
                      <Button size="sm" onClick={() => editValue.trim() && updateMutation.mutate({ id: item.id, name: editValue.trim() })} disabled={updateMutation.isPending} data-testid={`button-save-${queryKey}`}>Save</Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditId(null)}>Cancel</Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs text-muted-foreground shrink-0">{idx + 1}.</span>
                      <span className="text-sm truncate">{item.name}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button size="icon" variant="ghost" onClick={() => { setEditId(item.id); setEditValue(item.name); }} data-testid={`button-edit-${queryKey}-${item.id}`}><Pencil className="w-3.5 h-3.5" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => setDeleteId(item.id)} data-testid={`button-delete-${queryKey}-${item.id}`}><Trash2 className="w-3.5 h-3.5" /></Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
          {items.length === 0 && <p className="text-center text-sm text-muted-foreground py-8">No items yet. Click "Add New" to create one.</p>}
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16 text-xs">#</TableHead>
              <TableHead className="text-xs">Name</TableHead>
              <TableHead className="w-28 text-right text-xs">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item, idx) => (
              <TableRow key={item.id} data-testid={`row-validation-${queryKey}-${item.id}`}>
                <TableCell className="text-xs text-muted-foreground py-1.5">{idx + 1}</TableCell>
                <TableCell className="text-xs py-1.5">
                  {editId === item.id ? (
                    <div className="flex items-center gap-2">
                      <Input value={editValue} onChange={(e) => setEditValue(e.target.value)} className="max-w-xs text-xs h-8" data-testid={`input-edit-${queryKey}`}
                        onKeyDown={(e) => { if (e.key === "Enter" && editValue.trim()) updateMutation.mutate({ id: item.id, name: editValue.trim() }); if (e.key === "Escape") setEditId(null); }} autoFocus />
                      <Button size="sm" onClick={() => editValue.trim() && updateMutation.mutate({ id: item.id, name: editValue.trim() })} disabled={updateMutation.isPending} data-testid={`button-save-${queryKey}`}>Save</Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditId(null)}>Cancel</Button>
                    </div>
                  ) : <span>{item.name}</span>}
                </TableCell>
                <TableCell className="text-right py-1.5">
                  {editId !== item.id && (
                    <div className="flex items-center justify-end gap-1">
                      <Button size="icon" variant="ghost" onClick={() => { setEditId(item.id); setEditValue(item.name); }} data-testid={`button-edit-${queryKey}-${item.id}`}><Pencil className="w-3.5 h-3.5" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => setDeleteId(item.id)} data-testid={`button-delete-${queryKey}-${item.id}`}><Trash2 className="w-3.5 h-3.5" /></Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {items.length === 0 && <TableRow><TableCell colSpan={3} className="text-center text-xs text-muted-foreground py-8">No items yet. Click "Add New" to create one.</TableCell></TableRow>}
          </TableBody>
        </Table>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-sm">
          <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
            <DialogHeader className="p-0"><DialogTitle>Add {title}</DialogTitle></DialogHeader>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button onClick={() => addValue.trim() && createMutation.mutate(addValue.trim())} disabled={createMutation.isPending || !addValue.trim()} data-testid={`button-confirm-add-${queryKey}`}>
                {createMutation.isPending ? "Adding..." : "Add"}
              </Button>
            </div>
          </div>
          <div className="space-y-4">
            <Input placeholder={`Enter ${title.toLowerCase()} name...`} value={addValue} onChange={(e) => setAddValue(e.target.value)} className="w-full" data-testid={`input-add-${queryKey}`}
              onKeyDown={(e) => { if (e.key === "Enter" && addValue.trim()) createMutation.mutate(addValue.trim()); }} autoFocus />
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId !== null} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {title}?</AlertDialogTitle>
            <AlertDialogDescription>This will remove this item from the list.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)} data-testid={`button-confirm-delete-${queryKey}`}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function CabinsTable() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const [editId, setEditId] = useState<number | null>(null);
  const [editValues, setEditValues] = useState({ unitId: "", name: "", address: "", type: "County", snowNotes: "" });
  const [addOpen, setAddOpen] = useState(false);
  const [addValues, setAddValues] = useState({ unitId: "", name: "", address: "", type: "County", snowNotes: "" });
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const { data: cabins = [], isLoading } = useQuery<Cabin[]>({ queryKey: ["/api/cabins"] });

  const createMutation = useMutation({
    mutationFn: (values: typeof addValues) => apiRequest("POST", "/api/cabins", values),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/cabins"] }); setAddOpen(false); setAddValues({ unitId: "", name: "", address: "", type: "County", snowNotes: "" }); toast({ title: "Cabin added" }); },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, values }: { id: number; values: Partial<Cabin> }) => apiRequest("PATCH", `/api/cabins/${id}`, values),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/cabins"] }); setEditId(null); toast({ title: "Cabin updated" }); },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/cabins/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/cabins"] }); setDeleteId(null); toast({ title: "Cabin deleted" }); },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  if (isLoading) return <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;

  return (
    <>
      <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
        <h3 className="text-lg font-semibold" data-testid="text-validation-cabins">Cabins</h3>
        <Button onClick={() => setAddOpen(true)} className="bg-[#9a7352] text-white" data-testid="button-add-cabins">
          <Plus className="w-4 h-4 mr-2" /> Add New
        </Button>
      </div>

      {isMobile ? (
        <div className="space-y-2">
          {cabins.map((cabin) => (
            <Card key={cabin.id} data-testid={`row-cabin-${cabin.id}`}>
              <CardContent className="p-3">
                {editId === cabin.id ? (
                  <div className="space-y-2">
                    <div>
                      <Label className="text-xs text-muted-foreground">Unit ID</Label>
                      <Input value={editValues.unitId} onChange={(e) => setEditValues((v) => ({ ...v, unitId: e.target.value }))} className="w-full text-sm" data-testid="input-edit-cabin-unitid" />
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Property Name</Label>
                      <Input value={editValues.name} onChange={(e) => setEditValues((v) => ({ ...v, name: e.target.value }))} className="w-full text-sm" data-testid="input-edit-cabin-name" />
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Address</Label>
                      <Input value={editValues.address} onChange={(e) => setEditValues((v) => ({ ...v, address: e.target.value }))} className="w-full text-sm" data-testid="input-edit-cabin-address" />
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Type</Label>
                      <Select value={editValues.type} onValueChange={(val) => setEditValues((v) => ({ ...v, type: val }))}>
                        <SelectTrigger className="w-full text-sm" data-testid="select-edit-cabin-type"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="City">City</SelectItem>
                          <SelectItem value="County">County</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Snow Notes</Label>
                      <Input value={editValues.snowNotes} onChange={(e) => setEditValues((v) => ({ ...v, snowNotes: e.target.value }))} className="w-full text-sm" data-testid="input-edit-cabin-snownotes" />
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <Button size="sm" onClick={() => updateMutation.mutate({ id: cabin.id, values: editValues })} disabled={updateMutation.isPending} data-testid="button-save-cabin">Save</Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditId(null)}>Cancel</Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-medium truncate">{cabin.name}</div>
                      <div className="text-xs text-muted-foreground">Unit: {cabin.unitId}</div>
                      <div className="text-xs text-muted-foreground truncate">{cabin.address}</div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs text-muted-foreground">Type: {cabin.type || "County"}</span>
                        {cabin.snowNotes && <span className="text-xs text-muted-foreground truncate">Snow: {cabin.snowNotes}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button size="icon" variant="ghost" onClick={() => { setEditId(cabin.id); setEditValues({ unitId: cabin.unitId, name: cabin.name, address: cabin.address, type: cabin.type || "County", snowNotes: cabin.snowNotes || "" }); }} data-testid={`button-edit-cabin-${cabin.id}`}><Pencil className="w-3.5 h-3.5" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => setDeleteId(cabin.id)} data-testid={`button-delete-cabin-${cabin.id}`}><Trash2 className="w-3.5 h-3.5" /></Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
          {cabins.length === 0 && <p className="text-center text-sm text-muted-foreground py-8">No cabins yet. Click "Add New" to create one.</p>}
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-20 text-xs">Unit ID</TableHead>
              <TableHead className="text-xs">Property Name</TableHead>
              <TableHead className="text-xs">Property Address</TableHead>
              <TableHead className="w-24 text-xs">Type</TableHead>
              <TableHead className="text-xs">Snow Notes</TableHead>
              <TableHead className="w-28 text-right text-xs">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {cabins.map((cabin) => (
              <TableRow key={cabin.id} data-testid={`row-cabin-${cabin.id}`}>
                <TableCell className="text-xs py-1.5">
                  {editId === cabin.id ? (
                    <Input value={editValues.unitId} onChange={(e) => setEditValues((v) => ({ ...v, unitId: e.target.value }))} className="w-20 text-xs h-8" data-testid="input-edit-cabin-unitid" />
                  ) : <span>{cabin.unitId}</span>}
                </TableCell>
                <TableCell className="text-xs py-1.5">
                  {editId === cabin.id ? (
                    <Input value={editValues.name} onChange={(e) => setEditValues((v) => ({ ...v, name: e.target.value }))} className="text-xs h-8" data-testid="input-edit-cabin-name" />
                  ) : cabin.name}
                </TableCell>
                <TableCell className="text-xs py-1.5">
                  {editId === cabin.id ? (
                    <Input value={editValues.address} onChange={(e) => setEditValues((v) => ({ ...v, address: e.target.value }))} className="text-xs h-8" data-testid="input-edit-cabin-address" />
                  ) : cabin.address}
                </TableCell>
                <TableCell className="text-xs py-1.5">
                  {editId === cabin.id ? (
                    <Select value={editValues.type} onValueChange={(val) => setEditValues((v) => ({ ...v, type: val }))}>
                      <SelectTrigger className="w-24 text-xs h-8" data-testid="select-edit-cabin-type"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="City">City</SelectItem>
                        <SelectItem value="County">County</SelectItem>
                      </SelectContent>
                    </Select>
                  ) : <span>{cabin.type || "County"}</span>}
                </TableCell>
                <TableCell className="text-xs py-1.5">
                  {editId === cabin.id ? (
                    <Input value={editValues.snowNotes} onChange={(e) => setEditValues((v) => ({ ...v, snowNotes: e.target.value }))} className="text-xs h-8" data-testid="input-edit-cabin-snownotes" />
                  ) : <span className="text-muted-foreground">{cabin.snowNotes || "—"}</span>}
                </TableCell>
                <TableCell className="text-right py-1.5">
                  {editId === cabin.id ? (
                    <div className="flex items-center justify-end gap-1">
                      <Button size="sm" onClick={() => updateMutation.mutate({ id: cabin.id, values: editValues })} disabled={updateMutation.isPending} data-testid="button-save-cabin">Save</Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditId(null)}>Cancel</Button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-end gap-1">
                      <Button size="icon" variant="ghost" onClick={() => { setEditId(cabin.id); setEditValues({ unitId: cabin.unitId, name: cabin.name, address: cabin.address, type: cabin.type || "County", snowNotes: cabin.snowNotes || "" }); }} data-testid={`button-edit-cabin-${cabin.id}`}><Pencil className="w-3.5 h-3.5" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => setDeleteId(cabin.id)} data-testid={`button-delete-cabin-${cabin.id}`}><Trash2 className="w-3.5 h-3.5" /></Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md">
          <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
            <DialogHeader className="p-0"><DialogTitle>Add Cabin</DialogTitle></DialogHeader>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button onClick={() => addValues.unitId.trim() && addValues.name.trim() && addValues.address.trim() && createMutation.mutate(addValues)}
                disabled={createMutation.isPending || !addValues.unitId.trim() || !addValues.name.trim() || !addValues.address.trim()} data-testid="button-confirm-add-cabin">
                {createMutation.isPending ? "Adding..." : "Add"}
              </Button>
            </div>
          </div>
          <div className="space-y-3">
            <Input placeholder="Unit ID" value={addValues.unitId} onChange={(e) => setAddValues((v) => ({ ...v, unitId: e.target.value }))} className="w-full" data-testid="input-add-cabin-unitid" />
            <Input placeholder="Property Name" value={addValues.name} onChange={(e) => setAddValues((v) => ({ ...v, name: e.target.value }))} className="w-full" data-testid="input-add-cabin-name" />
            <Input placeholder="Property Address" value={addValues.address} onChange={(e) => setAddValues((v) => ({ ...v, address: e.target.value }))} className="w-full" data-testid="input-add-cabin-address" />
            <Select value={addValues.type} onValueChange={(val) => setAddValues((v) => ({ ...v, type: val }))}>
              <SelectTrigger className="w-full" data-testid="select-add-cabin-type"><SelectValue placeholder="Type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="City">City</SelectItem>
                <SelectItem value="County">County</SelectItem>
              </SelectContent>
            </Select>
            <Input placeholder="Snow Notes (optional)" value={addValues.snowNotes} onChange={(e) => setAddValues((v) => ({ ...v, snowNotes: e.target.value }))} className="w-full" data-testid="input-add-cabin-snownotes" />
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId !== null} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Cabin?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently remove this cabin.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)} data-testid="button-confirm-delete-cabin">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

const DAY_OPTIONS = [
  { value: "monday", label: "Monday" },
  { value: "tuesday", label: "Tuesday" },
  { value: "wednesday", label: "Wednesday" },
  { value: "thursday", label: "Thursday" },
  { value: "friday", label: "Friday" },
  { value: "saturday", label: "Saturday" },
  { value: "sunday", label: "Sunday" },
];

const MONTH_OPTIONS = [
  { value: "1", label: "January" },
  { value: "2", label: "February" },
  { value: "3", label: "March" },
  { value: "4", label: "April" },
  { value: "5", label: "May" },
  { value: "6", label: "June" },
  { value: "7", label: "July" },
  { value: "8", label: "August" },
  { value: "9", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

const WEEK_OPTIONS = [
  { value: "1", label: "1st" },
  { value: "2", label: "2nd" },
  { value: "3", label: "3rd" },
  { value: "4", label: "4th" },
  { value: "5", label: "Last" },
];

function RecurrencePatternBuilder({
  pattern,
  onChange,
  testIdPrefix,
}: {
  pattern: RecurrencePattern;
  onChange: (p: RecurrencePattern) => void;
  testIdPrefix: string;
}) {
  const [monthlyMode, setMonthlyMode] = useState<"day" | "weekday">(
    pattern.weekOfMonth && pattern.dayOfWeek ? "weekday" : "day"
  );

  const handleTypeChange = (type: RecurrencePattern["type"]) => {
    const base: RecurrencePattern = { type, interval: pattern.interval || 1 };
    if (type === "weekly") {
      base.dayOfWeek = "monday";
    } else if (type === "monthly") {
      base.dayOfMonth = 1;
    } else if (type === "yearly") {
      base.monthOfYear = 1;
      base.dayOfMonth = 1;
    }
    onChange(base);
    if (type === "monthly") setMonthlyMode("day");
  };

  const handleMonthlyModeChange = (mode: "day" | "weekday") => {
    setMonthlyMode(mode);
    if (mode === "day") {
      onChange({ type: "monthly", interval: pattern.interval, dayOfMonth: pattern.dayOfMonth || 1 });
    } else {
      onChange({ type: "monthly", interval: pattern.interval, weekOfMonth: 1, dayOfWeek: "monday" });
    }
  };

  const intervalLabel = pattern.type === "daily" ? "days" : pattern.type === "weekly" ? "weeks" : pattern.type === "monthly" ? "months" : "years";

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <Label className="text-xs text-muted-foreground shrink-0">Type</Label>
        <Select value={pattern.type} onValueChange={(v) => handleTypeChange(v as RecurrencePattern["type"])}>
          <SelectTrigger className="w-32" data-testid={`${testIdPrefix}-type`}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="daily">Daily</SelectItem>
            <SelectItem value="weekly">Weekly</SelectItem>
            <SelectItem value="monthly">Monthly</SelectItem>
            <SelectItem value="yearly">Yearly</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <Label className="text-xs text-muted-foreground shrink-0">Every</Label>
        <Input
          type="number"
          min={1}
          value={pattern.interval}
          onChange={(e) => onChange({ ...pattern, interval: Math.max(1, parseInt(e.target.value) || 1) })}
          className="w-20"
          data-testid={`${testIdPrefix}-interval`}
        />
        <span className="text-xs text-muted-foreground">{intervalLabel}</span>
      </div>

      {pattern.type === "weekly" && (
        <div className="flex items-center gap-2 flex-wrap">
          <Label className="text-xs text-muted-foreground shrink-0">On</Label>
          <Select value={pattern.dayOfWeek || "monday"} onValueChange={(v) => onChange({ ...pattern, dayOfWeek: v })}>
            <SelectTrigger className="w-36" data-testid={`${testIdPrefix}-day-of-week`}><SelectValue /></SelectTrigger>
            <SelectContent>
              {DAY_OPTIONS.map((d) => (
                <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {pattern.type === "monthly" && (
        <>
          <div className="flex items-center gap-2 flex-wrap">
            <Label className="text-xs text-muted-foreground shrink-0">By</Label>
            <Select value={monthlyMode} onValueChange={(v) => handleMonthlyModeChange(v as "day" | "weekday")}>
              <SelectTrigger className="w-44" data-testid={`${testIdPrefix}-monthly-mode`}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="day">Day of month</SelectItem>
                <SelectItem value="weekday">Weekday of month</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {monthlyMode === "day" ? (
            <div className="flex items-center gap-2 flex-wrap">
              <Label className="text-xs text-muted-foreground shrink-0">Day</Label>
              <Input
                type="number"
                min={1}
                max={31}
                value={pattern.dayOfMonth || 1}
                onChange={(e) => onChange({ ...pattern, dayOfMonth: Math.min(31, Math.max(1, parseInt(e.target.value) || 1)), weekOfMonth: undefined, dayOfWeek: undefined })}
                className="w-20"
                data-testid={`${testIdPrefix}-day-of-month`}
              />
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              <Select value={String(pattern.weekOfMonth || 1)} onValueChange={(v) => onChange({ ...pattern, weekOfMonth: parseInt(v), dayOfMonth: undefined })}>
                <SelectTrigger className="w-24" data-testid={`${testIdPrefix}-week-of-month`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {WEEK_OPTIONS.map((w) => (
                    <SelectItem key={w.value} value={w.value}>{w.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={pattern.dayOfWeek || "monday"} onValueChange={(v) => onChange({ ...pattern, dayOfWeek: v, dayOfMonth: undefined })}>
                <SelectTrigger className="w-36" data-testid={`${testIdPrefix}-weekday`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DAY_OPTIONS.map((d) => (
                    <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </>
      )}

      {pattern.type === "yearly" && (
        <div className="flex items-center gap-2 flex-wrap">
          <Label className="text-xs text-muted-foreground shrink-0">On</Label>
          <Select value={String(pattern.monthOfYear || 1)} onValueChange={(v) => onChange({ ...pattern, monthOfYear: parseInt(v) })}>
            <SelectTrigger className="w-36" data-testid={`${testIdPrefix}-month`}><SelectValue /></SelectTrigger>
            <SelectContent>
              {MONTH_OPTIONS.map((m) => (
                <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            type="number"
            min={1}
            max={31}
            value={pattern.dayOfMonth || 1}
            onChange={(e) => onChange({ ...pattern, dayOfMonth: Math.min(31, Math.max(1, parseInt(e.target.value) || 1)) })}
            className="w-20"
            data-testid={`${testIdPrefix}-day-of-month`}
          />
        </div>
      )}

      <div className="text-xs text-muted-foreground italic" data-testid={`${testIdPrefix}-description`}>
        {describePattern(pattern)}
      </div>
    </div>
  );
}

function getPatternFromTask(item: RecurringTask): RecurrencePattern {
  return parseRecurrencePattern(item.recurrencePattern, item.recurrDays) || defaultPattern();
}

function SchedulePopover({ item, onSaved }: { item: RecurringTask; onSaved: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [pattern, setPattern] = useState<RecurrencePattern>(defaultPattern());

  useEffect(() => {
    if (open) {
      setPattern(getPatternFromTask(item));
    }
  }, [open, item]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("PATCH", `/api/validation/recurring-tasks/${item.id}`, {
        name: item.name,
        notes: item.notes,
        recurrencePattern: patternToJson(pattern),
        recurrDays: pattern.type === "daily" ? pattern.interval : null,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/validation/recurring-tasks"] });
      toast({ title: "Schedule updated" });
      setOpen(false);
      onSaved();
    },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="icon" variant="ghost" data-testid={`button-schedule-recurring-task-${item.id}`} title="Edit Schedule">
          <Calendar className="w-3.5 h-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-4" align="end" data-testid={`schedule-popover-${item.id}`}>
        <div className="space-y-3">
          <h4 className="text-sm font-semibold">Edit Schedule</h4>
          <RecurrencePatternBuilder
            pattern={pattern}
            onChange={setPattern}
            testIdPrefix={`schedule-popover-${item.id}`}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} data-testid={`button-save-schedule-${item.id}`}>
              {saveMutation.isPending ? "Saving..." : "Save"}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function RecurringTasksTable() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [editValues, setEditValues] = useState<{ name: string; notes: string; pattern: RecurrencePattern; startDate: string }>({ name: "", notes: "", pattern: defaultPattern(), startDate: "" });
  const [addOpen, setAddOpen] = useState(false);
  const [addValues, setAddValues] = useState<{ name: string; notes: string; pattern: RecurrencePattern; startDate: string }>({ name: "", notes: "", pattern: defaultPattern(), startDate: "" });
  const [taskSearch, setTaskSearch] = useState("");

  const { data: rawItems = [], isLoading } = useQuery<RecurringTask[]>({ queryKey: ["/api/validation/recurring-tasks"] });
  const items = useMemo(() => {
    const sorted = [...rawItems].sort((a, b) => a.name.localeCompare(b.name));
    if (!taskSearch.trim()) return sorted;
    const q = taskSearch.toLowerCase();
    return sorted.filter((t) => t.name.toLowerCase().includes(q) || (t.notes && t.notes.toLowerCase().includes(q)));
  }, [rawItems, taskSearch]);

  const createMutation = useMutation({
    mutationFn: (values: { name: string; notes: string; pattern: RecurrencePattern; startDate: string }) =>
      apiRequest("POST", "/api/validation/recurring-tasks", {
        name: values.name,
        notes: values.notes,
        recurrencePattern: patternToJson(values.pattern),
        recurrDays: values.pattern.type === "daily" ? values.pattern.interval : null,
        startDate: values.startDate || null,
      }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/validation/recurring-tasks"] }); setAddOpen(false); setAddValues({ name: "", notes: "", pattern: defaultPattern(), startDate: "" }); toast({ title: "Recurring task added" }); },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, values }: { id: number; values: { name: string; notes: string; pattern: RecurrencePattern; startDate: string } }) =>
      apiRequest("PATCH", `/api/validation/recurring-tasks/${id}`, {
        name: values.name,
        notes: values.notes,
        recurrencePattern: patternToJson(values.pattern),
        recurrDays: values.pattern.type === "daily" ? values.pattern.interval : null,
        startDate: values.startDate || null,
      }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/validation/recurring-tasks"] }); setEditId(null); toast({ title: "Recurring task updated" }); },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/validation/recurring-tasks/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/validation/recurring-tasks"] }); setDeleteId(null); toast({ title: "Recurring task deleted" }); },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  if (isLoading) return <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;

  return (
    <>
      <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
        <h3 className="text-lg font-semibold" data-testid="text-validation-recurring-tasks">Recurring Tasks <span className="text-sm font-normal text-muted-foreground">({items.length})</span></h3>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              value={taskSearch}
              onChange={(e) => setTaskSearch(e.target.value)}
              placeholder="Search tasks..."
              className="pl-8 h-8 w-48 text-sm"
              data-testid="input-search-recurring-tasks"
            />
          </div>
          <Button onClick={() => setAddOpen(true)} className="bg-[#9a7352] text-white" data-testid="button-add-recurring-tasks">
            <Plus className="w-4 h-4 mr-2" /> Add New
          </Button>
        </div>
      </div>

      {isMobile ? (
        <div className="space-y-2">
          {items.map((item) => {
            const pat = getPatternFromTask(item);
            return (
              <Card key={item.id} data-testid={`row-recurring-task-${item.id}`}>
                <CardContent className="p-3">
                  {editId === item.id ? (
                    <div className="space-y-2">
                      <div>
                        <Label className="text-xs text-muted-foreground">Task Name</Label>
                        <Input value={editValues.name} onChange={(e) => setEditValues((v) => ({ ...v, name: e.target.value }))} className="w-full text-sm" data-testid="input-edit-recurring-task-name" autoFocus />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground">Notes</Label>
                        <Input value={editValues.notes} onChange={(e) => setEditValues((v) => ({ ...v, notes: e.target.value }))} className="w-full text-sm" data-testid="input-edit-recurring-task-notes" />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground">Starting Date</Label>
                        <Input type="date" value={editValues.startDate} onChange={(e) => setEditValues((v) => ({ ...v, startDate: e.target.value }))} className="w-full text-sm" data-testid="input-edit-recurring-task-startdate" />
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <Button size="sm" onClick={() => updateMutation.mutate({ id: item.id, values: editValues })} disabled={updateMutation.isPending} data-testid="button-save-recurring-task">Save</Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditId(null)}>Cancel</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-sm font-medium">{item.name}</div>
                        {item.notes && <div className="text-xs text-muted-foreground truncate">{item.notes}</div>}
                        <div className="text-xs text-muted-foreground" data-testid={`text-frequency-${item.id}`}>{describePattern(pat)}</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <SchedulePopover item={item} onSaved={() => setEditId(null)} />
                        <Button size="icon" variant="ghost" onClick={() => { setEditId(item.id); setEditValues({ name: item.name, notes: item.notes || "", pattern: getPatternFromTask(item), startDate: item.startDate || "" }); }} data-testid={`button-edit-recurring-task-${item.id}`}><Pencil className="w-3.5 h-3.5" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => setDeleteId(item.id)} data-testid={`button-delete-recurring-task-${item.id}`}><Trash2 className="w-3.5 h-3.5" /></Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
          {items.length === 0 && <p className="text-center text-sm text-muted-foreground py-8">No recurring tasks yet. Click "Add New" to create one.</p>}
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">Recurring Task</TableHead>
              <TableHead className="text-xs">Notes</TableHead>
              <TableHead className="w-32 text-xs">Starting Date</TableHead>
              <TableHead className="w-48 text-xs">Frequency</TableHead>
              <TableHead className="w-28 text-right text-xs">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => {
              const pat = getPatternFromTask(item);
              return (
                <TableRow key={item.id} data-testid={`row-recurring-task-${item.id}`}>
                  <TableCell className="text-xs py-1.5">
                    {editId === item.id ? (
                      <Input value={editValues.name} onChange={(e) => setEditValues((v) => ({ ...v, name: e.target.value }))} className="text-xs h-8" data-testid="input-edit-recurring-task-name" autoFocus />
                    ) : <span>{item.name}</span>}
                  </TableCell>
                  <TableCell className="text-xs py-1.5">
                    {editId === item.id ? (
                      <Input value={editValues.notes} onChange={(e) => setEditValues((v) => ({ ...v, notes: e.target.value }))} className="text-xs h-8" data-testid="input-edit-recurring-task-notes" />
                    ) : <span className="text-muted-foreground">{item.notes || "—"}</span>}
                  </TableCell>
                  <TableCell className="text-xs py-1.5">
                    {editId === item.id ? (
                      <Input type="date" value={editValues.startDate} onChange={(e) => setEditValues((v) => ({ ...v, startDate: e.target.value }))} className="text-xs h-8" data-testid="input-edit-recurring-task-startdate" />
                    ) : <span className="text-muted-foreground">{item.startDate ? new Date(item.startDate).toLocaleDateString() : "—"}</span>}
                  </TableCell>
                  <TableCell className="text-xs py-1.5">
                    <span data-testid={`text-frequency-${item.id}`}>{describePattern(pat)}</span>
                  </TableCell>
                  <TableCell className="text-right py-1.5">
                    {editId === item.id ? (
                      <div className="flex items-center justify-end gap-1">
                        <Button size="sm" onClick={() => updateMutation.mutate({ id: item.id, values: editValues })} disabled={updateMutation.isPending} data-testid="button-save-recurring-task">Save</Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditId(null)}>Cancel</Button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-end gap-1">
                        <SchedulePopover item={item} onSaved={() => setEditId(null)} />
                        <Button size="icon" variant="ghost" onClick={() => { setEditId(item.id); setEditValues({ name: item.name, notes: item.notes || "", pattern: getPatternFromTask(item), startDate: item.startDate || "" }); }} data-testid={`button-edit-recurring-task-${item.id}`}><Pencil className="w-3.5 h-3.5" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => setDeleteId(item.id)} data-testid={`button-delete-recurring-task-${item.id}`}><Trash2 className="w-3.5 h-3.5" /></Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
            {items.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-xs text-muted-foreground py-8">No recurring tasks yet. Click "Add New" to create one.</TableCell></TableRow>}
          </TableBody>
        </Table>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md">
          <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
            <DialogHeader className="p-0"><DialogTitle>Add Recurring Task</DialogTitle></DialogHeader>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button onClick={() => addValues.name.trim() && createMutation.mutate(addValues)} disabled={createMutation.isPending || !addValues.name.trim()} data-testid="button-confirm-add-recurring-task">
                {createMutation.isPending ? "Adding..." : "Add"}
              </Button>
            </div>
          </div>
          <div className="space-y-3">
            <div>
              <Label>Task Name</Label>
              <Input placeholder="e.g. HVAC Filter Change" value={addValues.name} onChange={(e) => setAddValues((v) => ({ ...v, name: e.target.value }))} className="w-full" data-testid="input-add-recurring-task-name" />
            </div>
            <div>
              <Label>Notes</Label>
              <Input placeholder="Optional notes" value={addValues.notes} onChange={(e) => setAddValues((v) => ({ ...v, notes: e.target.value }))} className="w-full" data-testid="input-add-recurring-task-notes" />
            </div>
            <div>
              <Label>Starting Date</Label>
              <Input type="date" value={addValues.startDate} onChange={(e) => setAddValues((v) => ({ ...v, startDate: e.target.value }))} className="w-full" data-testid="input-add-recurring-task-startdate" />
            </div>
            <div>
              <Label>Schedule</Label>
              <RecurrencePatternBuilder
                pattern={addValues.pattern}
                onChange={(p) => setAddValues((v) => ({ ...v, pattern: p }))}
                testIdPrefix="add-recurring-task-pattern"
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId !== null} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Recurring Task?</AlertDialogTitle>
            <AlertDialogDescription>This will remove this task template. Existing recurring maintenance items referencing this task will not be deleted.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)} data-testid="button-confirm-delete-recurring-task">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export default function DataValidationPage() {
  const [activeTab, setActiveTab] = useState<TabKey>("cabins");

  return (
    <div className="p-4 md:p-6 space-y-4 overflow-x-hidden">
      <div className="flex items-center gap-2 mb-2">
        <Database className="h-6 w-6 text-[#9a7352] shrink-0" />
        <h1 className="text-xl md:text-2xl font-bold" data-testid="text-page-heading">Data Validation</h1>
      </div>

      <div className="flex gap-2 mb-4 overflow-x-auto pb-1 -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap md:overflow-x-visible">
        {TABS.map((tab) => (
          <Button
            key={tab.key}
            variant={activeTab === tab.key ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveTab(tab.key)}
            className={`shrink-0 ${activeTab === tab.key ? "bg-[#9a7352] text-white" : ""}`}
            data-testid={`button-tab-${tab.key}`}
          >
            <tab.icon className="w-4 h-4 mr-1" />
            <span className="whitespace-nowrap">{tab.label}</span>
          </Button>
        ))}
      </div>

      <Card>
        <CardContent className="pt-6 px-3 md:px-6">
          {activeTab === "cabins" && <CabinsTable />}
          {activeTab === "recurringTasks" && <RecurringTasksTable />}
          {activeTab === "people" && <SimpleValidationTable apiPath="/api/validation/people" queryKey="/api/validation/people" title="Person" />}
          {activeTab === "priorities" && <SimpleValidationTable apiPath="/api/validation/priorities" queryKey="/api/validation/priorities" title="Priority" />}
          {activeTab === "maintStatuses" && <SimpleValidationTable apiPath="/api/validation/maint-statuses" queryKey="/api/validation/maint-statuses" title="Maintenance Status" />}
          {activeTab === "recurringStatuses" && <SimpleValidationTable apiPath="/api/validation/recurring-statuses" queryKey="/api/validation/recurring-statuses" title="Recurring Task Status" />}
        </CardContent>
      </Card>
    </div>
  );
}
