import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { CommTemplate } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Search,
  Pencil,
  Save,
  X,
  ChevronDown,
  ChevronRight,
  Clock,
  Phone,
  Plus,
  Trash2,
  Info,
  AlertTriangle,
  AlertCircle,
  ArrowUp,
  ArrowDown,
} from "lucide-react";

type Block =
  | { type: "paragraph"; text: string }
  | { type: "heading"; text: string; level: 3 | 4 }
  | { type: "steps"; items: string[] }
  | { type: "bullets"; items: string[] }
  | { type: "callout"; variant: "info" | "warning" | "danger"; text: string }
  | { type: "policy-box"; label: string; items: string[] }
  | { type: "template"; label?: string; text: string }
  | { type: "grid"; style: "systems" | "vendors"; items: { name: string; description?: string }[] };

const CATEGORY_ORDER = ["Reservations", "Payments & Cancellations", "Guest Communication", "Local Info & Troubleshooting"];

function parseBlocks(content: string): Block[] {
  try {
    const parsed = JSON.parse(content);
    if (Array.isArray(parsed)) return parsed;
  } catch {}
  return [{ type: "paragraph", text: content }];
}

function useUserRole() {
  const { data } = useQuery<{ role: string }>({ queryKey: ["/api/auth/me"] });
  return data?.role || "";
}

function BlockRenderer({ block }: { block: Block }) {
  switch (block.type) {
    case "paragraph":
      return <p className="text-sm leading-relaxed text-foreground/85 mb-3" data-testid="block-paragraph">{block.text}</p>;

    case "heading":
      if (block.level === 3) {
        return (
          <h3 className="text-base font-semibold text-foreground mt-6 mb-2.5 pb-1.5 border-b border-border" data-testid="block-heading-3">
            {block.text}
          </h3>
        );
      }
      return (
        <h4 className="text-xs font-semibold uppercase tracking-wider text-[hsl(28,31%,46%)] mt-4 mb-2" data-testid="block-heading-4">
          {block.text}
        </h4>
      );

    case "steps":
      return (
        <ol className="space-y-2.5 my-3" data-testid="block-steps">
          {block.items.map((item, i) => (
            <li key={i} className="flex gap-3 items-start text-sm leading-relaxed">
              <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary text-primary-foreground text-[11px] font-semibold flex items-center justify-center mt-0.5">
                {i + 1}
              </span>
              <span className="text-foreground/85">{item}</span>
            </li>
          ))}
        </ol>
      );

    case "bullets":
      return (
        <ul className="space-y-1.5 my-3" data-testid="block-bullets">
          {block.items.map((item, i) => (
            <li key={i} className="flex gap-2.5 items-start text-sm leading-relaxed pl-1">
              <span className="text-[hsl(28,31%,46%)] text-xs mt-1.5 flex-shrink-0">&#9656;</span>
              <span className="text-foreground/85">{item}</span>
            </li>
          ))}
        </ul>
      );

    case "callout": {
      const styles = {
        info: "bg-[hsl(209,16%,95%)] border-[hsl(209,16%,80%)] text-[hsl(209,16%,25%)] dark:bg-[hsl(209,16%,15%)] dark:border-[hsl(209,16%,30%)] dark:text-[hsl(209,16%,75%)]",
        warning: "bg-[hsl(28,31%,94%)] border-[hsl(28,31%,75%)] text-[hsl(28,31%,25%)] dark:bg-[hsl(28,31%,15%)] dark:border-[hsl(28,31%,30%)] dark:text-[hsl(28,31%,75%)]",
        danger: "bg-[hsl(209,25%,93%)] border-[hsl(209,25%,70%)] text-[hsl(209,30%,20%)] dark:bg-[hsl(209,25%,12%)] dark:border-[hsl(209,25%,30%)] dark:text-[hsl(209,25%,75%)] border-l-[3px] border-l-[hsl(209,30%,45%)]",
      };
      const icons = {
        info: <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />,
        warning: <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />,
        danger: <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />,
      };
      return (
        <div className={`rounded-xl px-4 py-3.5 my-3 flex gap-3 items-start text-[13px] leading-relaxed border ${styles[block.variant]}`} data-testid="block-callout">
          {icons[block.variant]}
          <span>{block.text}</span>
        </div>
      );
    }

    case "policy-box":
      return (
        <div className="bg-[hsl(209,16%,22%)] dark:bg-card dark:border dark:border-border text-[hsl(30,33%,96%)] dark:text-foreground rounded-xl px-6 py-5 my-4" data-testid="block-policy-box">
          <div className="text-[10px] font-bold tracking-[2px] uppercase text-[hsl(28,50%,60%)] mb-2.5">
            {block.label}
          </div>
          {block.items.map((item, i) => (
            <p key={i} className="text-sm leading-relaxed opacity-85 mb-1.5 last:mb-0">{item}</p>
          ))}
        </div>
      );

    case "template":
      return (
        <div className="my-3" data-testid="block-template">
          {block.label && (
            <div className="text-xs font-semibold text-foreground mb-1.5">{block.label}</div>
          )}
          <div className="bg-card border border-border border-l-[3px] border-l-muted-foreground/40 rounded-r-xl px-5 py-4 text-[13px] leading-relaxed italic text-foreground/80 whitespace-pre-line">
            {block.text}
          </div>
        </div>
      );

    case "grid": {
      const isVendor = block.style === "vendors";
      return (
        <div className={`grid gap-2.5 my-3 ${isVendor ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"}`} data-testid="block-grid">
          {block.items.map((item, i) => (
            <div key={i} className={isVendor
              ? "bg-muted/50 border border-border rounded-lg px-3.5 py-2.5"
              : "bg-card border border-border rounded-xl px-4 py-3.5"
            }>
              {isVendor && (
                <span className="text-[10px] font-mono text-muted-foreground block mb-0.5">
                  {String(i + 1).padStart(2, "0")}
                </span>
              )}
              <span className="text-[13px] font-semibold text-foreground">{item.name}</span>
              {item.description && (
                <span className={isVendor ? "text-[12px] text-muted-foreground ml-1" : "text-[11.5px] text-muted-foreground block mt-0.5"}>
                  {isVendor ? `— ${item.description}` : item.description}
                </span>
              )}
            </div>
          ))}
        </div>
      );
    }

    default:
      return null;
  }
}

function BlockEditor({
  block,
  index,
  onChange,
  onRemove,
  onMoveUp,
  onMoveDown,
  isFirst,
  isLast,
}: {
  block: Block;
  index: number;
  onChange: (updated: Block) => void;
  onRemove: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  isFirst: boolean;
  isLast: boolean;
}) {
  const blockLabel = {
    paragraph: "Paragraph",
    heading: "Heading",
    steps: "Numbered Steps",
    bullets: "Bullet List",
    callout: "Callout",
    "policy-box": "Policy Box",
    template: "Message Template",
    grid: "Grid",
  }[block.type];

  return (
    <Card className="p-4 border-dashed" data-testid={`block-editor-${index}`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="flex flex-col gap-0.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={onMoveUp}
              disabled={isFirst}
              className="h-5 w-5 p-0 text-muted-foreground hover:text-foreground disabled:opacity-20"
              data-testid={`button-move-up-${index}`}
            >
              <ArrowUp className="w-3 h-3" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onMoveDown}
              disabled={isLast}
              className="h-5 w-5 p-0 text-muted-foreground hover:text-foreground disabled:opacity-20"
              data-testid={`button-move-down-${index}`}
            >
              <ArrowDown className="w-3 h-3" />
            </Button>
          </div>
          <Badge variant="outline" className="text-[10px]">{blockLabel}</Badge>
        </div>
        <Button variant="ghost" size="sm" onClick={onRemove} className="h-7 w-7 p-0 text-muted-foreground hover:text-red-500" data-testid={`button-remove-block-${index}`}>
          <Trash2 className="w-3.5 h-3.5" />
        </Button>
      </div>

      {block.type === "paragraph" && (
        <Textarea
          value={block.text}
          onChange={(e) => onChange({ ...block, text: e.target.value })}
          rows={3}
          className="text-sm"
          data-testid={`input-paragraph-${index}`}
        />
      )}

      {block.type === "heading" && (
        <div className="flex gap-2">
          <Select
            value={String(block.level)}
            onValueChange={(v) => onChange({ ...block, level: Number(v) as 3 | 4 })}
          >
            <SelectTrigger className="w-24" data-testid={`select-heading-level-${index}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="3">H3</SelectItem>
              <SelectItem value="4">H4</SelectItem>
            </SelectContent>
          </Select>
          <Input
            value={block.text}
            onChange={(e) => onChange({ ...block, text: e.target.value })}
            className="flex-1 text-sm"
            data-testid={`input-heading-${index}`}
          />
        </div>
      )}

      {(block.type === "steps" || block.type === "bullets") && (
        <div className="space-y-2">
          {block.items.map((item, i) => (
            <div key={i} className="flex gap-2 items-start">
              <span className="text-xs text-muted-foreground mt-2.5 w-5 text-right flex-shrink-0">{i + 1}.</span>
              <Textarea
                value={item}
                onChange={(e) => {
                  const newItems = [...block.items];
                  newItems[i] = e.target.value;
                  onChange({ ...block, items: newItems });
                }}
                rows={2}
                className="text-sm flex-1"
                data-testid={`input-list-item-${index}-${i}`}
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  const newItems = block.items.filter((_, j) => j !== i);
                  onChange({ ...block, items: newItems });
                }}
                className="h-7 w-7 p-0 text-muted-foreground hover:text-red-500 mt-1"
                data-testid={`button-remove-item-${index}-${i}`}
              >
                <X className="w-3 h-3" />
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={() => onChange({ ...block, items: [...block.items, ""] })}
            className="text-xs"
            data-testid={`button-add-item-${index}`}
          >
            <Plus className="w-3 h-3 mr-1" /> Add Item
          </Button>
        </div>
      )}

      {block.type === "callout" && (
        <div className="space-y-2">
          <Select
            value={block.variant}
            onValueChange={(v) => onChange({ ...block, variant: v as "info" | "warning" | "danger" })}
          >
            <SelectTrigger className="w-36" data-testid={`select-callout-variant-${index}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="info">Info</SelectItem>
              <SelectItem value="warning">Warning</SelectItem>
              <SelectItem value="danger">Danger</SelectItem>
            </SelectContent>
          </Select>
          <Textarea
            value={block.text}
            onChange={(e) => onChange({ ...block, text: e.target.value })}
            rows={3}
            className="text-sm"
            data-testid={`input-callout-${index}`}
          />
        </div>
      )}

      {block.type === "policy-box" && (
        <div className="space-y-2">
          <Input
            value={block.label}
            onChange={(e) => onChange({ ...block, label: e.target.value })}
            placeholder="Box label"
            className="text-sm font-semibold"
            data-testid={`input-policy-label-${index}`}
          />
          {block.items.map((item, i) => (
            <div key={i} className="flex gap-2">
              <Textarea
                value={item}
                onChange={(e) => {
                  const newItems = [...block.items];
                  newItems[i] = e.target.value;
                  onChange({ ...block, items: newItems });
                }}
                rows={2}
                className="text-sm flex-1"
                data-testid={`input-policy-item-${index}-${i}`}
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onChange({ ...block, items: block.items.filter((_, j) => j !== i) })}
                className="h-7 w-7 p-0 text-muted-foreground hover:text-red-500 mt-1"
              >
                <X className="w-3 h-3" />
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={() => onChange({ ...block, items: [...block.items, ""] })}
            className="text-xs"
          >
            <Plus className="w-3 h-3 mr-1" /> Add Item
          </Button>
        </div>
      )}

      {block.type === "template" && (
        <div className="space-y-2">
          <Input
            value={block.label || ""}
            onChange={(e) => onChange({ ...block, label: e.target.value || undefined })}
            placeholder="Template label (optional)"
            className="text-sm"
            data-testid={`input-template-label-${index}`}
          />
          <Textarea
            value={block.text}
            onChange={(e) => onChange({ ...block, text: e.target.value })}
            rows={4}
            className="text-sm"
            data-testid={`input-template-text-${index}`}
          />
        </div>
      )}

      {block.type === "grid" && (
        <div className="space-y-2">
          <Select
            value={block.style}
            onValueChange={(v) => onChange({ ...block, style: v as "systems" | "vendors" })}
          >
            <SelectTrigger className="w-36" data-testid={`select-grid-style-${index}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="systems">Systems</SelectItem>
              <SelectItem value="vendors">Vendors</SelectItem>
            </SelectContent>
          </Select>
          {block.items.map((item, i) => (
            <div key={i} className="flex gap-2 items-start">
              <Input
                value={item.name}
                onChange={(e) => {
                  const newItems = [...block.items];
                  newItems[i] = { ...newItems[i], name: e.target.value };
                  onChange({ ...block, items: newItems });
                }}
                placeholder="Name"
                className="text-sm flex-1"
                data-testid={`input-grid-name-${index}-${i}`}
              />
              <Input
                value={item.description || ""}
                onChange={(e) => {
                  const newItems = [...block.items];
                  newItems[i] = { ...newItems[i], description: e.target.value || undefined };
                  onChange({ ...block, items: newItems });
                }}
                placeholder="Description (optional)"
                className="text-sm flex-1"
                data-testid={`input-grid-desc-${index}-${i}`}
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onChange({ ...block, items: block.items.filter((_, j) => j !== i) })}
                className="h-7 w-7 p-0 text-muted-foreground hover:text-red-500 mt-1"
              >
                <X className="w-3 h-3" />
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={() => onChange({ ...block, items: [...block.items, { name: "" }] })}
            className="text-xs"
          >
            <Plus className="w-3 h-3 mr-1" /> Add Item
          </Button>
        </div>
      )}
    </Card>
  );
}

function AddBlockButton({ onAdd }: { onAdd: (block: Block) => void }) {
  const [open, setOpen] = useState(false);

  const templates: { label: string; block: Block }[] = [
    { label: "Paragraph", block: { type: "paragraph", text: "" } },
    { label: "Heading (H3)", block: { type: "heading", text: "", level: 3 } },
    { label: "Heading (H4)", block: { type: "heading", text: "", level: 4 } },
    { label: "Numbered Steps", block: { type: "steps", items: [""] } },
    { label: "Bullet List", block: { type: "bullets", items: [""] } },
    { label: "Callout (Info)", block: { type: "callout", variant: "info", text: "" } },
    { label: "Callout (Warning)", block: { type: "callout", variant: "warning", text: "" } },
    { label: "Callout (Danger)", block: { type: "callout", variant: "danger", text: "" } },
    { label: "Policy Box", block: { type: "policy-box", label: "", items: [""] } },
    { label: "Message Template", block: { type: "template", text: "" } },
    { label: "Grid (Systems)", block: { type: "grid", style: "systems", items: [{ name: "" }] } },
    { label: "Grid (Vendors)", block: { type: "grid", style: "vendors", items: [{ name: "" }] } },
  ];

  if (!open) {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="w-full border-dashed text-muted-foreground"
        data-testid="button-add-block"
      >
        <Plus className="w-3.5 h-3.5 mr-1.5" /> Add Block
      </Button>
    );
  }

  return (
    <Card className="p-3 border-dashed" data-testid="block-type-picker">
      <div className="text-xs font-medium text-muted-foreground mb-2">Choose block type:</div>
      <div className="flex flex-wrap gap-1.5">
        {templates.map((t) => (
          <Button
            key={t.label}
            variant="outline"
            size="sm"
            className="text-xs h-7"
            onClick={() => { onAdd(t.block); setOpen(false); }}
            data-testid={`button-add-${t.label.toLowerCase().replace(/[^a-z0-9]/g, "-")}`}
          >
            {t.label}
          </Button>
        ))}
        <Button variant="ghost" size="sm" className="text-xs h-7" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </Card>
  );
}

export default function CommTemplatesPage() {
  const { toast } = useToast();
  const role = useUserRole();
  const isAdmin = role === "Administrator";
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editBlocks, setEditBlocks] = useState<Block[]>([]);
  const [editTitle, setEditTitle] = useState("");
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const [tocOpen, setTocOpen] = useState(false);
  const [showAddSection, setShowAddSection] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState("");
  const [newSectionCategory, setNewSectionCategory] = useState("Guest Communication");
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  const { data: sections = [], isLoading } = useQuery<CommTemplate[]>({
    queryKey: ["/api/comm-templates"],
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, content, title }: { id: number; content: Block[]; title?: string }) => {
      const payload: Record<string, any> = { content };
      if (title !== undefined) payload.title = title;
      const res = await apiRequest("PATCH", `/api/comm-templates/${id}`, payload);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/comm-templates"] });
      setEditingId(null);
      toast({ title: "Section updated", description: "Template content saved successfully." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to save changes.", variant: "destructive" });
    },
  });

  const createMutation = useMutation({
    mutationFn: async ({ title, category }: { title: string; category: string }) => {
      const res = await apiRequest("POST", "/api/comm-templates", { title, category });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/comm-templates"] });
      setShowAddSection(false);
      setNewSectionTitle("");
      setNewSectionCategory("Guest Communication");
      toast({ title: "Section created", description: "New template section added." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create section.", variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("DELETE", `/api/comm-templates/${id}`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/comm-templates"] });
      setEditingId(null);
      setDeleteConfirmId(null);
      toast({ title: "Section deleted", description: "Template section removed." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to delete section.", variant: "destructive" });
    },
  });

  const reorderMutation = useMutation({
    mutationFn: async (items: { id: number; sortOrder: number }[]) => {
      const res = await apiRequest("PATCH", "/api/comm-templates/reorder", { items });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/comm-templates"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to reorder sections.", variant: "destructive" });
    },
  });

  const moveSection = useCallback((sectionId: number, direction: "up" | "down") => {
    const sorted = [...sections].sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = sorted.findIndex((s) => s.id === sectionId);
    if (idx < 0) return;
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;
    const items = sorted.map((s, i) => {
      if (i === idx) return { id: s.id, sortOrder: sorted[targetIdx].sortOrder };
      if (i === targetIdx) return { id: s.id, sortOrder: sorted[idx].sortOrder };
      return { id: s.id, sortOrder: s.sortOrder };
    });
    reorderMutation.mutate(items);
  }, [sections, reorderMutation]);

  const sortedSections = useMemo(() =>
    [...sections].sort((a, b) => a.sortOrder - b.sortOrder),
    [sections]
  );

  const grouped = useMemo(() => {
    const map: Record<string, CommTemplate[]> = {};
    for (const cat of CATEGORY_ORDER) map[cat] = [];
    for (const s of sortedSections) {
      if (!map[s.category]) map[s.category] = [];
      map[s.category].push(s);
    }
    return map;
  }, [sortedSections]);

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) return sections;
    const q = searchQuery.toLowerCase();
    return sections.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.content.toLowerCase().includes(q)
    );
  }, [sections, searchQuery]);

  const filteredSlugs = useMemo(
    () => new Set(filtered.map((s) => s.slug)),
    [filtered]
  );

  useEffect(() => {
    const container = contentRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSlug(entry.target.getAttribute("data-slug"));
          }
        }
      },
      { root: container, rootMargin: "-20% 0px -70% 0px" }
    );

    const els = container.querySelectorAll("[data-slug]");
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [sections]);

  const scrollToSection = useCallback((slug: string) => {
    const el = sectionRefs.current[slug];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      setTocOpen(false);
    }
  }, []);

  const handleEdit = useCallback((section: CommTemplate) => {
    setEditingId(section.id);
    setEditBlocks(parseBlocks(section.content));
    setEditTitle(section.title);
  }, []);

  const handleSave = useCallback(() => {
    if (editingId === null) return;
    const section = sections.find((s) => s.id === editingId);
    const titleChanged = section && editTitle.trim() && editTitle.trim() !== section.title;
    updateMutation.mutate({
      id: editingId,
      content: editBlocks,
      title: titleChanged ? editTitle.trim() : undefined,
    });
  }, [editingId, editBlocks, editTitle, sections, updateMutation]);

  const updateBlock = useCallback((index: number, updated: Block) => {
    setEditBlocks((prev) => prev.map((b, i) => (i === index ? updated : b)));
  }, []);

  const removeBlock = useCallback((index: number) => {
    setEditBlocks((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const addBlock = useCallback((block: Block) => {
    setEditBlocks((prev) => [...prev, block]);
  }, []);

  const moveBlock = useCallback((fromIndex: number, direction: "up" | "down") => {
    setEditBlocks((prev) => {
      const toIndex = direction === "up" ? fromIndex - 1 : fromIndex + 1;
      if (toIndex < 0 || toIndex >= prev.length) return prev;
      const next = [...prev];
      [next[fromIndex], next[toIndex]] = [next[toIndex], next[fromIndex]];
      return next;
    });
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64" data-testid="loading-comm-templates">
        <div className="text-muted-foreground">Loading templates...</div>
      </div>
    );
  }

  return (
    <div className="flex h-full overflow-hidden" data-testid="page-comm-templates">
      <aside className="hidden lg:flex flex-col w-64 border-r bg-muted/30 overflow-y-auto shrink-0">
        <div className="p-4 border-b">
          <div className="flex items-center gap-2 mb-3">
            <Phone className="w-4 h-4 text-[hsl(28,31%,46%)]" />
            <span className="text-xs font-semibold tracking-widest uppercase text-[hsl(28,31%,46%)]">
              Comm Templates
            </span>
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search templates..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 h-8 text-xs"
              data-testid="input-ct-search"
            />
          </div>
        </div>
        <nav className="flex-1 py-2 overflow-y-auto">
          {CATEGORY_ORDER.map((cat) => {
            const items = grouped[cat] || [];
            if (items.length === 0) return null;
            return (
              <div key={cat} className="mb-1">
                <div className="px-4 py-1.5 text-[9px] font-semibold tracking-[1.8px] uppercase text-muted-foreground/60">
                  {cat}
                </div>
                {items.map((s) => {
                  const isActive = activeSlug === s.slug;
                  const isFiltered = searchQuery && !filteredSlugs.has(s.slug);
                  return (
                    <button
                      key={s.slug}
                      onClick={() => scrollToSection(s.slug)}
                      className={`block w-full text-left px-4 py-1.5 text-[13px] border-l-2 transition-all ${
                        isFiltered
                          ? "opacity-30 border-transparent"
                          : isActive
                            ? "text-foreground font-medium bg-accent/50 border-[hsl(28,31%,46%)]"
                            : "text-muted-foreground hover:text-foreground hover:bg-accent/30 border-transparent hover:border-[hsl(28,31%,70%)]"
                      }`}
                      data-testid={`link-toc-${s.slug}`}
                    >
                      {s.title}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>
      </aside>

      <div ref={contentRef} className="flex-1 overflow-y-auto">
        <div className="lg:hidden sticky top-0 z-10 bg-background border-b">
          <div className="p-3">
            <div className="relative mb-2">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search templates..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 h-8 text-xs"
                data-testid="input-ct-search-mobile"
              />
            </div>
            <button
              onClick={() => setTocOpen(!tocOpen)}
              className="flex items-center gap-2 text-sm font-medium text-muted-foreground w-full"
              data-testid="button-toggle-toc"
            >
              {tocOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              Table of Contents
            </button>
          </div>
          {tocOpen && (
            <div className="border-t px-3 pb-3 max-h-64 overflow-y-auto bg-muted/20">
              {CATEGORY_ORDER.map((cat) => {
                const items = grouped[cat] || [];
                if (items.length === 0) return null;
                return (
                  <div key={cat} className="mt-2">
                    <div className="text-[9px] font-semibold tracking-[1.8px] uppercase text-muted-foreground/60 mb-1">
                      {cat}
                    </div>
                    {items.map((s) => (
                      <button
                        key={s.slug}
                        onClick={() => scrollToSection(s.slug)}
                        className={`block w-full text-left py-1 text-xs ${
                          activeSlug === s.slug ? "text-[hsl(28,31%,46%)] font-medium" : "text-muted-foreground"
                        }`}
                        data-testid={`link-toc-mobile-${s.slug}`}
                      >
                        {s.title}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="max-w-4xl mx-auto px-4 md:px-8 lg:px-12">
          <div className="py-8 md:py-12 border-b mb-8">
            <div className="text-[11px] font-semibold tracking-[1.5px] uppercase text-[hsl(28,31%,46%)] mb-3">
              Internal Reference
            </div>
            <h1
              className="text-3xl md:text-[38px] font-serif text-[hsl(209,16%,22%)] dark:text-foreground leading-tight mb-3"
              data-testid="text-ct-title"
            >
              Communication Templates
            </h1>
            <p className="text-base text-muted-foreground leading-relaxed max-w-xl">
              Pre-written responses for guest inquiries, reservations, payments,
              troubleshooting, and local information at Heaven's Cabins.
            </p>
          </div>

          {isAdmin && (
            <div className="mb-8">
              {showAddSection ? (
                <Card className="p-4 border-dashed" data-testid="form-add-section">
                  <div className="text-sm font-medium mb-3">New Template Section</div>
                  <div className="flex flex-col sm:flex-row gap-2 mb-3">
                    <Input
                      placeholder="Section title..."
                      value={newSectionTitle}
                      onChange={(e) => setNewSectionTitle(e.target.value)}
                      className="flex-1 text-sm"
                      data-testid="input-new-section-title"
                    />
                    <Select value={newSectionCategory} onValueChange={setNewSectionCategory}>
                      <SelectTrigger className="w-56" data-testid="select-new-section-category">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CATEGORY_ORDER.map((cat) => (
                          <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => {
                        if (newSectionTitle.trim()) {
                          createMutation.mutate({ title: newSectionTitle.trim(), category: newSectionCategory });
                        }
                      }}
                      disabled={!newSectionTitle.trim() || createMutation.isPending}
                      data-testid="button-create-section"
                    >
                      <Plus className="w-3.5 h-3.5 mr-1" />
                      {createMutation.isPending ? "Creating..." : "Create Section"}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => { setShowAddSection(false); setNewSectionTitle(""); }} data-testid="button-cancel-add-section">
                      Cancel
                    </Button>
                  </div>
                </Card>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowAddSection(true)}
                  className="border-dashed text-muted-foreground"
                  data-testid="button-add-section"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Add Section
                </Button>
              )}
            </div>
          )}

          {CATEGORY_ORDER.map((cat) => {
            const items = (grouped[cat] || []).filter((s) => filteredSlugs.has(s.slug) || !searchQuery);
            if (items.length === 0) return null;
            return (
              <div key={cat}>
                {items.map((section) => {
                  const blocks = parseBlocks(section.content);
                  const isEditing = editingId === section.id;

                  return (
                    <section
                      key={section.id}
                      ref={(el) => { sectionRefs.current[section.slug] = el; }}
                      data-slug={section.slug}
                      className="mb-12 scroll-mt-20"
                      data-testid={`section-${section.slug}`}
                    >
                      <div className="flex items-start justify-between gap-3 mb-5">
                        {isEditing ? (
                          <div className="flex items-center gap-3 flex-1">
                            <span className="w-1 h-6 bg-[hsl(28,31%,46%)] rounded-sm flex-shrink-0" />
                            <Input
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="text-xl md:text-[22px] font-serif h-auto py-1 border-dashed"
                              data-testid={`input-section-title-${section.slug}`}
                            />
                          </div>
                        ) : (
                          <h2 className="flex items-center gap-3 text-xl md:text-[26px] font-serif text-[hsl(209,16%,22%)] dark:text-foreground">
                            <span className="w-1 h-6 bg-[hsl(28,31%,46%)] rounded-sm flex-shrink-0" />
                            {section.title}
                          </h2>
                        )}
                        {isAdmin && !isEditing && (
                          <div className="flex items-center gap-1 shrink-0">
                            <div className="flex flex-col gap-0.5 mr-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => moveSection(section.id, "up")}
                                disabled={reorderMutation.isPending || sortedSections[0]?.id === section.id}
                                className="h-5 w-5 p-0 text-muted-foreground hover:text-foreground disabled:opacity-20"
                                data-testid={`button-section-up-${section.slug}`}
                              >
                                <ArrowUp className="w-3 h-3" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => moveSection(section.id, "down")}
                                disabled={reorderMutation.isPending || sortedSections[sortedSections.length - 1]?.id === section.id}
                                className="h-5 w-5 p-0 text-muted-foreground hover:text-foreground disabled:opacity-20"
                                data-testid={`button-section-down-${section.slug}`}
                              >
                                <ArrowDown className="w-3 h-3" />
                              </Button>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleEdit(section)}
                              className="text-muted-foreground hover:text-foreground"
                              data-testid={`button-edit-${section.slug}`}
                            >
                              <Pencil className="w-3.5 h-3.5 mr-1" />
                              Edit
                            </Button>
                          </div>
                        )}
                      </div>

                      {isEditing ? (
                        <div className="space-y-3">
                          {editBlocks.map((block, i) => (
                            <BlockEditor
                              key={i}
                              block={block}
                              index={i}
                              onChange={(updated) => updateBlock(i, updated)}
                              onRemove={() => removeBlock(i)}
                              onMoveUp={() => moveBlock(i, "up")}
                              onMoveDown={() => moveBlock(i, "down")}
                              isFirst={i === 0}
                              isLast={i === editBlocks.length - 1}
                            />
                          ))}
                          <AddBlockButton onAdd={addBlock} />
                          <div className="flex items-center justify-between pt-2 border-t">
                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                onClick={handleSave}
                                disabled={updateMutation.isPending}
                                data-testid={`button-save-${section.slug}`}
                              >
                                <Save className="w-3.5 h-3.5 mr-1" />
                                {updateMutation.isPending ? "Saving..." : "Save"}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setEditingId(null)}
                                data-testid={`button-cancel-${section.slug}`}
                              >
                                <X className="w-3.5 h-3.5 mr-1" />
                                Cancel
                              </Button>
                            </div>
                            {deleteConfirmId === section.id ? (
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-muted-foreground">Delete this section?</span>
                                <Button
                                  variant="destructive"
                                  size="sm"
                                  onClick={() => deleteMutation.mutate(section.id)}
                                  disabled={deleteMutation.isPending}
                                  data-testid={`button-confirm-delete-${section.slug}`}
                                >
                                  {deleteMutation.isPending ? "Deleting..." : "Yes, Delete"}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setDeleteConfirmId(null)}
                                  data-testid={`button-cancel-delete-${section.slug}`}
                                >
                                  No
                                </Button>
                              </div>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setDeleteConfirmId(section.id)}
                                className="text-muted-foreground hover:text-red-500"
                                data-testid={`button-delete-${section.slug}`}
                              >
                                <Trash2 className="w-3.5 h-3.5 mr-1" />
                                Delete Section
                              </Button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div>
                          {blocks.map((block, i) => (
                            <BlockRenderer key={i} block={block} />
                          ))}
                          {section.updatedAt && (
                            <div className="mt-4 flex items-center gap-1.5 text-[11px] text-muted-foreground/60">
                              <Clock className="w-3 h-3" />
                              Last updated {section.updatedAt}
                              {section.updatedBy && ` by ${section.updatedBy}`}
                            </div>
                          )}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
