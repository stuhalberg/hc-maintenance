import { useState, useCallback, useRef, useEffect } from "react";

export function useColumnResize(pageKey: string) {
  const storageKey = `col-resize-${pageKey}`;

  const [widths, setWidths] = useState<Record<string, number>>(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) return JSON.parse(stored);
    } catch {}
    return {};
  });

  const [isDragging, setIsDragging] = useState(false);

  const dragRef = useRef<{
    key: string;
    startX: number;
    startWidth: number;
  } | null>(null);

  const persist = useCallback(
    (next: Record<string, number>) => {
      localStorage.setItem(storageKey, JSON.stringify(next));
    },
    [storageKey]
  );

  const getWidth = useCallback(
    (key: string): number | undefined => {
      return widths[key];
    },
    [widths]
  );

  const onMouseDown = useCallback(
    (key: string, e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const th = (e.target as HTMLElement).closest("th");
      if (!th) return;
      const startWidth = th.getBoundingClientRect().width;
      dragRef.current = { key, startX: e.clientX, startWidth };
      setIsDragging(true);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    },
    []
  );

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      const { key, startX, startWidth } = dragRef.current;
      const diff = e.clientX - startX;
      const newWidth = Math.max(40, startWidth + diff);
      setWidths((prev) => {
        const next = { ...prev, [key]: newWidth };
        return next;
      });
    };

    const onMouseUp = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      setIsDragging(false);
      const suppressClick = (e: MouseEvent) => {
        e.stopPropagation();
        e.preventDefault();
        window.removeEventListener("click", suppressClick, true);
      };
      window.addEventListener("click", suppressClick, true);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      setWidths((prev) => {
        persist(prev);
        return prev;
      });
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [persist]);

  const onDoubleClick = useCallback(
    (key: string) => {
      setWidths((prev) => {
        const next = { ...prev };
        delete next[key];
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const resetWidths = useCallback(() => {
    localStorage.removeItem(storageKey);
    setWidths({});
  }, [storageKey]);

  return { widths, getWidth, onMouseDown, onDoubleClick, resetWidths, isDragging };
}
