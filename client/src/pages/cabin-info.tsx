import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { ArrowDown, ArrowUp, ArrowUpDown, Building2, Home, LayoutGrid, List, Search, Pencil, X, Check, Settings, Plus, ChevronDown, ChevronRight, ToggleLeft, ToggleRight, GripVertical } from "lucide-react";
import type { CabinInfo } from "@shared/schema";

function TruncatedCell({ value, maxWidth = "200px" }: { value: string; maxWidth?: string }) {
  const [showPopup, setShowPopup] = useState(false);
  const cellRef = useRef<HTMLSpanElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const display = value || "—";

  useEffect(() => {
    if (!showPopup) return;
    const handleClick = (e: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node) &&
          cellRef.current && !cellRef.current.contains(e.target as Node)) {
        setShowPopup(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [showPopup]);

  if (!value || value.length <= 30) {
    return <span>{display}</span>;
  }

  return (
    <span className="relative" ref={cellRef}>
      <span
        className="truncate block cursor-pointer hover:text-[#9a7352]"
        style={{ maxWidth }}
        onClick={() => setShowPopup(!showPopup)}
        title={value}
      >
        {display}
      </span>
      {showPopup && (
        <div
          ref={popupRef}
          className="absolute z-50 left-0 top-full mt-1 bg-background border rounded-md shadow-lg p-3 text-xs max-w-[320px] whitespace-pre-wrap break-words"
        >
          {value}
        </div>
      )}
    </span>
  );
}

type SortDir = "asc" | "desc";
type SortState = { column: string; dir: SortDir } | null;

function SortableHeader({ label, column, sort, onSort, className = "" }: {
  label: string;
  column: string;
  sort: SortState;
  onSort: (col: string) => void;
  className?: string;
}) {
  const active = sort?.column === column;
  return (
    <th
      className={`text-left px-2 py-1.5 font-semibold whitespace-nowrap cursor-pointer select-none hover:bg-muted/70 ${className}`}
      onClick={() => onSort(column)}
    >
      <span className="inline-flex items-center gap-0.5">
        {label}
        {active ? (
          sort.dir === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
        ) : (
          <ArrowUpDown className="w-2.5 h-2.5 text-muted-foreground/50" />
        )}
      </span>
    </th>
  );
}

function toggleSort(current: SortState, column: string): SortState {
  if (current?.column === column) {
    return current.dir === "asc" ? { column, dir: "desc" } : null;
  }
  return { column, dir: "asc" };
}

function smartCompare(a: string, b: string): number {
  const numA = Number(a);
  const numB = Number(b);
  if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
  return a.localeCompare(b);
}

type ViewMode = "byCabin" | "byCategory";

const VIEWS: { key: ViewMode; label: string; icon: typeof Home }[] = [
  { key: "byCabin", label: "By Cabin", icon: Home },
  { key: "byCategory", label: "By Category", icon: LayoutGrid },
];

type EditState = {
  cabinId: string;
  cabinName: string;
  category: string;
  fields: { field: string; value: string }[];
} | null;

type StructureData = Record<string, { fields: { name: string; status: string; sortOrder: number }[]; status: string }>;

function ManageStructureDialog({ onClose }: { onClose: () => void }) {
  const { toast } = useToast();
  const { data: structure, isLoading } = useQuery<StructureData>({
    queryKey: ["/api/cabin-info/structure"],
  });
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [addMode, setAddMode] = useState<"category" | "field" | null>(null);
  const [addCategory, setAddCategory] = useState("");
  const [addField, setAddField] = useState("");
  const [addFieldTarget, setAddFieldTarget] = useState("");
  const [renaming, setRenaming] = useState<{ type: "category" | "field"; category: string; field?: string } | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmToggle, setConfirmToggle] = useState<{ type: "category" | "field"; category: string; field?: string; newStatus: string } | null>(null);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/cabin-info/structure"] });
    queryClient.invalidateQueries({ queryKey: ["/api/cabin-info"] });
    queryClient.invalidateQueries({ queryKey: ["/api/cabin-info/categories"] });
  };

  const addCategoryMut = useMutation({
    mutationFn: async (data: { category: string; field: string }) => apiRequest("POST", "/api/cabin-info/category", data),
    onSuccess: () => {
      invalidate();
      setAddMode(null);
      setAddCategory("");
      setAddField("");
      toast({ title: "Category added", description: "New category and field created for all cabins." });
    },
    onError: (err: any) => toast({ title: "Error", description: err?.message || "Failed to add category", variant: "destructive" }),
  });

  const addFieldMut = useMutation({
    mutationFn: async (data: { category: string; field: string }) => apiRequest("POST", "/api/cabin-info/field", data),
    onSuccess: () => {
      invalidate();
      setAddMode(null);
      setAddField("");
      setAddFieldTarget("");
      toast({ title: "Field added", description: "New field created for all cabins." });
    },
    onError: (err: any) => toast({ title: "Error", description: err?.message || "Failed to add field", variant: "destructive" }),
  });

  const toggleStatusMut = useMutation({
    mutationFn: async (data: { type: "category" | "field"; category: string; field?: string; status: string }) => {
      if (data.type === "category") {
        return apiRequest("PATCH", "/api/cabin-info/category-status", { category: data.category, status: data.status });
      } else {
        return apiRequest("PATCH", "/api/cabin-info/field-status", { category: data.category, field: data.field, status: data.status });
      }
    },
    onSuccess: () => {
      invalidate();
      setConfirmToggle(null);
      toast({ title: "Status updated" });
    },
    onError: () => toast({ title: "Error", description: "Failed to update status", variant: "destructive" }),
  });

  const renameMut = useMutation({
    mutationFn: async (data: { type: "category" | "field"; category: string; field?: string; newName: string }) => {
      if (data.type === "category") {
        return apiRequest("PATCH", "/api/cabin-info/rename-category", { oldName: data.category, newName: data.newName });
      } else {
        return apiRequest("PATCH", "/api/cabin-info/rename-field", { category: data.category, oldName: data.field, newName: data.newName });
      }
    },
    onSuccess: () => {
      invalidate();
      setRenaming(null);
      setRenameValue("");
      toast({ title: "Renamed successfully" });
    },
    onError: (err: any) => toast({ title: "Error", description: err?.message || "Failed to rename", variant: "destructive" }),
  });

  const reorderMut = useMutation({
    mutationFn: async (data: { category: string; fields: string[] }) => apiRequest("PATCH", "/api/cabin-info/reorder-fields", data),
    onSuccess: () => {
      invalidate();
    },
    onError: () => toast({ title: "Error", description: "Failed to reorder fields", variant: "destructive" }),
  });

  const [fieldDragState, setFieldDragState] = useState<{ category: string; fromIndex: number } | null>(null);
  const [fieldDragOverIndex, setFieldDragOverIndex] = useState<number | null>(null);

  const handleFieldDragStart = (e: React.DragEvent, category: string, index: number) => {
    setFieldDragState({ category, fromIndex: index });
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
  };

  const handleFieldDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setFieldDragOverIndex(index);
  };

  const handleFieldDrop = (e: React.DragEvent, category: string, toIndex: number) => {
    e.preventDefault();
    if (!fieldDragState || fieldDragState.category !== category || !structure) return;
    const fromIndex = fieldDragState.fromIndex;
    setFieldDragState(null);
    setFieldDragOverIndex(null);
    if (fromIndex === toIndex) return;
    const fields = [...structure[category].fields];
    const [moved] = fields.splice(fromIndex, 1);
    fields.splice(toIndex, 0, moved);
    reorderMut.mutate({ category, fields: fields.map((f) => f.name) });
  };

  const handleFieldDragEnd = () => {
    setFieldDragState(null);
    setFieldDragOverIndex(null);
  };

  const toggleExpand = (cat: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(cat) ? next.delete(cat) : next.add(cat);
      return next;
    });
  };

  const categories = structure ? Object.keys(structure).sort() : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div
        className="bg-background rounded-lg shadow-lg border w-full max-w-2xl mx-4 max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b shrink-0">
          <div>
            <h2 className="text-sm font-semibold">Manage Cabin Info Structure</h2>
            <p className="text-xs text-muted-foreground">Add, rename, or deactivate categories and fields</p>
          </div>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose} data-testid="button-close-structure">
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="flex gap-2 px-4 pt-3">
          <Button
            size="sm"
            variant="outline"
            onClick={() => { setAddMode("category"); setAddCategory(""); setAddField(""); }}
            data-testid="button-add-category"
          >
            <Plus className="w-3.5 h-3.5 mr-1" />
            Add Category
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => { setAddMode("field"); setAddField(""); setAddFieldTarget(categories[0] || ""); }}
            data-testid="button-add-field"
          >
            <Plus className="w-3.5 h-3.5 mr-1" />
            Add Field
          </Button>
        </div>

        {addMode === "category" && (
          <div className="mx-4 mt-3 p-3 border rounded-md bg-muted/30 space-y-2">
            <p className="text-xs font-semibold">New Category</p>
            <Input
              placeholder="Category name"
              value={addCategory}
              onChange={(e) => setAddCategory(e.target.value)}
              className="h-8 text-xs"
              data-testid="input-new-category-name"
            />
            <Input
              placeholder="First field name"
              value={addField}
              onChange={(e) => setAddField(e.target.value)}
              className="h-8 text-xs"
              data-testid="input-new-category-field"
            />
            <p className="text-[10px] text-muted-foreground">A new row will be created for every cabin with an empty value.</p>
            <div className="flex gap-2">
              <Button
                size="sm"
                className="bg-[#9a7352] text-white"
                disabled={!addCategory.trim() || !addField.trim() || addCategoryMut.isPending}
                onClick={() => addCategoryMut.mutate({ category: addCategory.trim(), field: addField.trim() })}
                data-testid="button-submit-new-category"
              >
                {addCategoryMut.isPending ? "Adding..." : "Add"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setAddMode(null)} data-testid="button-cancel-add">Cancel</Button>
            </div>
          </div>
        )}

        {addMode === "field" && (
          <div className="mx-4 mt-3 p-3 border rounded-md bg-muted/30 space-y-2">
            <p className="text-xs font-semibold">New Field</p>
            <Select value={addFieldTarget} onValueChange={setAddFieldTarget}>
              <SelectTrigger className="h-8 text-xs" data-testid="select-field-category">
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              placeholder="Field name"
              value={addField}
              onChange={(e) => setAddField(e.target.value)}
              className="h-8 text-xs"
              data-testid="input-new-field-name"
            />
            <p className="text-[10px] text-muted-foreground">A new row will be created for every cabin with an empty value.</p>
            <div className="flex gap-2">
              <Button
                size="sm"
                className="bg-[#9a7352] text-white"
                disabled={!addFieldTarget || !addField.trim() || addFieldMut.isPending}
                onClick={() => addFieldMut.mutate({ category: addFieldTarget, field: addField.trim() })}
                data-testid="button-submit-new-field"
              >
                {addFieldMut.isPending ? "Adding..." : "Add"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setAddMode(null)} data-testid="button-cancel-add-field">Cancel</Button>
            </div>
          </div>
        )}

        <div className="overflow-y-auto px-4 py-3 flex-1 space-y-1">
          {isLoading ? (
            <div className="space-y-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-8" />)}</div>
          ) : categories.map((cat) => {
            const catData = structure![cat];
            const isExpanded = expanded.has(cat);
            const isInactive = catData.status === "Inactive";
            return (
              <div key={cat} className={`border rounded-md ${isInactive ? "opacity-60" : ""}`}>
                <div
                  className="flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-muted/50"
                  onClick={() => toggleExpand(cat)}
                  data-testid={`structure-category-${cat}`}
                >
                  {isExpanded ? <ChevronDown className="w-3.5 h-3.5 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 shrink-0" />}
                  {renaming?.type === "category" && renaming.category === cat ? (
                    <div className="flex items-center gap-1 flex-1" onClick={(e) => e.stopPropagation()}>
                      <Input
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className="h-6 text-xs flex-1"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && renameValue.trim()) {
                            renameMut.mutate({ type: "category", category: cat, newName: renameValue.trim() });
                          } else if (e.key === "Escape") {
                            setRenaming(null);
                          }
                        }}
                        data-testid="input-rename-category"
                      />
                      <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => {
                        if (renameValue.trim()) renameMut.mutate({ type: "category", category: cat, newName: renameValue.trim() });
                      }} data-testid="button-confirm-rename-category"><Check className="w-3 h-3" /></Button>
                      <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => setRenaming(null)}><X className="w-3 h-3" /></Button>
                    </div>
                  ) : (
                    <>
                      <span className="text-xs font-semibold flex-1">{cat}</span>
                      <Badge variant="secondary" className={`text-[9px] px-1.5 py-0 ${isInactive ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>
                        {catData.status}
                      </Badge>
                      <span className="text-[10px] text-muted-foreground">{catData.fields.length} fields</span>
                    </>
                  )}
                  <div className="flex gap-0.5" onClick={(e) => e.stopPropagation()}>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      title="Rename"
                      onClick={() => { setRenaming({ type: "category", category: cat }); setRenameValue(cat); }}
                      data-testid={`button-rename-category-${cat}`}
                    >
                      <Pencil className="w-3 h-3" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      title={isInactive ? "Activate" : "Deactivate"}
                      onClick={() => setConfirmToggle({ type: "category", category: cat, newStatus: isInactive ? "Active" : "Inactive" })}
                      data-testid={`button-toggle-category-${cat}`}
                    >
                      {isInactive ? <ToggleLeft className="w-3.5 h-3.5 text-red-500" /> : <ToggleRight className="w-3.5 h-3.5 text-green-600" />}
                    </Button>
                  </div>
                </div>
                {isExpanded && (
                  <div className="border-t">
                    {catData.fields.map((f, fIdx) => {
                      const fInactive = f.status === "Inactive";
                      const isDragging = fieldDragState?.category === cat && fieldDragState.fromIndex === fIdx;
                      const isDragOver = fieldDragState?.category === cat && fieldDragOverIndex === fIdx && fieldDragState.fromIndex !== fIdx;
                      return (
                        <div
                          key={f.name}
                          draggable
                          onDragStart={(e) => handleFieldDragStart(e, cat, fIdx)}
                          onDragOver={(e) => handleFieldDragOver(e, fIdx)}
                          onDrop={(e) => handleFieldDrop(e, cat, fIdx)}
                          onDragEnd={handleFieldDragEnd}
                          className={`flex items-center gap-1 px-3 py-1.5 pl-7 border-b last:border-b-0 transition-all duration-150 ${fInactive ? "opacity-50" : ""} ${isDragging ? "opacity-40" : ""} ${isDragOver ? "border-t-2 border-t-[#9a7352]" : ""}`}
                          data-testid={`structure-field-${cat}-${f.name}`}
                        >
                          <GripVertical className="w-3.5 h-3.5 text-muted-foreground/50 cursor-grab active:cursor-grabbing shrink-0 mr-1" />
                          {renaming?.type === "field" && renaming.category === cat && renaming.field === f.name ? (
                            <div className="flex items-center gap-1 flex-1">
                              <Input
                                value={renameValue}
                                onChange={(e) => setRenameValue(e.target.value)}
                                className="h-6 text-xs flex-1"
                                autoFocus
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" && renameValue.trim()) {
                                    renameMut.mutate({ type: "field", category: cat, field: f.name, newName: renameValue.trim() });
                                  } else if (e.key === "Escape") {
                                    setRenaming(null);
                                  }
                                }}
                                data-testid="input-rename-field"
                              />
                              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => {
                                if (renameValue.trim()) renameMut.mutate({ type: "field", category: cat, field: f.name, newName: renameValue.trim() });
                              }} data-testid="button-confirm-rename-field"><Check className="w-3 h-3" /></Button>
                              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => setRenaming(null)}><X className="w-3 h-3" /></Button>
                            </div>
                          ) : (
                            <>
                              <span className="text-xs flex-1">{f.name}</span>
                              <Badge variant="secondary" className={`text-[9px] px-1.5 py-0 ${fInactive ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>
                                {f.status}
                              </Badge>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-6 w-6"
                                title="Rename"
                                onClick={() => { setRenaming({ type: "field", category: cat, field: f.name }); setRenameValue(f.name); }}
                                data-testid={`button-rename-field-${f.name}`}
                              >
                                <Pencil className="w-3 h-3" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-6 w-6"
                                title={fInactive ? "Activate" : "Deactivate"}
                                onClick={() => setConfirmToggle({ type: "field", category: cat, field: f.name, newStatus: fInactive ? "Active" : "Inactive" })}
                                data-testid={`button-toggle-field-${f.name}`}
                              >
                                {fInactive ? <ToggleLeft className="w-3.5 h-3.5 text-red-500" /> : <ToggleRight className="w-3.5 h-3.5 text-green-600" />}
                              </Button>
                            </>
                          )}
                        </div>
                      );
                    })}
                    <div className="px-3 py-1.5 pl-9">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 text-xs text-muted-foreground"
                        onClick={() => { setAddMode("field"); setAddFieldTarget(cat); setAddField(""); }}
                        data-testid={`button-add-field-to-${cat}`}
                      >
                        <Plus className="w-3 h-3 mr-1" />
                        Add field to {cat}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex justify-end px-4 py-3 border-t shrink-0">
          <Button variant="outline" size="sm" onClick={onClose} data-testid="button-close-structure-bottom">Close</Button>
        </div>
      </div>

      {confirmToggle && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50" onClick={() => setConfirmToggle(null)}>
          <div className="bg-background rounded-lg shadow-lg border w-full max-w-sm mx-4 p-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-semibold mb-2">
              {confirmToggle.newStatus === "Inactive" ? "Deactivate" : "Activate"} {confirmToggle.type === "category" ? "Category" : "Field"}
            </h3>
            <p className="text-xs text-muted-foreground mb-4">
              {confirmToggle.newStatus === "Inactive"
                ? `This will hide "${confirmToggle.field || confirmToggle.category}" from all views across all cabins. The data will be preserved.`
                : `This will restore "${confirmToggle.field || confirmToggle.category}" and make it visible across all cabins.`
              }
            </p>
            <div className="flex gap-2 justify-end">
              <Button size="sm" variant="outline" onClick={() => setConfirmToggle(null)} data-testid="button-cancel-toggle">Cancel</Button>
              <Button
                size="sm"
                className={confirmToggle.newStatus === "Inactive" ? "bg-red-600 text-white hover:bg-red-700" : "bg-green-600 text-white hover:bg-green-700"}
                disabled={toggleStatusMut.isPending}
                onClick={() => toggleStatusMut.mutate({
                  type: confirmToggle.type,
                  category: confirmToggle.category,
                  field: confirmToggle.field,
                  status: confirmToggle.newStatus,
                })}
                data-testid="button-confirm-toggle"
              >
                {toggleStatusMut.isPending ? "Updating..." : confirmToggle.newStatus === "Inactive" ? "Deactivate" : "Activate"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CabinInfoPage() {
  const [viewMode, setViewMode] = useState<ViewMode>("byCabin");
  const [selectedCabinId, setSelectedCabinId] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [search, setSearch] = useState("");
  const [editState, setEditState] = useState<EditState>(null);
  const [showStructure, setShowStructure] = useState(false);
  const { toast } = useToast();

  const { data: categories = [] } = useQuery<string[]>({
    queryKey: ["/api/cabin-info/categories"],
  });

  const { data: allData = [], isLoading } = useQuery<CabinInfo[]>({
    queryKey: ["/api/cabin-info"],
  });

  const saveMutation = useMutation({
    mutationFn: async (updates: { cabinId: string; category: string; field: string; value: string }[]) => {
      await apiRequest("PATCH", "/api/cabin-info", updates);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/cabin-info"] });
      setEditState(null);
      toast({ title: "Saved", description: "Cabin info updated successfully." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to save changes.", variant: "destructive" });
    },
  });

  const handleSaveEdit = () => {
    if (!editState) return;
    const updates = editState.fields.map((f) => ({
      cabinId: editState.cabinId,
      category: editState.category,
      field: f.field,
      value: f.value,
    }));
    saveMutation.mutate(updates);
  };

  const handleEditFieldValue = (fieldIdx: number, newValue: string) => {
    if (!editState) return;
    setEditState({
      ...editState,
      fields: editState.fields.map((f, i) => i === fieldIdx ? { ...f, value: newValue } : f),
    });
  };

  const cabinList = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of allData) {
      if (!map.has(row.cabinId)) {
        map.set(row.cabinId, row.cabinName);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allData]);

  const handleCategoryChange = (val: string) => {
    setSelectedCategory(val);
  };

  const openEditForCabinCategory = (cabinId: string, cabinName: string, category: string) => {
    const fields = allData
      .filter((r) => r.cabinId === cabinId && r.category === category)
      .map((r) => ({ field: r.field, value: r.value || "" }));
    setEditState({ cabinId, cabinName, category, fields });
  };

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center gap-2 mb-2">
        <Building2 className="h-6 w-6 text-[#9a7352]" />
        <h1 className="text-2xl font-bold" data-testid="text-page-heading">Cabin Info</h1>
        <div className="flex-1" />
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowStructure(true)}
          data-testid="button-manage-structure"
        >
          <Settings className="w-4 h-4 mr-1" />
          Manage Structure
        </Button>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        {VIEWS.map((v) => (
          <Button
            key={v.key}
            variant={viewMode === v.key ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setViewMode(v.key);
              setSearch("");
            }}
            className={viewMode === v.key ? "bg-[#9a7352] text-white" : ""}
            data-testid={`button-tab-${v.key}`}
          >
            <v.icon className="w-4 h-4 mr-1" />
            {v.label}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}
        </div>
      ) : (
        <>
          {viewMode === "byCabin" && (
            <ByCabinView
              allData={allData}
              cabinList={cabinList}
              categories={categories}
              selectedCabinId={selectedCabinId}
              onCabinChange={setSelectedCabinId}
              onEdit={openEditForCabinCategory}
            />
          )}
          {viewMode === "byCategory" && (
            <ByCategoryView
              allData={allData}
              categories={categories}
              selectedCategory={selectedCategory}
              onCategoryChange={handleCategoryChange}
              search={search}
              onSearchChange={setSearch}
              onEdit={openEditForCabinCategory}
            />
          )}
        </>
      )}

      {editState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setEditState(null)}>
          <div
            className="bg-background rounded-lg shadow-lg border w-full max-w-lg mx-4 max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b shrink-0">
              <div>
                <h2 className="text-sm font-semibold">Edit — {editState.cabinName} ({editState.cabinId})</h2>
                <p className="text-xs text-muted-foreground">{editState.category}</p>
              </div>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditState(null)} data-testid="button-close-edit">
                <X className="w-4 h-4" />
              </Button>
            </div>
            <div className="overflow-y-auto px-4 py-3 space-y-3 flex-1">
              {editState.fields.map((f, i) => (
                <div key={f.field}>
                  <Label className="text-xs font-medium text-muted-foreground">{f.field}</Label>
                  {f.value.length > 60 ? (
                    <Textarea
                      value={f.value}
                      onChange={(e) => handleEditFieldValue(i, e.target.value)}
                      className="mt-1 text-xs"
                      rows={3}
                      data-testid={`input-edit-${i}`}
                    />
                  ) : (
                    <Input
                      value={f.value}
                      onChange={(e) => handleEditFieldValue(i, e.target.value)}
                      className="mt-1 h-8 text-xs"
                      data-testid={`input-edit-${i}`}
                    />
                  )}
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 px-4 py-3 border-t shrink-0">
              <Button variant="outline" size="sm" onClick={() => setEditState(null)} data-testid="button-cancel-edit">
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleSaveEdit}
                disabled={saveMutation.isPending}
                className="bg-[#9a7352] text-white"
                data-testid="button-save-edit"
              >
                {saveMutation.isPending ? "Saving..." : "Save"}
                {!saveMutation.isPending && <Check className="w-3.5 h-3.5 ml-1" />}
              </Button>
            </div>
          </div>
        </div>
      )}

      {showStructure && (
        <ManageStructureDialog onClose={() => setShowStructure(false)} />
      )}
    </div>
  );
}

const CATEGORY_ORDER_KEY = "cabin-info-category-order";

function useCategoryOrder(categories: string[]) {
  const [order, setOrder] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CATEGORY_ORDER_KEY);
      if (saved) {
        const parsed: string[] = JSON.parse(saved);
        const known = new Set(categories);
        const ordered = parsed.filter((c) => known.has(c));
        const missing = categories.filter((c) => !parsed.includes(c));
        setOrder([...ordered, ...missing]);
        return;
      }
    } catch {}
    setOrder(categories);
  }, [categories]);

  const reorder = useCallback((fromIndex: number, toIndex: number) => {
    setOrder((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      localStorage.setItem(CATEGORY_ORDER_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  return { orderedCategories: order, reorder };
}

function ByCabinView({
  allData,
  cabinList,
  categories,
  selectedCabinId,
  onCabinChange,
  onEdit,
}: {
  allData: CabinInfo[];
  cabinList: { id: string; name: string }[];
  categories: string[];
  selectedCabinId: string;
  onCabinChange: (id: string) => void;
  onEdit: (cabinId: string, cabinName: string, category: string) => void;
}) {
  const cabinData = useMemo(() => {
    if (!selectedCabinId) return new Map<string, { field: string; value: string }[]>();
    const map = new Map<string, { field: string; value: string }[]>();
    for (const row of allData) {
      if (row.cabinId !== selectedCabinId) continue;
      if (!map.has(row.category)) map.set(row.category, []);
      map.get(row.category)!.push({ field: row.field, value: row.value || "" });
    }
    return map;
  }, [allData, selectedCabinId]);

  const { orderedCategories, reorder } = useCategoryOrder(categories);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const visibleCategories = useMemo(
    () => orderedCategories.filter((cat) => cabinData.has(cat)),
    [orderedCategories, cabinData]
  );

  const selectedCabin = cabinList.find((c) => c.id === selectedCabinId);

  const handleDragStart = useCallback((e: React.DragEvent, index: number) => {
    setDragIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDragOverIndex(index);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent, toIndex: number) => {
    e.preventDefault();
    const fromIndex = dragIndex;
    setDragIndex(null);
    setDragOverIndex(null);
    if (fromIndex === null || fromIndex === toIndex) return;
    const fromCat = visibleCategories[fromIndex];
    const toCat = visibleCategories[toIndex];
    const fullFrom = orderedCategories.indexOf(fromCat);
    const fullTo = orderedCategories.indexOf(toCat);
    if (fullFrom >= 0 && fullTo >= 0) reorder(fullFrom, fullTo);
  }, [dragIndex, visibleCategories, orderedCategories, reorder]);

  const handleDragEnd = useCallback(() => {
    setDragIndex(null);
    setDragOverIndex(null);
  }, []);

  return (
    <div className="space-y-4">
      <div className="w-full md:max-w-sm">
        <Select value={selectedCabinId} onValueChange={onCabinChange}>
          <SelectTrigger className="h-9" data-testid="select-cabin-info-cabin">
            <SelectValue placeholder="Select a cabin..." />
          </SelectTrigger>
          <SelectContent>
            {cabinList.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.id} - {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {!selectedCabinId && (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Select a cabin above to view its information
          </CardContent>
        </Card>
      )}

      {selectedCabinId && selectedCabin && (
        <>
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Showing info for <span className="font-semibold text-foreground">{selectedCabin.name}</span> ({selectedCabin.id})
            </p>
            <p className="text-[11px] text-muted-foreground hidden md:block">
              <GripVertical className="w-3 h-3 inline -mt-0.5 mr-0.5" /> Drag to reorder categories
            </p>
          </div>
          <div className="grid gap-3 md:gap-4 grid-cols-1 md:grid-cols-2">
            {visibleCategories.map((cat, idx) => {
              const fields = cabinData.get(cat) || [];
              const isDragging = dragIndex === idx;
              const isDragOver = dragOverIndex === idx && dragIndex !== idx;
              return (
                <Card
                  key={cat}
                  draggable
                  onDragStart={(e) => handleDragStart(e, idx)}
                  onDragOver={(e) => handleDragOver(e, idx)}
                  onDrop={(e) => handleDrop(e, idx)}
                  onDragEnd={handleDragEnd}
                  className={`transition-all duration-150 ${isDragging ? "opacity-40 scale-[0.98]" : ""} ${isDragOver ? "ring-2 ring-[#9a7352] ring-offset-2" : ""}`}
                  data-testid={`card-category-${cat}`}
                >
                  <CardHeader className="pb-2 pt-3 md:pt-4 px-3 md:px-4 flex flex-row items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <GripVertical className="w-3.5 h-3.5 text-muted-foreground/50 cursor-grab active:cursor-grabbing shrink-0 hidden md:block" data-testid={`drag-handle-${cat}`} />
                      <CardTitle className="text-sm font-semibold">{cat}</CardTitle>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      onClick={() => onEdit(selectedCabin.id, selectedCabin.name, cat)}
                      data-testid={`button-edit-category-${cat}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                  </CardHeader>
                  <CardContent className="px-3 md:px-4 pb-3 md:pb-4">
                    <div className="divide-y">
                      {fields.map((f, i) => (
                        <div key={i} className="flex flex-col md:flex-row md:gap-3 py-1.5 md:py-1 text-[11px]">
                          <span className="text-muted-foreground font-medium md:min-w-[140px] md:shrink-0">{f.field}</span>
                          <span className="text-foreground break-words">{f.value || "—"}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function ByCategoryView({
  allData,
  categories,
  selectedCategory,
  onCategoryChange,
  search,
  onSearchChange,
  onEdit,
}: {
  allData: CabinInfo[];
  categories: string[];
  selectedCategory: string;
  onCategoryChange: (cat: string) => void;
  search: string;
  onSearchChange: (s: string) => void;
  onEdit: (cabinId: string, cabinName: string, category: string) => void;
}) {
  const [sort, setSort] = useState<SortState>(null);
  const [selectedFields, setSelectedFields] = useState<Set<string>>(new Set());
  const [fieldDropdownOpen, setFieldDropdownOpen] = useState(false);
  const fieldDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!fieldDropdownOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (fieldDropdownRef.current && !fieldDropdownRef.current.contains(e.target as Node)) {
        setFieldDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [fieldDropdownOpen]);

  const allFields = useMemo(() => {
    if (!selectedCategory) return [];
    const fieldMap = new Map<string, number>();
    for (const row of allData) {
      if (row.category === selectedCategory && !fieldMap.has(row.field)) {
        fieldMap.set(row.field, row.sortOrder ?? 0);
      }
    }
    return Array.from(fieldMap.entries())
      .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
      .map(([name]) => name);
  }, [allData, selectedCategory]);

  useEffect(() => {
    setSelectedFields(new Set(allFields));
  }, [allFields]);

  const { visibleFields, cabinRows } = useMemo(() => {
    if (!selectedCategory) return { visibleFields: [] as string[], cabinRows: [] as { cabinId: string; cabinName: string; values: Record<string, string> }[] };

    const cabinMap = new Map<string, { cabinName: string; values: Record<string, string> }>();

    for (const row of allData) {
      if (row.category !== selectedCategory) continue;
      if (!cabinMap.has(row.cabinId)) {
        cabinMap.set(row.cabinId, { cabinName: row.cabinName, values: {} });
      }
      cabinMap.get(row.cabinId)!.values[row.field] = row.value || "";
    }

    const visibleFields = allFields.filter((f) => selectedFields.has(f));

    let cabinRows = Array.from(cabinMap.entries()).map(([cabinId, data]) => ({
      cabinId,
      cabinName: data.cabinName,
      values: data.values,
    }));

    if (search) {
      const s = search.toLowerCase();
      cabinRows = cabinRows.filter(
        (r) => r.cabinName.toLowerCase().includes(s) || r.cabinId.toLowerCase().includes(s)
      );
    }

    if (sort) {
      cabinRows.sort((a, b) => {
        let va: string, vb: string;
        if (sort.column === "_id") { va = a.cabinId; vb = b.cabinId; }
        else if (sort.column === "_name") { va = a.cabinName; vb = b.cabinName; }
        else { va = a.values[sort.column] || ""; vb = b.values[sort.column] || ""; }
        const cmp = smartCompare(va, vb);
        return sort.dir === "asc" ? cmp : -cmp;
      });
    } else {
      cabinRows.sort((a, b) => a.cabinName.localeCompare(b.cabinName));
    }

    return { visibleFields, cabinRows };
  }, [allData, selectedCategory, allFields, selectedFields, search, sort]);

  const handleSort = (col: string) => setSort((s) => toggleSort(s, col));

  const toggleField = (field: string) => {
    setSelectedFields((prev) => {
      const next = new Set(prev);
      if (next.has(field)) next.delete(field);
      else next.add(field);
      return next;
    });
  };

  const showAll = selectedFields.size === allFields.length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-2 flex-wrap">
        <div className="w-full md:max-w-sm">
          <Select value={selectedCategory} onValueChange={(v) => { onCategoryChange(v); setSort(null); }}>
            <SelectTrigger className="h-9" data-testid="select-cabin-info-category">
              <SelectValue placeholder="Select a category..." />
            </SelectTrigger>
            <SelectContent>
              {categories.map((c) => (
                <SelectItem key={c} value={c}>{c}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {selectedCategory && allFields.length > 0 && (
          <div className="relative hidden md:block" ref={fieldDropdownRef}>
            <Button
              variant="outline"
              size="sm"
              className="h-9 text-xs gap-1"
              onClick={() => setFieldDropdownOpen(!fieldDropdownOpen)}
              data-testid="button-field-filter"
            >
              <List className="w-3.5 h-3.5" />
              Fields ({selectedFields.size}/{allFields.length})
            </Button>
            {fieldDropdownOpen && (
              <div className="absolute z-50 top-full mt-1 left-0 bg-background border rounded-md shadow-lg w-[240px] max-h-[320px] flex flex-col">
                <div className="flex items-center justify-between px-3 py-2 border-b">
                  <span className="text-xs font-semibold">Show Fields</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 text-[11px] px-2"
                    onClick={() => {
                      if (showAll) setSelectedFields(new Set());
                      else setSelectedFields(new Set(allFields));
                    }}
                    data-testid="button-field-toggle-all"
                  >
                    {showAll ? "Clear All" : "Show All"}
                  </Button>
                </div>
                <div className="overflow-y-auto px-1 py-1">
                  {allFields.map((f) => (
                    <label
                      key={f}
                      className="flex items-center gap-2 px-2 py-1 rounded hover:bg-muted/50 cursor-pointer text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={selectedFields.has(f)}
                        onChange={() => toggleField(f)}
                        className="rounded border-muted-foreground/30 h-3.5 w-3.5"
                        data-testid={`checkbox-field-${f}`}
                      />
                      <span className="truncate">{f}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        {selectedCategory && (
          <div className="relative w-full md:max-w-xs">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search cabins..."
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              className="pl-8 h-9"
              data-testid="input-search-cabin-info"
            />
          </div>
        )}
      </div>

      {!selectedCategory && (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Select a category above to view cabin data
          </CardContent>
        </Card>
      )}

      {selectedCategory && (
        <>
          <div className="hidden md:block">
            <Card>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px]" data-testid="table-category-view">
                    <thead>
                      <tr className="border-b bg-muted/50">
                        <th className="sticky left-0 z-10 bg-muted/50 px-2 py-1.5 w-[32px]"></th>
                        <SortableHeader label="ID" column="_id" sort={sort} onSort={handleSort} className="sticky left-[32px] z-10 bg-muted/50" />
                        <SortableHeader label="Cabin Name" column="_name" sort={sort} onSort={handleSort} className="sticky left-[82px] z-10 bg-muted/50" />
                        {visibleFields.map((f) => (
                          <SortableHeader key={f} label={f} column={f} sort={sort} onSort={handleSort} className="min-w-[100px]" />
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {cabinRows.length === 0 ? (
                        <tr>
                          <td colSpan={visibleFields.length + 3} className="text-center py-8 text-muted-foreground">
                            No cabins found
                          </td>
                        </tr>
                      ) : (
                        cabinRows.map((row) => (
                          <tr key={row.cabinId} className="border-b hover:bg-muted/30" data-testid={`row-cabin-info-${row.cabinId}`}>
                            <td className="sticky left-0 z-10 bg-background px-1 py-0.5">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-5 w-5 text-muted-foreground hover:text-foreground"
                                onClick={() => onEdit(row.cabinId, row.cabinName, selectedCategory)}
                                data-testid={`button-edit-row-${row.cabinId}`}
                              >
                                <Pencil className="w-2.5 h-2.5" />
                              </Button>
                            </td>
                            <td className="sticky left-[32px] z-10 bg-background px-2 py-1 font-medium whitespace-nowrap">{row.cabinId}</td>
                            <td className="sticky left-[82px] z-10 bg-background px-2 py-1 whitespace-nowrap">{row.cabinName}</td>
                            {visibleFields.map((f) => (
                              <td key={f} className="px-2 py-1 max-w-[180px]">
                                <TruncatedCell value={row.values[f] || ""} maxWidth="180px" />
                              </td>
                            ))}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="md:hidden space-y-2">
            {cabinRows.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-muted-foreground text-sm">
                  No cabins found
                </CardContent>
              </Card>
            ) : (
              cabinRows.map((row) => (
                <div
                  key={row.cabinId}
                  className="border rounded-lg px-3 py-2.5 bg-background"
                  data-testid={`mobile-card-cabin-info-${row.cabinId}`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold leading-tight truncate">{row.cabinName}</p>
                      <p className="text-[11px] text-muted-foreground">{row.cabinId}</p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0"
                      onClick={() => onEdit(row.cabinId, row.cabinName, selectedCategory)}
                      data-testid={`button-mobile-edit-${row.cabinId}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                  <div className="divide-y">
                    {visibleFields.map((f) => {
                      const val = row.values[f] || "";
                      if (!val) return null;
                      return (
                        <div key={f} className="flex flex-col py-1 text-[11px]">
                          <span className="text-muted-foreground font-medium">{f}</span>
                          <span className="text-foreground break-words">{val}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
