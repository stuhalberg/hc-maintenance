import { Checkbox } from "@/components/ui/checkbox";

interface MobileCardProps {
  title: string;
  subtitle?: React.ReactNode;
  badges?: React.ReactNode;
  details?: React.ReactNode;
  actions?: React.ReactNode;
  selected?: boolean;
  onSelect?: () => void;
  onClick?: () => void;
  testId?: string;
}

export function MobileCard({
  title,
  subtitle,
  badges,
  details,
  actions,
  selected,
  onSelect,
  onClick,
  testId,
}: MobileCardProps) {
  return (
    <div
      className={`border rounded-lg p-3 bg-background transition-colors ${
        selected ? "border-primary/50 bg-primary/5" : "border-border"
      } ${onClick ? "cursor-pointer active:bg-muted/50" : ""}`}
      data-testid={testId}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button, [role="menuitem"], [role="checkbox"], [role="combobox"], [role="option"], [role="switch"], label, input, a, select')) return;
        onClick?.();
      }}
    >
      <div className="flex items-start gap-2">
        {onSelect && (
          <div className="pt-0.5 shrink-0">
            <Checkbox
              checked={selected}
              onCheckedChange={onSelect}
              data-testid={testId ? `${testId}-checkbox` : undefined}
            />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-tight truncate" data-testid={testId ? `${testId}-title` : undefined}>
                {title}
              </p>
              {subtitle && (
                <p className="text-xs text-muted-foreground mt-0.5 truncate">
                  {subtitle}
                </p>
              )}
            </div>
            <div className="shrink-0 flex items-center gap-1">
              {badges && (
                <div className="flex items-center gap-1 flex-wrap justify-end">
                  {badges}
                </div>
              )}
              {actions && (
                <div className="flex items-center">
                  {actions}
                </div>
              )}
            </div>
          </div>
          {details && (
            <div className="mt-1.5 text-xs text-muted-foreground space-y-0.5">
              {details}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
