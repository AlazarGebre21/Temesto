export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function fromDateKey(dateKey: string): Date {
  const parts = dateKey.split("-").map((n) => Number.parseInt(n, 10));
  return new Date(parts[0] ?? 2026, (parts[1] ?? 1) - 1, parts[2] ?? 1);
}

export function addDays(dateKey: string, delta: number): string {
  const d = fromDateKey(dateKey);
  d.setDate(d.getDate() + delta);
  return toDateKey(d);
}

/**
 * Returns Monday-based week start (YYYY-MM-DD) containing dateKey.
 */
export function startOfWeekMonday(dateKey: string): string {
  const d = fromDateKey(dateKey);
  const day = d.getDay(); // 0=Sun, 1=Mon
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toDateKey(d);
}

export function getMonthGridDays(anchorDateKey: string): {
  monthStart: string;
  monthEnd: string;
  gridDays: Array<{ dateKey: string; dayNum: number; inCurrentMonth: boolean }>;
} {
  const d = fromDateKey(anchorDateKey);
  const year = d.getFullYear();
  const month = d.getMonth();
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);

  const monthStart = toDateKey(first);
  const monthEnd = toDateKey(last);

  const gridStartKey = startOfWeekMonday(monthStart);
  const gridDays: Array<{ dateKey: string; dayNum: number; inCurrentMonth: boolean }> = [];

  for (let i = 0; i < 42; i++) {
    const key = addDays(gridStartKey, i);
    const cellDate = fromDateKey(key);
    gridDays.push({
      dateKey: key,
      dayNum: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === month,
    });
  }

  // Drop trailing 6th week row if completely outside the month
  const lastRowInMonth = gridDays.slice(35).some((c) => c.inCurrentMonth);
  return {
    monthStart,
    monthEnd,
    gridDays: lastRowInMonth ? gridDays : gridDays.slice(0, 35),
  };
}

export function formatDurationCompact(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function formatLoggedFocus(seconds: number): string {
  const totalMin = Math.floor(seconds / 60);
  if (totalMin === 0) return seconds > 0 ? "< 1 min logged" : "0 min logged";
  return `${formatDurationCompact(totalMin)} logged`;
}

export function formatMonthYear(dateKey: string): string {
  return fromDateKey(dateKey).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

export function formatWeekRange(weekStartKey: string): string {
  const start = fromDateKey(weekStartKey);
  const end = fromDateKey(addDays(weekStartKey, 6));
  const sameMonth = start.getMonth() === end.getMonth();
  const sameYear = start.getFullYear() === end.getFullYear();

  if (sameMonth) {
    const month = start.toLocaleDateString("en-US", { month: "long" });
    return `${month} ${start.getDate()}–${end.getDate()}, ${start.getFullYear()}`;
  }
  const sStr = start.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const eStr = end.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: sameYear ? undefined : "numeric",
  });
  return `${sStr} – ${eStr}, ${end.getFullYear()}`;
}

export function formatDayHeading(dateKey: string): string {
  return fromDateKey(dateKey).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function formatScheduleEyebrow(dateKey: string): string {
  return fromDateKey(dateKey)
    .toLocaleDateString("en-US", {
      weekday: "long",
      month: "short",
      day: "numeric",
    })
    .toUpperCase();
}
