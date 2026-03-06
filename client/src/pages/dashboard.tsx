import { useState, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { displayDate } from "@/lib/utils";
import { usePullToRefresh, PullToRefreshIndicator } from "@/hooks/use-pull-to-refresh";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Wrench,
  CheckCircle2,
  RefreshCw,
  AlertTriangle,
  Clock,
  Users,
  BarChart3,
  Layers,
  Building2,
  X,
} from "lucide-react";
import type { Cabin, MaintenanceLog, RecurringMaintenance, ValidationItem } from "@shared/schema";
import { parseRecurrencePattern, getNextDueDate, describePattern } from "@shared/recurrence";
import { PRIORITY_COLORS, STATUS_COLORS } from "@/lib/constants";
import { MultiSelectFilter } from "@/components/multi-select-filter";
import { DynamicDateFilter, EMPTY_DATE_FILTER, type DateFilterValue } from "@/components/dynamic-date-filter";
import { MobileFilterPanel } from "@/components/mobile-filter-panel";
import { Link } from "wouter";

interface DetailItem {
  cabin: string;
  cabinId?: string;
  task: string;
  extra?: string;
  status?: string | null;
  badge?: { text: string; className: string };
}

function DetailDialog({ title, items, open, onClose }: { title: string; items: DetailItem[]; open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" data-testid="detail-dialog-overlay">
      <div className="fixed inset-0 bg-black/60" onClick={onClose} />
      <div className="fixed inset-0 bg-background flex flex-col md:relative md:inset-auto md:rounded-lg md:shadow-lg md:border md:w-full md:max-w-lg md:mx-4 md:max-h-[70vh]" data-testid="detail-dialog">
        <div className="flex items-center justify-between p-4 border-b">
          <h3 className="text-sm font-semibold">{title}</h3>
          <Button variant="ghost" size="sm" className="h-6 w-6 p-0 mobile-touch-target" onClick={onClose} data-testid="button-close-detail">
            <X className="w-4 h-4" />
          </Button>
        </div>
        <div className="overflow-y-auto flex-1 p-4">
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No items</p>
          ) : (
            <div className="space-y-2">
              {items.map((item, i) => (
                <div key={i} className="flex items-start justify-between gap-3 py-2 border-b last:border-0">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{item.cabin}</p>
                    <p className="text-xs text-muted-foreground line-clamp-2">{item.task}</p>
                    {item.status && <p className="text-xs text-muted-foreground mt-0.5">Status: {item.status}</p>}
                    {item.extra && <p className="text-xs text-muted-foreground mt-0.5">{item.extra}</p>}
                  </div>
                  {item.badge && (
                    <Badge variant="secondary" className={`text-xs shrink-0 no-default-hover-elevate no-default-active-elevate ${item.badge.className}`}>{item.badge.text}</Badge>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-3 p-4 border-t">
          <Button onClick={onClose} className="w-full" data-testid="button-back-to-dashboard">Back to Dashboard</Button>
          <div className="text-xs text-muted-foreground text-center">{items.length} item{items.length !== 1 ? "s" : ""}</div>
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const handlePullRefresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["/api/maintenance-logs"] });
    await queryClient.invalidateQueries({ queryKey: ["/api/recurring-maintenance"] });
    await queryClient.invalidateQueries({ queryKey: ["/api/cabins"] });
  }, []);
  const { containerRef: pullRef, pullDistance, isRefreshing } = usePullToRefresh({ onRefresh: handlePullRefresh });

  const [filterCabins, setFilterCabins] = useState<string[]>([]);
  const [filterPeople, setFilterPeople] = useState<string[]>([]);
  const [filterPriorities, setFilterPriorities] = useState<string[]>([]);
  const [filterLogDate, setFilterLogDate] = useState<DateFilterValue>(EMPTY_DATE_FILTER);
  const [filterCompletedDate, setFilterCompletedDate] = useState<DateFilterValue>(EMPTY_DATE_FILTER);

  const [detailTitle, setDetailTitle] = useState("");
  const [detailItems, setDetailItems] = useState<DetailItem[]>([]);
  const [detailOpen, setDetailOpen] = useState(false);

  const showDetail = (title: string, items: DetailItem[]) => {
    setDetailTitle(title);
    setDetailItems(items);
    setDetailOpen(true);
  };

  const { data: cabins = [], isLoading: cabinsLoading } = useQuery<Cabin[]>({ queryKey: ["/api/cabins"] });
  const { data: logs = [], isLoading: logsLoading } = useQuery<MaintenanceLog[]>({ queryKey: ["/api/maintenance-logs"] });
  const { data: recurring = [], isLoading: recurringLoading } = useQuery<RecurringMaintenance[]>({ queryKey: ["/api/recurring-maintenance"] });
  const { data: people = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/people"] });
  const { data: priorities = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/priorities"] });

  const isLoading = cabinsLoading || logsLoading || recurringLoading;

  const cabinOptions = useMemo(() => {
    const ids = Array.from(new Set(logs.map((l) => l.cabinId))).filter(Boolean);
    return ids.map((id) => {
      const cab = cabins.find((c) => c.unitId === id);
      return { value: id, label: cab ? `${cab.name} - ${id}` : id };
    }).sort((a, b) => a.label.localeCompare(b.label));
  }, [logs, cabins]);

  const peopleOptions = useMemo(() => people.map((p) => ({ value: p.name, label: p.name })), [people]);
  const priorityOptions = useMemo(() => priorities.map((p) => ({ value: p.name, label: p.name })), [priorities]);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (filterCabins.length > 0 && !filterCabins.includes(log.cabinId)) return false;
      if (filterPeople.length > 0 && !filterPeople.includes(log.assignedTo || "")) return false;
      if (filterPriorities.length > 0 && !filterPriorities.includes(log.priority || "")) return false;
      if (filterLogDate.from && (log.logDate || "") < filterLogDate.from) return false;
      if (filterLogDate.to && (log.logDate || "") > filterLogDate.to) return false;
      if (filterCompletedDate.from && (log.completedDate || "") < filterCompletedDate.from) return false;
      if (filterCompletedDate.to && (log.completedDate || "") > filterCompletedDate.to) return false;
      return true;
    });
  }, [logs, filterCabins, filterPeople, filterPriorities, filterLogDate, filterCompletedDate]);

  const openLogs = useMemo(() => filteredLogs.filter((l) => l.status !== "Complete"), [filteredLogs]);
  const completedLogs = useMemo(() => filteredLogs.filter((l) => l.status === "Complete"), [filteredLogs]);
  const escalatedLogs = useMemo(() => openLogs.filter((l) => l.status === "Escalated"), [openLogs]);

  const byPriority = useMemo(() => {
    const map: Record<string, { open: number; completed: number }> = {};
    filteredLogs.forEach((l) => {
      const p = l.priority || "Unknown";
      if (!map[p]) map[p] = { open: 0, completed: 0 };
      if (l.status === "Complete") map[p].completed++;
      else map[p].open++;
    });
    return Object.entries(map).sort((a, b) => {
      const order = ["Emergency", "High", "Med", "Low", "Info"];
      return (order.indexOf(a[0]) === -1 ? 99 : order.indexOf(a[0])) - (order.indexOf(b[0]) === -1 ? 99 : order.indexOf(b[0]));
    });
  }, [filteredLogs]);

  const byPerson = useMemo(() => {
    const map: Record<string, { open: number; completed: number }> = {};
    filteredLogs.forEach((l) => {
      const p = l.assignedTo || "Unassigned";
      if (!map[p]) map[p] = { open: 0, completed: 0 };
      if (l.status === "Complete") map[p].completed++;
      else map[p].open++;
    });
    return Object.entries(map).sort((a, b) => (b[1].open + b[1].completed) - (a[1].open + a[1].completed));
  }, [filteredLogs]);

  const byStatus = useMemo(() => {
    const map: Record<string, number> = {};
    openLogs.forEach((l) => {
      const s = l.status || "Unknown";
      map[s] = (map[s] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [openLogs]);

  const byType = useMemo(() => {
    const map: Record<string, { open: number; completed: number }> = {};
    filteredLogs.forEach((l) => {
      const t = l.type || "Unspecified";
      if (!map[t]) map[t] = { open: 0, completed: 0 };
      if (l.status === "Complete") map[t].completed++;
      else map[t].open++;
    });
    return Object.entries(map).sort((a, b) => (b[1].open + b[1].completed) - (a[1].open + a[1].completed));
  }, [filteredLogs]);

  const topCabins = useMemo(() => {
    const map: Record<string, { open: number; completed: number; name: string }> = {};
    filteredLogs.forEach((l) => {
      if (!map[l.cabinId]) map[l.cabinId] = { open: 0, completed: 0, name: l.cabinName };
      if (l.status === "Complete") map[l.cabinId].completed++;
      else map[l.cabinId].open++;
    });
    return Object.entries(map)
      .sort((a, b) => b[1].open - a[1].open)
      .slice(0, 10);
  }, [filteredLogs]);

  const avgCompletionDays = useMemo(() => {
    const completed = filteredLogs.filter((l) => l.status === "Complete" && l.logDate && l.completedDate);
    if (completed.length === 0) return null;
    const totalDays = completed.reduce((sum, l) => {
      const start = new Date(l.logDate!);
      const end = new Date(l.completedDate!);
      return sum + Math.max(0, Math.round((end.getTime() - start.getTime()) / 86400000));
    }, 0);
    return Math.round((totalDays / completed.length) * 10) / 10;
  }, [filteredLogs]);

  const filteredRecurring = useMemo(() => {
    return recurring.filter((r) => {
      if (filterCabins.length > 0 && !filterCabins.includes(r.cabinId)) return false;
      if (filterPeople.length > 0 && !filterPeople.includes(r.assignedTo || "")) return false;
      if (filterPriorities.length > 0 && !filterPriorities.includes(r.priority || "")) return false;
      return true;
    });
  }, [recurring, filterCabins, filterPeople, filterPriorities]);

  const overdueRecurring = useMemo(() => {
    return filteredRecurring.filter((r) => {
      if (r.status !== "Active" || !r.lastDone) return false;
      const pattern = parseRecurrencePattern(r.recurrencePattern, r.recurrDays);
      if (!pattern) return false;
      const lastDone = new Date(r.lastDone);
      const nextDue = getNextDueDate(pattern, lastDone);
      return nextDue < new Date();
    });
  }, [filteredRecurring]);

  const recentCompleted = useMemo(() => {
    return [...completedLogs]
      .sort((a, b) => (b.completedDate || "").localeCompare(a.completedDate || ""))
      .slice(0, 8);
  }, [completedLogs]);

  const hasFilters = filterCabins.length > 0 || filterPeople.length > 0 || filterPriorities.length > 0 || filterLogDate.from !== "" || filterLogDate.to !== "" || filterCompletedDate.from !== "" || filterCompletedDate.to !== "";

  const clearFilters = () => {
    setFilterCabins([]);
    setFilterPeople([]);
    setFilterPriorities([]);
    setFilterLogDate(EMPTY_DATE_FILTER);
    setFilterCompletedDate(EMPTY_DATE_FILTER);
  };

  const logToDetail = (log: MaintenanceLog, extraInfo?: string): DetailItem => ({
    cabin: `${log.cabinName} - ${log.cabinId}`,
    cabinId: log.cabinId,
    task: log.description,
    status: log.status,
    extra: extraInfo || [log.assignedTo && `Assigned: ${log.assignedTo}`, log.priority && `Priority: ${log.priority}`].filter(Boolean).join(" · "),
  });

  const showOpenTasks = () => showDetail("Open Tasks", openLogs.map((l) => logToDetail(l)));
  const showCompletedTasks = () => showDetail("Completed Tasks", completedLogs.map((l) => logToDetail(l, [l.completedBy && `Completed by: ${l.completedBy}`, l.completedDate].filter(Boolean).join(" · "))));
  const showAvgDays = () => {
    const items = filteredLogs.filter((l) => l.status === "Complete" && l.logDate && l.completedDate).map((l) => {
      const days = Math.max(0, Math.round((new Date(l.completedDate!).getTime() - new Date(l.logDate!).getTime()) / 86400000));
      return logToDetail(l, `${days} day${days !== 1 ? "s" : ""} to complete · Completed by: ${l.completedBy || "—"}`);
    });
    showDetail("Completion Times", items);
  };
  const showActiveRecurring = () => {
    const active = filteredRecurring.filter((r) => r.status === "Active");
    showDetail("Active Recurring Tasks", active.map((r) => {
      const cabin = cabins.find((c) => c.unitId === r.cabinId);
      return {
        cabin: `${cabin?.name || "Cabin"} - ${r.cabinId}`,
        cabinId: r.cabinId,
        task: r.description,
        status: r.status,
        extra: [r.assignedTo && `Assigned: ${r.assignedTo}`, (() => { const p = parseRecurrencePattern(r.recurrencePattern, r.recurrDays); return p ? describePattern(p) : null; })()].filter(Boolean).join(" · "),
      };
    }));
  };
  const showOverdueRecurring = () => {
    showDetail("Overdue Recurring Tasks", overdueRecurring.map((r) => {
      const cabin = cabins.find((c) => c.unitId === r.cabinId);
      const pattern = parseRecurrencePattern(r.recurrencePattern, r.recurrDays);
      const lastDone = r.lastDone ? new Date(r.lastDone) : null;
      const daysOverdue = lastDone && pattern ? Math.floor((Date.now() - getNextDueDate(pattern, lastDone).getTime()) / 86400000) : 0;
      const patternDesc = pattern ? describePattern(pattern) : undefined;
      return {
        cabin: `${cabin?.name || "Cabin"} - ${r.cabinId}`,
        cabinId: r.cabinId,
        task: r.description,
        status: r.status,
        extra: [r.assignedTo && `Assigned: ${r.assignedTo}`, patternDesc].filter(Boolean).join(" · "),
        badge: { text: `${daysOverdue}d overdue`, className: "bg-red-100 text-red-800" },
      };
    }));
  };
  const showEscalated = () => {
    showDetail("Escalated Tasks", escalatedLogs.map((l) => {
      const daysOpen = l.logDate ? Math.floor((Date.now() - new Date(l.logDate).getTime()) / 86400000) : 0;
      return {
        ...logToDetail(l),
        badge: { text: `${daysOpen}d open`, className: "bg-rose-100 text-rose-800" },
      };
    }));
  };

  const showPriorityDetail = (priority: string) => {
    const items = filteredLogs.filter((l) => (l.priority || "Unknown") === priority);
    showDetail(`${priority} Priority Tasks`, items.map((l) => logToDetail(l)));
  };
  const showPersonDetail = (person: string) => {
    const items = filteredLogs.filter((l) => (l.assignedTo || "Unassigned") === person);
    showDetail(`Tasks: ${person}`, items.map((l) => logToDetail(l)));
  };
  const showStatusDetail = (status: string) => {
    const items = openLogs.filter((l) => (l.status || "Unknown") === status);
    showDetail(`${status} Tasks`, items.map((l) => logToDetail(l)));
  };
  const showTypeDetail = (type: string) => {
    const items = filteredLogs.filter((l) => (l.type || "Unspecified") === type);
    showDetail(`${type} Tasks`, items.map((l) => logToDetail(l)));
  };
  const showCabinDetail = (cabinId: string, cabinName: string) => {
    const items = filteredLogs.filter((l) => l.cabinId === cabinId);
    showDetail(`${cabinName} (${cabinId})`, items.map((l) => logToDetail(l)));
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-12 w-full" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-48" />)}
        </div>
      </div>
    );
  }

  return (
    <div ref={pullRef} className="p-3 md:p-6 space-y-4 md:space-y-6 overflow-auto">
      <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} />
      <div>
        <h1 className="text-lg md:text-2xl font-bold tracking-tight" data-testid="text-dashboard-title">Dashboard</h1>
        <p className="text-sm text-muted-foreground mt-1">Overview of all maintenance activity across Heaven's Cabins</p>
      </div>

      <MobileFilterPanel activeFilterCount={
        (filterCabins.length > 0 ? 1 : 0) + (filterPeople.length > 0 ? 1 : 0) + (filterPriorities.length > 0 ? 1 : 0) +
        (filterLogDate.from !== "" || filterLogDate.to !== "" ? 1 : 0) + (filterCompletedDate.from !== "" || filterCompletedDate.to !== "" ? 1 : 0)
      }>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 flex-wrap">
              <MultiSelectFilter label="All Cabins" options={cabinOptions} selected={filterCabins} onChange={setFilterCabins} testId="dash-filter-cabin" searchable />
              <MultiSelectFilter label="All People" options={peopleOptions} selected={filterPeople} onChange={setFilterPeople} testId="dash-filter-person" />
              <MultiSelectFilter label="All Priorities" options={priorityOptions} selected={filterPriorities} onChange={setFilterPriorities} testId="dash-filter-priority" />
              <DynamicDateFilter label="Log Date" value={filterLogDate} onChange={setFilterLogDate} testId="dash-filter-logdate" />
              <DynamicDateFilter label="Completed Date" value={filterCompletedDate} onChange={setFilterCompletedDate} testId="dash-filter-completed" />
              {hasFilters && (
                <button onClick={clearFilters} className="text-xs text-primary hover:underline ml-2" data-testid="dash-clear-filters">Clear all filters</button>
              )}
            </div>
          </CardContent>
        </Card>
      </MobileFilterPanel>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={showOpenTasks} data-testid="stat-card-open">
          <CardContent className="p-3 md:p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">Open Tasks</p>
              <Wrench className="w-4 h-4 text-orange-500" />
            </div>
            <p className="text-2xl md:text-3xl font-bold mt-2" data-testid="text-stat-open">{openLogs.length}</p>
            <p className="text-[10px] text-muted-foreground mt-1">Click for details</p>
          </CardContent>
        </Card>
        <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={showCompletedTasks} data-testid="stat-card-completed">
          <CardContent className="p-3 md:p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">Completed Tasks</p>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>
            <p className="text-2xl md:text-3xl font-bold mt-2" data-testid="text-stat-completed">{completedLogs.length}</p>
            <p className="text-[10px] text-muted-foreground mt-1">Click for details</p>
          </CardContent>
        </Card>
        <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={showAvgDays} data-testid="stat-card-avg-days">
          <CardContent className="p-3 md:p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">Avg Days to Complete</p>
              <Clock className="w-4 h-4 text-blue-500" />
            </div>
            <p className="text-2xl md:text-3xl font-bold mt-2" data-testid="text-stat-avg-days">{avgCompletionDays !== null ? avgCompletionDays : "—"}</p>
            <p className="text-[10px] text-muted-foreground mt-1">Click for details</p>
          </CardContent>
        </Card>
        <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={showActiveRecurring} data-testid="stat-card-recurring">
          <CardContent className="p-3 md:p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">Active Recurring</p>
              <RefreshCw className="w-4 h-4 text-blue-500" />
            </div>
            <p className="text-2xl md:text-3xl font-bold mt-2" data-testid="text-stat-recurring">{filteredRecurring.filter((r) => r.status === "Active").length}</p>
            <p className="text-[10px] text-muted-foreground mt-1">Click for details</p>
          </CardContent>
        </Card>
        <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={showOverdueRecurring} data-testid="stat-card-overdue">
          <CardContent className="p-3 md:p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">Overdue Recurring</p>
              <AlertTriangle className="w-4 h-4 text-red-500" />
            </div>
            <p className="text-2xl md:text-3xl font-bold mt-2 text-red-600" data-testid="text-stat-overdue">{overdueRecurring.length}</p>
            <p className="text-[10px] text-muted-foreground mt-1">Click for details</p>
          </CardContent>
        </Card>
        <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={showEscalated} data-testid="stat-card-escalated">
          <CardContent className="p-3 md:p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">Escalated</p>
              <AlertTriangle className="w-4 h-4 text-rose-500" />
            </div>
            <p className="text-2xl md:text-3xl font-bold mt-2 text-rose-600" data-testid="text-stat-escalated">{escalatedLogs.length}</p>
            <p className="text-[10px] text-muted-foreground mt-1">Click for details</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-orange-500" />
              Tasks by Priority
            </CardTitle>
          </CardHeader>
          <CardContent>
            {byPriority.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">No tasks match current filters</p>
            ) : (
              <div className="space-y-3">
                {byPriority.map(([priority, counts]) => {
                  const total = counts.open + counts.completed;
                  const maxTotal = Math.max(...byPriority.map(([, c]) => c.open + c.completed), 1);
                  return (
                    <div key={priority} className="cursor-pointer hover:bg-muted/50 rounded px-1 -mx-1 transition-colors" onClick={() => showPriorityDetail(priority)} data-testid={`priority-bar-${priority}`}>
                      <div className="flex items-center justify-between mb-1">
                        <Badge variant="secondary" className={`text-xs no-default-hover-elevate no-default-active-elevate ${PRIORITY_COLORS[priority] || ""}`}>{priority}</Badge>
                        <span className="text-xs text-muted-foreground">{counts.open} open · {counts.completed} done</span>
                      </div>
                      <div className="w-full bg-muted rounded-full h-2.5 overflow-hidden">
                        <div className="h-full flex">
                          <div className="bg-orange-400 h-full transition-all" style={{ width: `${(counts.open / maxTotal) * 100}%` }} />
                          <div className="bg-emerald-400 h-full transition-all" style={{ width: `${(counts.completed / maxTotal) * 100}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div className="flex items-center gap-4 text-xs text-muted-foreground pt-1">
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-orange-400 inline-block" /> Open</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" /> Completed</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-500" />
              Workload by Person
            </CardTitle>
          </CardHeader>
          <CardContent>
            {byPerson.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">No tasks match current filters</p>
            ) : (
              <div className="space-y-3">
                {byPerson.map(([person, counts]) => {
                  const maxTotal = Math.max(...byPerson.map(([, c]) => c.open + c.completed), 1);
                  return (
                    <div key={person} className="cursor-pointer hover:bg-muted/50 rounded px-1 -mx-1 transition-colors" onClick={() => showPersonDetail(person)} data-testid={`person-bar-${person}`}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-medium">{person}</span>
                        <span className="text-xs text-muted-foreground">{counts.open} open · {counts.completed} done</span>
                      </div>
                      <div className="w-full bg-muted rounded-full h-2.5 overflow-hidden">
                        <div className="h-full flex">
                          <div className="bg-orange-400 h-full transition-all" style={{ width: `${(counts.open / maxTotal) * 100}%` }} />
                          <div className="bg-emerald-400 h-full transition-all" style={{ width: `${(counts.completed / maxTotal) * 100}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Layers className="w-4 h-4 text-purple-500" />
              Open Tasks by Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            {byStatus.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">No open tasks match current filters</p>
            ) : (
              <div className="space-y-2">
                {byStatus.map(([status, count]) => (
                  <div key={status} className="flex items-center justify-between py-1.5 border-b last:border-0 cursor-pointer hover:bg-muted/50 rounded px-1 -mx-1 transition-colors" onClick={() => showStatusDetail(status)} data-testid={`status-row-${status}`}>
                    <Badge variant="secondary" className={`text-xs no-default-hover-elevate no-default-active-elevate ${STATUS_COLORS[status] || ""}`}>{status}</Badge>
                    <span className="text-sm font-semibold">{count}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Wrench className="w-4 h-4 text-cyan-500" />
              Tasks by Type
            </CardTitle>
          </CardHeader>
          <CardContent>
            {byType.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">No tasks match current filters</p>
            ) : (
              <div className="space-y-2">
                {byType.map(([type, counts]) => (
                  <div key={type} className="flex items-center justify-between py-1.5 border-b last:border-0 cursor-pointer hover:bg-muted/50 rounded px-1 -mx-1 transition-colors" onClick={() => showTypeDetail(type)} data-testid={`type-row-${type}`}>
                    <span className="text-sm font-medium">{type}</span>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-orange-600 font-medium">{counts.open} open</span>
                      <span className="text-xs text-emerald-600 font-medium">{counts.completed} done</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Building2 className="w-4 h-4 text-slate-500" />
              Top Cabins by Open Tasks
            </CardTitle>
            <span className="text-xs text-muted-foreground">Top 10</span>
          </CardHeader>
          <CardContent>
            {topCabins.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">No tasks match current filters</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                {topCabins.map(([cabinId, data]) => {
                  const maxOpen = Math.max(...topCabins.map(([, d]) => d.open), 1);
                  return (
                    <div key={cabinId} className="flex items-center gap-3 py-1 cursor-pointer hover:bg-muted/50 rounded px-1 -mx-1 transition-colors" onClick={() => showCabinDetail(cabinId, data.name)} data-testid={`cabin-bar-${cabinId}`}>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between mb-0.5">
                          <span className="text-xs font-medium truncate">{data.name} ({cabinId})</span>
                          <span className="text-xs text-muted-foreground ml-2 shrink-0">{data.open} open · {data.completed} done</span>
                        </div>
                        <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                          <div className="bg-orange-400 h-full transition-all rounded-full" style={{ width: `${(data.open / maxOpen) * 100}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-500" />
              Escalated Tasks
            </CardTitle>
            <Badge variant="secondary" className="text-xs bg-rose-100 text-rose-800">{escalatedLogs.length}</Badge>
          </CardHeader>
          <CardContent className="space-y-2">
            {escalatedLogs.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">No escalated tasks</p>
            ) : (
              escalatedLogs.slice(0, 10).map((log) => {
                const daysEscalated = log.logDate ? Math.floor((Date.now() - new Date(log.logDate).getTime()) / 86400000) : 0;
                return (
                  <div key={log.id} className="flex items-start justify-between gap-3 py-2 border-b last:border-0 flex-wrap" data-testid={`card-escalated-${log.id}`}>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">{log.cabinName}</p>
                      <p className="text-xs text-muted-foreground line-clamp-1">{log.description}</p>
                      {log.assignedTo && <p className="text-xs text-muted-foreground">Assigned to {log.assignedTo}</p>}
                    </div>
                    <Badge variant="secondary" className="text-xs shrink-0 no-default-hover-elevate no-default-active-elevate bg-rose-100 text-rose-800">{daysEscalated}d open</Badge>
                  </div>
                );
              })
            )}
            {escalatedLogs.length > 10 && (
              <p className="text-xs text-muted-foreground text-center pt-2">And {escalatedLogs.length - 10} more...</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-500" />
              Overdue Recurring Tasks
            </CardTitle>
            <Badge variant="secondary" className="text-xs">{overdueRecurring.length}</Badge>
          </CardHeader>
          <CardContent className="space-y-2">
            {overdueRecurring.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">All recurring tasks are on schedule</p>
            ) : (
              overdueRecurring.slice(0, 8).map((task) => {
                const lastDone = task.lastDone ? new Date(task.lastDone) : null;
                const daysOverdue = lastDone && task.recurrDays ? Math.floor((Date.now() - lastDone.getTime() - task.recurrDays * 86400000) / 86400000) : 0;
                return (
                  <div key={task.id} className="flex items-start justify-between gap-3 py-2 border-b last:border-0 flex-wrap" data-testid={`card-overdue-${task.id}`}>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">Cabin {task.cabinId}</p>
                      <p className="text-xs text-muted-foreground line-clamp-1">{task.description}</p>
                    </div>
                    <Badge variant="secondary" className="text-xs shrink-0 no-default-hover-elevate no-default-active-elevate bg-red-100 text-red-800">{daysOverdue}d overdue</Badge>
                  </div>
                );
              })
            )}
            {overdueRecurring.length > 8 && (
              <Link href="/recurring" className="block text-xs text-primary text-center pt-2" data-testid="link-view-all-overdue">
                View all {overdueRecurring.length} overdue tasks
              </Link>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              Recently Completed
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {recentCompleted.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">No completed tasks match current filters</p>
            ) : (
              recentCompleted.map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-3 py-2 border-b last:border-0 flex-wrap" data-testid={`card-recent-completed-${log.id}`}>
                  <div className="flex items-center gap-3 flex-1 min-w-0 flex-wrap">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{log.cabinName}</p>
                      <p className="text-xs text-muted-foreground line-clamp-1">{log.description}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {log.completedDate && <span className="text-xs text-muted-foreground">{displayDate(log.completedDate)}</span>}
                    {log.completedBy && <span className="text-xs text-muted-foreground">by {log.completedBy}</span>}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <DetailDialog title={detailTitle} items={detailItems} open={detailOpen} onClose={() => setDetailOpen(false)} />
    </div>
  );
}
