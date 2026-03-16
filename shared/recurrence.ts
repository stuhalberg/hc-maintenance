export interface RecurrencePattern {
  type: "daily" | "weekly" | "monthly" | "yearly";
  interval: number;
  dayOfWeek?: string;
  dayOfMonth?: number;
  weekOfMonth?: number;
  monthOfYear?: number;
}

const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function dayIndex(name: string): number {
  return DAY_NAMES.indexOf(name.toLowerCase());
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  result.setMonth(result.getMonth() + months);
  return result;
}


function clampDayOfMonth(year: number, month: number, day: number): Date {
  const maxDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, maxDay));
}

export function getNextDueDate(pattern: RecurrencePattern, lastDone: Date): Date {
  const { type, interval } = pattern;

  if (type === "daily") {
    const next = new Date(lastDone);
    next.setDate(next.getDate() + interval);
    return next;
  }

  if (type === "weekly") {
    const targetDay = pattern.dayOfWeek ? dayIndex(pattern.dayOfWeek) : lastDone.getDay();
    const lastDoneDay = lastDone.getDay();
    const daysUntilTarget = (targetDay - lastDoneDay + 7) % 7;
    const next = new Date(lastDone);
    if (daysUntilTarget === 0) {
      next.setDate(next.getDate() + interval * 7);
    } else {
      next.setDate(next.getDate() + daysUntilTarget + (interval - 1) * 7);
    }
    return next;
  }

  if (type === "monthly") {
    const dom = lastDone.getDate();
    let monthsAhead = interval;
    const baseMonth = lastDone.getMonth();
    const baseYear = lastDone.getFullYear();
    for (let i = 0; i < 48; i++) {
      const targetDate = addMonths(new Date(baseYear, baseMonth, 1), monthsAhead);
      const candidate = clampDayOfMonth(targetDate.getFullYear(), targetDate.getMonth(), dom);
      if (candidate > lastDone) return candidate;
      monthsAhead += interval;
    }
    return clampDayOfMonth(baseYear, baseMonth + interval, dom);
  }

  if (type === "yearly") {
    const month = lastDone.getMonth();
    const dom = lastDone.getDate();
    let year = lastDone.getFullYear();
    for (let i = 0; i < 100; i++) {
      year += interval;
      const candidate = clampDayOfMonth(year, month, dom);
      if (candidate > lastDone) return candidate;
    }
    return clampDayOfMonth(lastDone.getFullYear() + interval, month, dom);
  }

  const fallback = new Date(lastDone);
  fallback.setDate(fallback.getDate() + 365);
  return fallback;
}

export function getNextFutureDueDate(pattern: RecurrencePattern, startDate: Date): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const startNorm = new Date(startDate);
  startNorm.setHours(0, 0, 0, 0);
  if (startNorm >= today) return startNorm;

  let current = new Date(startNorm);
  for (let i = 0; i < 2000; i++) {
    const next = getNextDueDate(pattern, current);
    const nextNorm = new Date(next);
    nextNorm.setHours(0, 0, 0, 0);
    if (nextNorm >= today) return nextNorm;
    if (nextNorm <= current) break;
    current = nextNorm;
  }
  return getNextDueDate(pattern, current);
}

export function describePattern(pattern: RecurrencePattern): string {
  const { type, interval } = pattern;

  if (type === "daily") {
    if (interval === 1) return "Every day";
    return `Every ${interval} days`;
  }

  if (type === "weekly") {
    const dayName = pattern.dayOfWeek ? capitalize(pattern.dayOfWeek) : "week";
    if (interval === 1) return pattern.dayOfWeek ? `Every ${dayName}` : "Every week";
    if (interval === 2) return pattern.dayOfWeek ? `Every other ${dayName}` : "Every other week";
    return `Every ${interval} weeks on ${dayName}`;
  }

  if (type === "monthly") {
    if (interval === 1) return "Every month";
    if (interval === 2) return "Every other month";
    return `Every ${interval} months`;
  }

  if (type === "yearly") {
    if (interval === 1) return "Every year";
    if (interval === 2) return "Every other year";
    return `Every ${interval} years`;
  }

  return `Every ${interval} days`;
}

const VALID_TYPES = new Set(["daily", "weekly", "monthly", "yearly"]);

function validatePattern(p: any): RecurrencePattern | null {
  if (!p || typeof p !== "object") return null;
  if (!VALID_TYPES.has(p.type)) return null;
  const interval = typeof p.interval === "number" && p.interval >= 1 ? Math.floor(p.interval) : 1;
  const result: RecurrencePattern = { type: p.type, interval };
  if (typeof p.dayOfWeek === "string" && DAY_NAMES.includes(p.dayOfWeek.toLowerCase())) {
    result.dayOfWeek = p.dayOfWeek.toLowerCase();
  }
  if (typeof p.dayOfMonth === "number" && p.dayOfMonth >= 1 && p.dayOfMonth <= 31) {
    result.dayOfMonth = Math.floor(p.dayOfMonth);
  }
  if (typeof p.weekOfMonth === "number" && p.weekOfMonth >= 1 && p.weekOfMonth <= 5) {
    result.weekOfMonth = Math.floor(p.weekOfMonth);
  }
  if (typeof p.monthOfYear === "number" && p.monthOfYear >= 1 && p.monthOfYear <= 12) {
    result.monthOfYear = Math.floor(p.monthOfYear);
  }
  return result;
}

export function parseRecurrencePattern(
  json: string | null | undefined,
  recurrDays?: number | null
): RecurrencePattern | null {
  if (json) {
    try {
      const parsed = JSON.parse(json);
      return validatePattern(parsed);
    } catch {
      return null;
    }
  }
  if (recurrDays && recurrDays > 0) {
    return { type: "daily", interval: recurrDays };
  }
  return null;
}

export function patternToJson(pattern: RecurrencePattern): string {
  return JSON.stringify(pattern);
}

export function defaultPattern(): RecurrencePattern {
  return { type: "monthly", interval: 1 };
}
