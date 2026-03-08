import { useState, useRef, useEffect, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { PolicySection } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Search,
  Pencil,
  Save,
  X,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
} from "lucide-react";

const CATEGORY_ORDER = ["Reservations", "Operations", "Procedures"];

function useUserRole() {
  const { data } = useQuery<{ role: string }>({ queryKey: ["/api/auth/me"] });
  return data?.role || "";
}

export default function PoliciesPage() {
  const { toast } = useToast();
  const role = useUserRole();
  const isAdmin = role === "Administrator";
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const [tocOpen, setTocOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  const { data: sections = [], isLoading } = useQuery<PolicySection[]>({
    queryKey: ["/api/policies"],
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, content }: { id: number; content: string }) => {
      const res = await apiRequest("PATCH", `/api/policies/${id}`, { content });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/policies"] });
      setEditingId(null);
      toast({ title: "Section updated", description: "Policy content saved successfully." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to save changes.", variant: "destructive" });
    },
  });

  const grouped = useMemo(() => {
    const map: Record<string, PolicySection[]> = {};
    for (const cat of CATEGORY_ORDER) map[cat] = [];
    for (const s of sections) {
      if (!map[s.category]) map[s.category] = [];
      map[s.category].push(s);
    }
    return map;
  }, [sections]);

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

  const scrollToSection = (slug: string) => {
    const el = sectionRefs.current[slug];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      setTocOpen(false);
    }
  };

  const handleEdit = (section: PolicySection) => {
    setEditingId(section.id);
    setEditContent(section.content);
  };

  const handleSave = () => {
    if (editingId === null) return;
    updateMutation.mutate({ id: editingId, content: editContent });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64" data-testid="loading-policies">
        <div className="text-muted-foreground">Loading policies...</div>
      </div>
    );
  }

  return (
    <div className="flex h-full overflow-hidden" data-testid="page-policies">
      <style>{policyStyles}</style>

      {/* Desktop TOC */}
      <aside className="hidden lg:flex flex-col w-64 border-r bg-muted/30 overflow-y-auto shrink-0">
        <div className="p-4 border-b">
          <div className="flex items-center gap-2 mb-3">
            <FileText className="w-4 h-4 text-amber-600" />
            <span className="text-xs font-semibold tracking-widest uppercase text-amber-600">
              Policy & Procedures
            </span>
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search docs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 h-8 text-xs"
              data-testid="input-policy-search"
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
                            ? "text-foreground font-medium bg-accent/50 border-amber-500"
                            : "text-muted-foreground hover:text-foreground hover:bg-accent/30 border-transparent hover:border-amber-300"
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

      {/* Main Content */}
      <div ref={contentRef} className="flex-1 overflow-y-auto">
        {/* Mobile TOC */}
        <div className="lg:hidden sticky top-0 z-10 bg-background border-b">
          <div className="p-3">
            <div className="relative mb-2">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search policies..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 h-8 text-xs"
                data-testid="input-policy-search-mobile"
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
                          activeSlug === s.slug ? "text-amber-600 font-medium" : "text-muted-foreground"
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

        {/* Page Header */}
        <div className="max-w-4xl mx-auto px-4 md:px-8 lg:px-12">
          <div className="py-8 md:py-12 border-b mb-8">
            <div className="text-[11px] font-semibold tracking-[1.5px] uppercase text-amber-600 mb-3">
              Internal Reference
            </div>
            <h1
              className="text-3xl md:text-[38px] font-serif text-[#1C2B1A] dark:text-foreground leading-tight mb-3"
              data-testid="text-policy-title"
            >
              Policy & Procedures
            </h1>
            <p className="text-base text-muted-foreground leading-relaxed max-w-xl">
              Operational guidelines for managing reservations, guest communication,
              payments, vendor coordination, and property maintenance at Heaven's Cabins.
            </p>
          </div>

          {/* Sections */}
          {CATEGORY_ORDER.map((cat) => {
            const items = (grouped[cat] || []).filter((s) => filteredSlugs.has(s.slug) || !searchQuery);
            if (items.length === 0) return null;
            return (
              <div key={cat}>
                {items.map((section) => (
                  <section
                    key={section.id}
                    ref={(el) => { sectionRefs.current[section.slug] = el; }}
                    data-slug={section.slug}
                    className="policy-section mb-12 scroll-mt-20"
                    data-testid={`section-${section.slug}`}
                  >
                    <div className="flex items-start justify-between gap-3 mb-5">
                      <h2 className="flex items-center gap-3 text-xl md:text-[26px] font-serif text-[#1C2B1A] dark:text-foreground">
                        <span className="w-1 h-6 bg-amber-500 rounded-sm flex-shrink-0" />
                        {section.title}
                      </h2>
                      {isAdmin && editingId !== section.id && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEdit(section)}
                          className="text-muted-foreground hover:text-foreground shrink-0"
                          data-testid={`button-edit-${section.slug}`}
                        >
                          <Pencil className="w-3.5 h-3.5 mr-1" />
                          Edit
                        </Button>
                      )}
                    </div>

                    {editingId === section.id ? (
                      <div className="space-y-3">
                        <Textarea
                          value={editContent}
                          onChange={(e) => setEditContent(e.target.value)}
                          rows={20}
                          className="font-mono text-xs"
                          data-testid={`textarea-edit-${section.slug}`}
                        />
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
                      </div>
                    ) : (
                      <div className="policy-content">
                        <div dangerouslySetInnerHTML={{ __html: section.content }} />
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
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const policyStyles = `
  .policy-content p {
    font-size: 14.5px;
    line-height: 1.75;
    margin-bottom: 12px;
  }

  .policy-content code {
    font-family: ui-monospace, monospace;
    font-size: 12.5px;
    background: hsl(var(--muted));
    padding: 2px 6px;
    border-radius: 4px;
  }

  .policy-content .sub-title {
    font-size: 16px;
    font-weight: 600;
    color: hsl(var(--foreground));
    margin: 24px 0 10px;
    padding-bottom: 6px;
    border-bottom: 1px solid hsl(var(--border));
  }

  .policy-content .sub-sub {
    font-size: 13px;
    font-weight: 600;
    color: #B5741A;
    text-transform: uppercase;
    letter-spacing: 0.8px;
    margin: 18px 0 8px;
  }

  .policy-content .steps {
    counter-reset: step;
    list-style: none;
    padding: 0;
    margin: 12px 0;
  }

  .policy-content .steps li {
    counter-increment: step;
    display: flex;
    gap: 14px;
    margin-bottom: 12px;
    font-size: 14px;
    line-height: 1.65;
    align-items: flex-start;
  }

  .policy-content .steps li::before {
    content: counter(step);
    min-width: 24px;
    height: 24px;
    background: #1C2B1A;
    color: white;
    font-size: 11px;
    font-weight: 600;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    margin-top: 1px;
  }

  .dark .policy-content .steps li::before {
    background: hsl(var(--primary));
  }

  .policy-content .steps.compact li {
    margin-bottom: 8px;
  }

  .policy-content .bullets {
    list-style: none;
    padding: 0;
    margin: 10px 0;
  }

  .policy-content .bullets li {
    padding: 6px 0 6px 20px;
    position: relative;
    font-size: 14px;
    line-height: 1.65;
  }

  .policy-content .bullets li::before {
    content: '▸';
    position: absolute;
    left: 0;
    color: #B5741A;
    font-size: 11px;
    top: 8px;
  }

  .policy-content .callout {
    border-radius: 10px;
    padding: 16px 20px;
    margin: 16px 0;
    font-size: 13.5px;
    line-height: 1.65;
    display: flex;
    gap: 12px;
    align-items: flex-start;
  }

  .policy-content .callout-icon {
    flex-shrink: 0;
    font-size: 16px;
    margin-top: 1px;
  }

  .policy-content .callout.warning {
    background: #FEF3E2;
    border: 1px solid #F5CFA0;
    color: #7A4A10;
  }

  .policy-content .callout.info {
    background: #EDF4EC;
    border: 1px solid #B8D4B5;
    color: #2D4A2A;
  }

  .policy-content .callout.danger {
    background: #FEF2F2;
    border: 1px solid #FECACA;
    color: #7F1D1D;
  }

  .dark .policy-content .callout.warning {
    background: hsl(30 50% 15%);
    border-color: hsl(30 40% 30%);
    color: hsl(30 70% 70%);
  }

  .dark .policy-content .callout.info {
    background: hsl(120 20% 15%);
    border-color: hsl(120 20% 30%);
    color: hsl(120 30% 70%);
  }

  .dark .policy-content .callout.danger {
    background: hsl(0 30% 15%);
    border-color: hsl(0 30% 30%);
    color: hsl(0 50% 70%);
  }

  .policy-content .policy-box {
    background: #1C2B1A;
    color: #F5F0E8;
    border-radius: 12px;
    padding: 24px 28px;
    margin: 16px 0;
  }

  .policy-content .policy-box .policy-label {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 2px;
    text-transform: uppercase;
    color: #E8A83A;
    margin-bottom: 10px;
  }

  .policy-content .policy-box p {
    color: rgba(245, 240, 232, 0.85);
    font-size: 14px;
    margin-bottom: 8px;
  }

  .policy-content .policy-box p:last-child {
    margin-bottom: 0;
  }

  .policy-content .sys-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
    margin: 12px 0;
  }

  @media (max-width: 768px) {
    .policy-content .sys-grid {
      grid-template-columns: repeat(2, 1fr);
    }
  }

  @media (max-width: 480px) {
    .policy-content .sys-grid {
      grid-template-columns: 1fr;
    }
  }

  .policy-content .sys-card {
    background: hsl(var(--card));
    border: 1px solid hsl(var(--border));
    border-radius: 10px;
    padding: 14px 16px;
  }

  .policy-content .sys-name {
    font-weight: 600;
    font-size: 13px;
    color: hsl(var(--foreground));
    margin-bottom: 3px;
  }

  .policy-content .sys-desc {
    font-size: 11.5px;
    color: hsl(var(--muted-foreground));
    line-height: 1.4;
  }

  .policy-content .vendor-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin: 12px 0;
  }

  @media (max-width: 640px) {
    .policy-content .vendor-grid {
      grid-template-columns: 1fr;
    }
  }

  .policy-content .vendor-tag {
    background: hsl(var(--muted));
    border: 1px solid hsl(var(--border));
    border-radius: 8px;
    padding: 10px 14px;
    font-size: 13px;
    font-weight: 500;
  }

  .policy-content .vendor-num {
    font-size: 10px;
    font-family: ui-monospace, monospace;
    color: hsl(var(--muted-foreground));
    display: block;
    margin-bottom: 2px;
  }

  .policy-content .card {
    background: hsl(var(--card));
    border: 1px solid hsl(var(--border));
    border-radius: 12px;
    padding: 24px;
    margin-bottom: 16px;
  }

  .policy-content .card-title {
    font-weight: 600;
    font-size: 14px;
    margin-bottom: 12px;
  }

  .policy-content .message-template {
    background: hsl(var(--card));
    border: 1px solid hsl(var(--border));
    border-left: 3px solid hsl(var(--muted-foreground));
    border-radius: 0 10px 10px 0;
    padding: 16px 20px;
    font-size: 13.5px;
    line-height: 1.7;
    margin: 12px 0;
    font-style: italic;
  }

  .policy-content a {
    color: #B5741A;
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .policy-content a:hover {
    color: #8A5A14;
  }
`;
