import { useRef, useEffect, useState, useCallback } from "react";
import { useIsMobile } from "./use-mobile";

interface UsePullToRefreshOptions {
  onRefresh: () => Promise<void>;
  threshold?: number;
  maxPull?: number;
}

export function usePullToRefresh({ onRefresh, threshold = 80, maxPull = 120 }: UsePullToRefreshOptions) {
  const isMobile = useIsMobile();
  const containerRef = useRef<HTMLDivElement>(null);
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const startYRef = useRef<number | null>(null);
  const pullingRef = useRef(false);
  const pullDistanceRef = useRef(0);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setIsRefreshing(false);
      setPullDistance(0);
      pullDistanceRef.current = 0;
    }
  }, [onRefresh]);

  useEffect(() => {
    if (!isMobile || !containerRef.current) return;

    const el = containerRef.current;

    const onTouchStart = (e: TouchEvent) => {
      if (isRefreshing) return;
      if (el.scrollTop <= 0) {
        startYRef.current = e.touches[0].clientY;
        pullingRef.current = false;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (startYRef.current === null || isRefreshing) return;

      const currentY = e.touches[0].clientY;
      const diff = currentY - startYRef.current;

      if (diff > 0 && el.scrollTop <= 0) {
        pullingRef.current = true;
        const distance = Math.min(diff * 0.5, maxPull);
        setPullDistance(distance);
        pullDistanceRef.current = distance;
        if (distance > 10) {
          e.preventDefault();
        }
      } else {
        if (pullingRef.current) {
          setPullDistance(0);
          pullDistanceRef.current = 0;
        }
        startYRef.current = null;
        pullingRef.current = false;
      }
    };

    const onTouchEnd = () => {
      if (startYRef.current === null) return;
      startYRef.current = null;

      if (pullingRef.current && pullDistanceRef.current >= threshold) {
        handleRefresh();
      } else {
        setPullDistance(0);
        pullDistanceRef.current = 0;
      }
      pullingRef.current = false;
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd, { passive: true });

    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
    };
  }, [isMobile, isRefreshing, threshold, maxPull, handleRefresh]);

  return {
    containerRef,
    pullDistance,
    isRefreshing,
    isMobile,
  };
}

export function PullToRefreshIndicator({ pullDistance, isRefreshing, threshold = 80 }: { pullDistance: number; isRefreshing: boolean; threshold?: number }) {
  if (pullDistance === 0 && !isRefreshing) return null;

  const progress = Math.min(pullDistance / threshold, 1);
  const rotation = pullDistance * 3;

  return (
    <div
      className="flex items-center justify-center overflow-hidden transition-all md:hidden"
      style={{ height: isRefreshing ? 40 : pullDistance > 0 ? Math.min(pullDistance, 60) : 0 }}
      data-testid="pull-to-refresh-indicator"
    >
      <div
        className={`w-6 h-6 border-2 border-primary/40 border-t-primary rounded-full ${isRefreshing ? "animate-spin" : ""}`}
        style={!isRefreshing ? { transform: `rotate(${rotation}deg)`, opacity: progress } : undefined}
      />
      {!isRefreshing && pullDistance > 10 && (
        <span className="text-xs text-muted-foreground ml-2">
          {pullDistance >= threshold ? "Release to refresh" : "Pull to refresh"}
        </span>
      )}
      {isRefreshing && (
        <span className="text-xs text-muted-foreground ml-2">Refreshing...</span>
      )}
    </div>
  );
}
