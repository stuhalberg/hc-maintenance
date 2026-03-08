import { useEffect, useState, useRef, useCallback } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import {
  Form, FormControl, FormField, FormItem, FormLabel, FormMessage,
} from "@/components/ui/form";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { SearchableCabinSelect } from "@/components/searchable-cabin-select";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Camera, ClipboardPaste, X, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useClipboardPaste } from "@/hooks/use-clipboard-paste";
import type { Cabin, MaintenanceLog, MaintenancePhoto, ValidationItem, OrderItem } from "@shared/schema";

const formSchema = z.object({
  cabinId: z.string().optional(),
  description: z.string().min(1, "Task is required"),
  notes: z.string().optional(),
  assigned: z.boolean().default(false),
  assignIfOccupied: z.boolean().default(false),
  assignedTo: z.string().optional(),
  priority: z.string().default("High"),
  status: z.string().default("New"),
  type: z.string().default("Non-Recurring"),
  comment: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

const ORDER_SEPARATOR = "---";

function orderItemsToNotes(items: OrderItem[]): string {
  return items.map((item) => `${item.completed ? "☑" : "☐"} ${item.name}`).join("\n");
}

function splitNotes(notes: string): { orderPart: string; userPart: string } {
  const idx = notes.indexOf(ORDER_SEPARATOR);
  if (idx === -1) return { orderPart: "", userPart: notes };
  return {
    orderPart: notes.slice(0, idx).trimEnd(),
    userPart: notes.slice(idx + ORDER_SEPARATOR.length).trimStart(),
  };
}

function combineNotes(orderPart: string, userPart: string): string {
  if (!orderPart && !userPart) return "";
  if (!orderPart) return userPart;
  if (!userPart) return `${orderPart}\n${ORDER_SEPARATOR}\n`;
  return `${orderPart}\n${ORDER_SEPARATOR}\n${userPart}`;
}

interface MaintenanceFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editItem?: MaintenanceLog | null;
}

export function MaintenanceFormDialog({ open, onOpenChange, editItem }: MaintenanceFormDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [newItemName, setNewItemName] = useState("");
  const [selectedCabins, setSelectedCabins] = useState<string[]>([]);
  const [additionalTasks, setAdditionalTasks] = useState<string[]>([]);

  const { data: cabins } = useQuery<Cabin[]>({ queryKey: ["/api/cabins"] });
  const { data: existingPhotos = [] } = useQuery<MaintenancePhoto[]>({
    queryKey: ["/api/maintenance-logs", editItem?.id, "photos"],
    enabled: !!editItem && open,
  });

  const deletePhotoMutation = useMutation({
    mutationFn: (photoId: number) => apiRequest("DELETE", `/api/photos/${photoId}`),
    onSuccess: () => {
      if (editItem) {
        queryClient.invalidateQueries({ queryKey: ["/api/maintenance-logs", editItem.id, "photos"] });
        queryClient.invalidateQueries({ queryKey: ["/api/maintenance-photos/counts"] });
      }
      toast({ title: "Photo deleted" });
    },
  });
  const { data: people = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/people"] });
  const { data: priorities = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/priorities"] });
  const { data: maintStatuses = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/maint-statuses"] });

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      cabinId: "",
      description: "",
      notes: "",
      assigned: false,
      assignIfOccupied: false,
      assignedTo: "Josh",
      priority: "High",
      status: "New",
      type: "Non-Recurring",
      comment: "",
    },
  });

  const watchedStatus = form.watch("status");
  const isOrderStatus = watchedStatus === "Need to Order" || watchedStatus === "Ordered";

  useEffect(() => {
    if (isOrderStatus) {
      const currentNotes = form.getValues("notes") || "";
      const { userPart } = splitNotes(currentNotes);
      const newOrderPart = orderItems.length > 0 ? orderItemsToNotes(orderItems) : "";
      form.setValue("notes", combineNotes(newOrderPart, userPart));
    }
  }, [orderItems, isOrderStatus]);

  useEffect(() => {
    if (open) {
      setFiles([]);
      setPreviews([]);
      setNewItemName("");
      setAdditionalTasks([]);
      if (editItem) {
        setSelectedCabins([]);
        form.reset({
          cabinId: editItem.cabinId || "",
          description: editItem.description || "",
          notes: editItem.notes || "",
          assigned: !!editItem.assigned,
          assignIfOccupied: !!editItem.assignIfOccupied,
          assignedTo: editItem.assignedTo || "Josh",
          priority: editItem.priority || "High",
          status: editItem.status || "New",
          type: editItem.type || "Non-Recurring",
          comment: editItem.comment || "",
        });
        setOrderItems(Array.isArray(editItem.orderItems) ? (editItem.orderItems as OrderItem[]) : []);
      } else {
        setSelectedCabins([]);
        form.reset({
          cabinId: "",
          description: "",
          notes: "",
          assigned: false,
          assignIfOccupied: false,
          assignedTo: "Josh",
          priority: "High",
          status: "New",
          type: "Non-Recurring",
          comment: "",
        });
        setOrderItems([]);
      }
    }
  }, [open, editItem]);

  useEffect(() => {
    return () => {
      previews.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [previews]);

  const addFiles = useCallback((newFiles: File[]) => {
    setFiles((prev) => [...prev, ...newFiles]);
    const newPreviews = newFiles.map((f) => URL.createObjectURL(f));
    setPreviews((prev) => [...prev, ...newPreviews]);
  }, []);

  const handleFiles = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      addFiles(Array.from(e.target.files));
    }
    if (fileRef.current) fileRef.current.value = "";
  }, [addFiles]);

  useClipboardPaste(addFiles, open);

  const removeFile = useCallback((index: number) => {
    setFiles((prev) => prev.filter((_, j) => j !== index));
    setPreviews((prev) => {
      URL.revokeObjectURL(prev[index]);
      return prev.filter((_, j) => j !== index);
    });
  }, []);

  const addOrderItem = useCallback(() => {
    const name = newItemName.trim();
    if (!name) return;
    setOrderItems((prev) => [...prev, { name, completed: false }]);
    setNewItemName("");
  }, [newItemName]);

  const toggleOrderItem = useCallback((index: number) => {
    setOrderItems((prev) => prev.map((item, i) => i === index ? { ...item, completed: !item.completed } : item));
  }, []);

  const removeOrderItem = useCallback((index: number) => {
    setOrderItems((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const addTaskField = useCallback(() => {
    setAdditionalTasks((prev) => [...prev, ""]);
  }, []);

  const updateAdditionalTask = useCallback((index: number, value: string) => {
    setAdditionalTasks((prev) => prev.map((t, i) => i === index ? value : t));
  }, []);

  const removeAdditionalTask = useCallback((index: number) => {
    setAdditionalTasks((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const mutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const logDate = editItem?.logDate || new Date().toLocaleString("sv-SE", { timeZone: "America/New_York" }).replace(" ", "T");
      const oItems = (values.status === "Need to Order" || values.status === "Ordered") ? orderItems : null;

      if (editItem) {
        const cabin = cabins?.find((c) => c.unitId === values.cabinId);
        const data: any = {
          ...values,
          cabinName: cabin?.name || "",
          logDate,
          orderItems: oItems,
        };
        const response = await apiRequest("PATCH", `/api/maintenance-logs/${editItem.id}`, data);
        const result = await response.json();
        if (files.length > 0 && editItem.id) {
          const formData = new FormData();
          files.forEach((f) => formData.append("photos", f));
          await fetch(`/api/maintenance-logs/${editItem.id}/photos`, { method: "POST", body: formData, credentials: "include" });
        }
        return { count: 1 };
      }

      const cabinIds = selectedCabins.length > 0 ? selectedCabins : (values.cabinId ? [values.cabinId] : []);
      if (cabinIds.length === 0) {
        throw new Error("Please select at least one cabin");
      }

      const allDescriptions = [values.description, ...additionalTasks.filter((t) => t.trim())];
      if (allDescriptions.length === 0) {
        throw new Error("Please enter at least one task description");
      }

      const createdIds: number[] = [];
      for (const cabinId of cabinIds) {
        const cabin = cabins?.find((c) => c.unitId === cabinId);
        for (const desc of allDescriptions) {
          const data: any = {
            ...values,
            cabinId,
            description: desc,
            cabinName: cabin?.name || "",
            logDate,
            orderItems: oItems,
          };
          const response = await apiRequest("POST", "/api/maintenance-logs", data);
          const result = await response.json();
          if (result?.id) createdIds.push(result.id);
        }
      }

      if (files.length > 0) {
        for (const logId of createdIds) {
          const formData = new FormData();
          files.forEach((f) => formData.append("photos", f));
          await fetch(`/api/maintenance-logs/${logId}/photos`, { method: "POST", body: formData, credentials: "include" });
        }
      }

      return { count: createdIds.length };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/maintenance-logs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/weekly-tasks"] });
      const count = result?.count || 1;
      toast({ title: editItem ? "Item updated" : `Created ${count} task${count !== 1 ? "s" : ""}` });
      form.reset();
      setFiles([]);
      setPreviews([]);
      setOrderItems([]);
      setSelectedCabins([]);
      setAdditionalTasks([]);
      onOpenChange(false);
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const handleSubmit = (values: FormValues) => {
    if (!editItem && selectedCabins.length === 0 && !values.cabinId) {
      form.setError("cabinId", { message: "Please select at least one cabin" });
      return;
    }
    mutation.mutate(values);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50" data-testid="maintenance-form-dialog">
      <div className="fixed inset-0 bg-black/80" onClick={() => onOpenChange(false)} />
      <div className="fixed inset-0 z-50 border bg-background pt-14 px-4 pb-4 shadow-lg overflow-y-auto md:inset-auto md:left-[50%] md:top-[50%] md:w-full md:max-w-lg md:translate-x-[-50%] md:translate-y-[-50%] md:p-6 md:rounded-lg md:max-h-[90vh] md:pt-6">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-lg font-semibold leading-none tracking-tight">{editItem ? "Edit Maintenance Item" : "New Maintenance Item"}</h2>
              <div className="flex items-center gap-3">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} data-testid="button-cancel">Cancel</Button>
                <Button type="submit" disabled={mutation.isPending} data-testid="button-submit">
                  {mutation.isPending ? "Saving..." : editItem ? "Update" : "Create"}
                </Button>
              </div>
            </div>
            <FormField control={form.control} name="cabinId" render={({ field }) => (
              <FormItem>
                <FormLabel>{editItem ? "Cabin" : "Cabin(s)"}</FormLabel>
                <FormControl>
                  {editItem ? (
                    <SearchableCabinSelect
                      cabins={cabins || []}
                      value={field.value || ""}
                      onChange={field.onChange}
                      disabled={true}
                      placeholder="Select a cabin..."
                      testId="select-cabin"
                    />
                  ) : (
                    <SearchableCabinSelect
                      cabins={cabins || []}
                      value=""
                      onChange={(val) => {
                        if (!selectedCabins.includes(val)) {
                          setSelectedCabins([...selectedCabins, val]);
                        }
                        field.onChange(val);
                      }}
                      multi={true}
                      selectedCabins={selectedCabins}
                      onMultiChange={(ids) => {
                        setSelectedCabins(ids);
                        field.onChange(ids[0] || "");
                      }}
                      placeholder="Search & select cabins..."
                      testId="select-cabin"
                    />
                  )}
                </FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="description" render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between">
                  <FormLabel>{editItem ? "Task" : "Task(s)"}</FormLabel>
                  <div className="flex items-center gap-2">
                    {!editItem && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={addTaskField}
                        className="h-6 px-1.5 text-muted-foreground hover:text-foreground"
                        data-testid="button-add-task"
                      >
                        <Plus className="w-3.5 h-3.5 mr-0.5" /> Add Task
                      </Button>
                    )}
                    <FormField control={form.control} name="assigned" render={({ field: assignedField }) => (
                      <FormItem className="flex items-center gap-1.5 space-y-0">
                        <FormControl>
                          <Checkbox
                            checked={assignedField.value}
                            onCheckedChange={assignedField.onChange}
                            data-testid="checkbox-assigned"
                          />
                        </FormControl>
                        <FormLabel className="text-sm font-normal cursor-pointer">Assigned</FormLabel>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="assignIfOccupied" render={({ field: occupiedField }) => (
                      <FormItem className="flex items-center gap-1.5 space-y-0">
                        <FormControl>
                          <Checkbox
                            checked={occupiedField.value}
                            onCheckedChange={occupiedField.onChange}
                            data-testid="checkbox-assign-if-occupied"
                          />
                        </FormControl>
                        <FormLabel className="text-sm font-normal cursor-pointer">Assign if Occupied</FormLabel>
                      </FormItem>
                    )} />
                  </div>
                </div>
                <FormControl><Textarea {...field} className="resize-none" rows={3} data-testid="input-description" placeholder="Enter task description..." /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            {!editItem && additionalTasks.map((task, index) => (
              <div key={index} className="flex gap-2 items-start" data-testid={`additional-task-${index}`}>
                <Textarea
                  value={task}
                  onChange={(e) => updateAdditionalTask(index, e.target.value)}
                  className="resize-none flex-1"
                  rows={3}
                  placeholder={`Task ${index + 2} description...`}
                  data-testid={`input-additional-task-${index}`}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => removeAdditionalTask(index)}
                  className="h-8 px-2 text-muted-foreground hover:text-destructive mt-0.5"
                  data-testid={`button-remove-task-${index}`}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            ))}
            <FormField control={form.control} name="notes" render={({ field }) => (
              <FormItem>
                <FormLabel>Notes</FormLabel>
                <FormControl>
                  <Textarea
                    {...field}
                    className="resize-none"
                    rows={3}
                    data-testid="input-notes"
                    placeholder={isOrderStatus ? "Order items appear above the --- line. Add your notes below it." : ""}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <div className="grid grid-cols-3 gap-3">
              <FormField control={form.control} name="assignedTo" render={({ field }) => (
                <FormItem>
                  <FormLabel>Person</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl><SelectTrigger data-testid="select-assigned"><SelectValue placeholder="Assign to..." /></SelectTrigger></FormControl>
                    <SelectContent>
                      {people.map((person) => (
                        <SelectItem key={person.id} value={person.name}>{person.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="priority" render={({ field }) => (
                <FormItem>
                  <FormLabel>Priority</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl><SelectTrigger data-testid="select-priority"><SelectValue placeholder="Priority" /></SelectTrigger></FormControl>
                    <SelectContent>
                      {priorities.map((p) => (
                        <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="status" render={({ field }) => (
                <FormItem>
                  <FormLabel>Status</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl><SelectTrigger data-testid="select-status"><SelectValue placeholder="Status" /></SelectTrigger></FormControl>
                    <SelectContent>
                      {maintStatuses.map((s) => (
                        <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
            </div>
            {isOrderStatus && (
              <div className="border rounded-md p-3 space-y-3 bg-purple-50/50" data-testid="order-items-section">
                <Label className="text-sm font-medium">Order Items</Label>
                <div className="flex gap-2">
                  <Input
                    value={newItemName}
                    onChange={(e) => setNewItemName(e.target.value)}
                    placeholder="Add an item to order..."
                    className="text-sm h-8"
                    data-testid="input-order-item"
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addOrderItem(); } }}
                  />
                  <Button type="button" size="sm" variant="outline" onClick={addOrderItem} disabled={!newItemName.trim()} data-testid="button-add-order-item" className="h-8 px-2">
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
                {orderItems.length > 0 && (
                  <div className="space-y-1">
                    {orderItems.map((item, i) => (
                      <div key={i} className="flex items-center gap-2 py-1 px-2 rounded hover:bg-purple-100/50 group" data-testid={`order-item-${i}`}>
                        <Checkbox
                          checked={item.completed}
                          onCheckedChange={() => toggleOrderItem(i)}
                          data-testid={`checkbox-order-item-${i}`}
                        />
                        <span className={`text-sm flex-1 ${item.completed ? "line-through text-muted-foreground" : ""}`}>{item.name}</span>
                        <button
                          type="button"
                          onClick={() => removeOrderItem(i)}
                          className="opacity-0 group-hover:opacity-100 text-red-500 hover:text-red-700 transition-opacity"
                          data-testid={`button-delete-order-item-${i}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <p className="text-[10px] text-muted-foreground mt-1">
                      {orderItems.filter((i) => i.completed).length}/{orderItems.length} items completed
                    </p>
                  </div>
                )}
              </div>
            )}
            <FormField control={form.control} name="comment" render={({ field }) => (
              <FormItem>
                <FormLabel>Comment</FormLabel>
                <FormControl><Textarea {...field} rows={1} data-testid="input-comment" /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <div>
              <Label>Photos</Label>
              <div className="flex items-center gap-2 mt-1">
                <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()} data-testid="button-upload-photos">
                  <Camera className="w-4 h-4 mr-1" /> Upload Photo(s)
                </Button>
                <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={handleFiles} />
                {files.length > 0 && <span className="text-xs text-muted-foreground">{files.length} file(s) selected</span>}
              </div>
              <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1">
                <ClipboardPaste className="w-3 h-3" /> You can also paste images from your clipboard (Ctrl+V / Cmd+V)
              </p>
              {editItem && existingPhotos.length > 0 && (
                <div className="flex gap-2 mt-2 flex-wrap">
                  {existingPhotos.map((photo) => (
                    <div key={photo.id} className="relative group" data-testid={`existing-photo-${photo.id}`}>
                      <img src={photo.url} alt="" className="w-16 h-16 object-cover rounded border" />
                      <button
                        type="button"
                        onClick={() => deletePhotoMutation.mutate(photo.id)}
                        disabled={deletePhotoMutation.isPending}
                        className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs"
                        data-testid={`button-delete-photo-${photo.id}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {previews.length > 0 && (
                <div className="flex gap-2 mt-2 flex-wrap">
                  {previews.map((url, i) => (
                    <div key={i} className="relative group">
                      <img src={url} alt="" className="w-16 h-16 object-cover rounded border" />
                      <button type="button" onClick={() => removeFile(i)} className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-xs opacity-0 group-hover:opacity-100 transition-opacity">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {!editItem && (selectedCabins.length > 1 || additionalTasks.filter(t => t.trim()).length > 0) && (
              <div className="bg-blue-50 border border-blue-200 rounded-md px-3 py-2 text-xs text-blue-800" data-testid="multi-create-summary">
                This will create{" "}
                <strong>
                  {Math.max(selectedCabins.length, 1) * (1 + additionalTasks.filter(t => t.trim()).length)}
                </strong>{" "}
                task{Math.max(selectedCabins.length, 1) * (1 + additionalTasks.filter(t => t.trim()).length) !== 1 ? "s" : ""}
                {selectedCabins.length > 1 && ` across ${selectedCabins.length} cabins`}
                {additionalTasks.filter(t => t.trim()).length > 0 && ` with ${1 + additionalTasks.filter(t => t.trim()).length} task descriptions`}
              </div>
            )}
          </form>
        </Form>
      </div>
    </div>
  );
}
