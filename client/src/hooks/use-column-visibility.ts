import { useState, useCallback, useMemo } from "react";

export type ColumnDef = {
  key: string;
  label: string;
  defaultVisible?: boolean;
};

export function useColumnVisibility(pageKey: string, columns: ColumnDef[]) {
  const storageKey = `col-vis-${pageKey}`;

  const [visibility, setVisibility] = useState<Record<string, boolean>>(() => {
    const defaults: Record<string, boolean> = {};
    columns.forEach((c) => {
      defaults[c.key] = c.defaultVisible !== false;
    });
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        const storedKeys = Object.keys(parsed).sort().join(",");
        const defaultKeys = Object.keys(defaults).sort().join(",");
        if (storedKeys === defaultKeys) {
          const defaultsJson = JSON.stringify(columns.filter(c => c.defaultVisible === false).map(c => c.key).sort());
          const versionKey = `${storageKey}-v`;
          const storedVersion = localStorage.getItem(versionKey);
          if (storedVersion !== defaultsJson) {
            localStorage.setItem(versionKey, defaultsJson);
            localStorage.removeItem(storageKey);
            return defaults;
          }
          return parsed;
        }
      }
    } catch {}
    return defaults;
  });

  const toggle = useCallback(
    (key: string) => {
      setVisibility((prev) => {
        const next = { ...prev, [key]: !prev[key] };
        localStorage.setItem(storageKey, JSON.stringify(next));
        return next;
      });
    },
    [storageKey]
  );

  const showAll = useCallback(() => {
    const next: Record<string, boolean> = {};
    columns.forEach((c) => (next[c.key] = true));
    localStorage.setItem(storageKey, JSON.stringify(next));
    setVisibility(next);
  }, [columns, storageKey]);

  const hideAll = useCallback(() => {
    const next: Record<string, boolean> = {};
    columns.forEach((c) => (next[c.key] = false));
    localStorage.setItem(storageKey, JSON.stringify(next));
    setVisibility(next);
  }, [columns, storageKey]);

  const resetDefaults = useCallback(() => {
    const next: Record<string, boolean> = {};
    columns.forEach((c) => (next[c.key] = c.defaultVisible !== false));
    localStorage.setItem(storageKey, JSON.stringify(next));
    setVisibility(next);
  }, [columns, storageKey]);

  const isVisible = useCallback(
    (key: string) => visibility[key] !== false,
    [visibility]
  );

  const visibleCount = useMemo(
    () => columns.filter((c) => visibility[c.key] !== false).length,
    [columns, visibility]
  );

  return { visibility, toggle, showAll, hideAll, resetDefaults, isVisible, visibleCount, columns };
}
