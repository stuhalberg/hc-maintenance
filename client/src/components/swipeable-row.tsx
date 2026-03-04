import { useState, useRef, useCallback, useEffect } from "react";
import { useIsMobile } from "@/hooks/use-mobile";

interface SwipeAction {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  className?: string;
  testId?: string;
}

interface SwipeableRowProps {
  children: React.ReactNode;
  actions: SwipeAction[];
  enabled?: boolean;
}

const ACTION_WIDTH = 64;
const SWIPE_THRESHOLD = 40;

export function SwipeableRow({ children, actions, enabled = true }: SwipeableRowProps) {
  const isMobile = useIsMobile();
  const [offsetX, setOffsetX] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const currentXRef = useRef(0);
  const isDraggingRef = useRef(false);
  const isVerticalRef = useRef(false);
  const rowRef = useRef<HTMLDivElement>(null);

  const maxSwipe = actions.length * ACTION_WIDTH;

  const resetSwipe = useCallback(() => {
    setOffsetX(0);
    setIsOpen(false);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: TouchEvent | MouseEvent) => {
      if (isOpen && rowRef.current && !rowRef.current.contains(e.target as Node)) {
        resetSwipe();
      }
    };
    if (isOpen) {
      document.addEventListener("touchstart", handleClickOutside, { passive: true });
      return () => document.removeEventListener("touchstart", handleClickOutside);
    }
  }, [isOpen, resetSwipe]);

  if (!isMobile || !enabled || actions.length === 0) {
    return <>{children}</>;
  }

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    startXRef.current = touch.clientX;
    startYRef.current = touch.clientY;
    currentXRef.current = isOpen ? -maxSwipe : 0;
    isDraggingRef.current = false;
    isVerticalRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (isVerticalRef.current) return;

    const touch = e.touches[0];
    const diffX = touch.clientX - startXRef.current;
    const diffY = touch.clientY - startYRef.current;

    if (!isDraggingRef.current) {
      if (Math.abs(diffY) > Math.abs(diffX) && Math.abs(diffY) > 10) {
        isVerticalRef.current = true;
        return;
      }
      if (Math.abs(diffX) > 10) {
        isDraggingRef.current = true;
      } else {
        return;
      }
    }

    const newOffset = currentXRef.current + diffX;
    const clamped = Math.max(-maxSwipe, Math.min(0, newOffset));
    setOffsetX(clamped);
  };

  const handleTouchEnd = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;

    if (isOpen) {
      if (offsetX > -maxSwipe + SWIPE_THRESHOLD) {
        resetSwipe();
      } else {
        setOffsetX(-maxSwipe);
      }
    } else {
      if (offsetX < -SWIPE_THRESHOLD) {
        setOffsetX(-maxSwipe);
        setIsOpen(true);
      } else {
        resetSwipe();
      }
    }
  };

  return (
    <div ref={rowRef} className="relative overflow-hidden" data-testid="swipeable-row">
      <div
        className="absolute right-0 top-0 bottom-0 flex"
        style={{ width: maxSwipe }}
      >
        {actions.map((action, i) => (
          <button
            key={i}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-white ${action.className || "bg-muted-foreground"}`}
            style={{ width: ACTION_WIDTH }}
            onClick={() => {
              action.onClick();
              resetSwipe();
            }}
            data-testid={action.testId}
          >
            {action.icon}
            {action.label}
          </button>
        ))}
      </div>
      <div
        className="relative bg-background transition-transform duration-200 ease-out"
        style={{
          transform: `translateX(${offsetX}px)`,
          transitionDuration: isDraggingRef.current ? "0ms" : "200ms",
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {children}
      </div>
    </div>
  );
}
