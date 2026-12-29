import type { PrismaClient } from "@prisma/client";
import { toLocalDateKey } from "@temesto/shared";

export interface AnalyticsDailyPoint {
  date: string; // YYYY-MM-DD
  label: string;
  plannedSec: number;
  actualSec: number;
}

export interface AnalyticsCategoryPoint {
  categoryId: string | null;
  name: string;
  color: string;
  focusSec: number;
  sharePct: number;
}

export interface AnalyticsConsistencyDay {
  date: string; // YYYY-MM-DD
  focusSec: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface AnalyticsOverviewResponse {
  range: { from: string; to: string };
  kpis: {
    totalFocusSec: number;
    previousPeriodFocusSec: number;
    deltaFocusSec: number;
    currentStreakDays: number;
    bestStreakDays: number;
    dailyGoalMin: number;
    completionRatePct: number;
    completedSessions: number;
    totalSessions: number;
  };
  plannedVsActual: AnalyticsDailyPoint[];
  categoryBreakdown: AnalyticsCategoryPoint[];
  peakFocus: {
    buckets: Array<{ id: string; label: string }>;
    days: string[]; // Mon..Sun
    matrix: number[][]; // [bucketIdx][dayIdx] = focusSec
  };
  consistencyGrid: AnalyticsConsistencyDay[];
}

const PEAK_BUCKETS = [
  { id: "morning", label: "Morning" },
  { id: "midday", label: "Midday" },
  { id: "afternoon", label: "Afternoon" },
  { id: "evening", label: "Evening" },
];

const WEEKDAYS_MON_SUN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function parseDateUtc(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map((n) => Number.parseInt(n, 10));
  return new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1, 12, 0, 0));
}

function toDateKeyUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysUtc(dateKey: string, delta: number): string {
  const d = parseDateUtc(dateKey);
  d.setUTCDate(d.getUTCDate() + delta);
  return toDateKeyUtc(d);
}

function listDatesInclusive(from: string, to: string): string[] {
  const out: string[] = [];
  let cursor = from;
  let guard = 0;
  while (cursor <= to && guard < 400) {
    out.push(cursor);
    cursor = addDaysUtc(cursor, 1);
    guard += 1;
  }
  return out;
}

function getLocalHourAndMonDay(date: Date, timezone: string): { hour: number; dayIdx: number } {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      weekday: "short",
      hour: "numeric",
      hour12: false,
    }).formatToParts(date);
  } catch {
    parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      weekday: "short",
      hour: "numeric",
      hour12: false,
    }).formatToParts(date);
  }

  const weekdayStr = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hourRaw = Number.parseInt(parts.find((p) => p.type === "hour")?.value ?? "0", 10);
  const hour = hourRaw === 24 ? 0 : hourRaw;
  const dayMap: Record<string, number> = {
    Mon: 0,
    Tue: 1,
    Wed: 2,
    Thu: 3,
    Fri: 4,
    Sat: 5,
    Sun: 6,
  };
  return { hour, dayIdx: dayMap[weekdayStr] ?? 0 };
}

function hourToPeakBucket(hour: number): number {
  if (hour >= 5 && hour < 10) return 0; // Morning
  if (hour >= 10 && hour < 14) return 1; // Midday
  if (hour >= 14 && hour < 18) return 2; // Afternoon
  return 3; // Evening (18..04)
}

export function computeStreaks(
  dailyTotalsSec: Map<string, number>,
  todayKey: string,
  dailyGoalSec: number,
): { currentStreakDays: number; bestStreakDays: number } {
  const threshold = Math.max(60, dailyGoalSec);

  // Current streak: count backwards from today (allow today to be in-progress if yesterday met goal)
  let currentStreakDays = 0;
  let cursor = dailyTotalsSec.get(todayKey) && dailyTotalsSec.get(todayKey)! >= threshold
    ? todayKey
    : addDaysUtc(todayKey, -1);

  for (let i = 0; i < 366; i++) {
    const sec = dailyTotalsSec.get(cursor) ?? 0;
    if (sec >= threshold) {
      currentStreakDays += 1;
      cursor = addDaysUtc(cursor, -1);
    } else {
      break;
    }
  }

  // Best streak across 365 days ending today
  let bestStreakDays = 0;
  let run = 0;
  const start365 = addDaysUtc(todayKey, -364);
  for (let i = 0; i < 365; i++) {
    const key = addDaysUtc(start365, i);
    if ((dailyTotalsSec.get(key) ?? 0) >= threshold) {
      run += 1;
      if (run > bestStreakDays) bestStreakDays = run;
    } else {
      run = 0;
    }
  }

  return { currentStreakDays, bestStreakDays };
}

function intensityLevel(focusSec: number, dailyGoalSec: number): 0 | 1 | 2 | 3 | 4 {
  if (focusSec <= 0) return 0;
  const ratio = focusSec / Math.max(1800, dailyGoalSec);
  if (ratio < 0.3) return 1;
  if (ratio < 0.65) return 2;
  if (ratio < 1.0) return 3;
  return 4;
}

export class AnalyticsService {
  constructor(private readonly prisma: PrismaClient) {}

  async getOverview(
    userId: string,
    userTimezone: string,
    from: string,
    to: string,
  ): Promise<AnalyticsOverviewResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { dailyFocusGoalMin: true },
    });
    const dailyGoalMin = user?.dailyFocusGoalMin ?? 120;
    const dailyGoalSec = dailyGoalMin * 60;

    const todayKey = toLocalDateKey(new Date(), userTimezone);
    const yearStartKey = addDaysUtc(todayKey, -364);

    const rangeDays = listDatesInclusive(from, to);
    const spanDays = Math.max(1, rangeDays.length);
    const prevTo = addDaysUtc(from, -1);
    const prevFrom = addDaysUtc(prevTo, -(spanDays - 1));

    // Widest rollup window covers both the 365-day consistency grid and the requested/previous range
    const statsFrom = [yearStartKey, prevFrom].sort()[0]!;
    const statsTo = [todayKey, to].sort()[1]!;

    // Session timestamp window (padded ±1 day for timezone safety)
    const sessionRangeStart = new Date(`${addDaysUtc(from, -1)}T00:00:00.000Z`);
    const sessionRangeEnd = new Date(`${addDaysUtc(to, 1)}T23:59:59.999Z`);

    const [statsRows, categories, plannedTasks, rangeSessions] = await Promise.all([
      this.prisma.dailyFocusStats.findMany({
        where: {
          userId,
          localDate: {
            gte: new Date(`${statsFrom}T00:00:00.000Z`),
            lte: new Date(`${statsTo}T00:00:00.000Z`),
          },
        },
      }),
      this.prisma.category.findMany({
        where: { userId },
        select: { id: true, name: true, color: true },
      }),
      this.prisma.calendarTask.findMany({
        where: {
          userId,
          scheduledDate: {
            gte: new Date(`${from}T00:00:00.000Z`),
            lte: new Date(`${to}T00:00:00.000Z`),
          },
        },
        select: { scheduledDate: true, allocatedMin: true },
      }),
      this.prisma.focusSession.findMany({
        where: {
          userId,
          startedAt: {
            gte: sessionRangeStart,
            lte: sessionRangeEnd,
          },
        },
        select: { startedAt: true, actualDurationSec: true },
      }),
    ]);

    const categoryMap = new Map(categories.map((c) => [c.id, c]));

    // Accumulate rollups into daily maps
    const allDailyFocus = new Map<string, number>();
    const rangeDailyActual = new Map<string, number>();
    const rangeCategoryTotals = new Map<string, number>();

    let totalFocusSec = 0;
    let previousPeriodFocusSec = 0;
    let totalSessions = 0;
    let completedSessions = 0;

    for (const row of statsRows) {
      const dateKey = row.localDate.toISOString().slice(0, 10);
      allDailyFocus.set(dateKey, (allDailyFocus.get(dateKey) ?? 0) + row.totalFocusSec);

      if (dateKey >= prevFrom && dateKey <= prevTo) {
        previousPeriodFocusSec += row.totalFocusSec;
      }

      if (dateKey >= from && dateKey <= to) {
        totalFocusSec += row.totalFocusSec;
        totalSessions += row.sessionCount;
        completedSessions += row.completedCount;
        rangeDailyActual.set(dateKey, (rangeDailyActual.get(dateKey) ?? 0) + row.totalFocusSec);
        rangeCategoryTotals.set(
          row.categoryKey,
          (rangeCategoryTotals.get(row.categoryKey) ?? 0) + row.totalFocusSec,
        );
      }
    }

    // Planned duration per day from calendar_tasks
    const rangeDailyPlanned = new Map<string, number>();
    for (const task of plannedTasks) {
      const dateKey = task.scheduledDate.toISOString().slice(0, 10);
      rangeDailyPlanned.set(
        dateKey,
        (rangeDailyPlanned.get(dateKey) ?? 0) + task.allocatedMin * 60,
      );
    }

    // Build Planned vs. Actual series (bucket nicely if range > 31 days)
    let plannedVsActual: AnalyticsDailyPoint[];
    if (rangeDays.length <= 31) {
      plannedVsActual = rangeDays.map((dateKey) => {
        const d = parseDateUtc(dateKey);
        const label =
          rangeDays.length <= 7
            ? d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })
            : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
        return {
          date: dateKey,
          label,
          plannedSec: rangeDailyPlanned.get(dateKey) ?? 0,
          actualSec: rangeDailyActual.get(dateKey) ?? 0,
        };
      });
    } else {
      // Group by calendar month (YYYY-MM) for clean Year / multi-month bars
      const monthMap = new Map<string, { plannedSec: number; actualSec: number }>();
      for (const dateKey of rangeDays) {
        const mKey = dateKey.slice(0, 7);
        const cur = monthMap.get(mKey) ?? { plannedSec: 0, actualSec: 0 };
        cur.plannedSec += rangeDailyPlanned.get(dateKey) ?? 0;
        cur.actualSec += rangeDailyActual.get(dateKey) ?? 0;
        monthMap.set(mKey, cur);
      }
      plannedVsActual = Array.from(monthMap.entries()).map(([mKey, vals]) => ({
        date: `${mKey}-01`,
        label: parseDateUtc(`${mKey}-01`).toLocaleDateString("en-US", {
          month: "short",
          timeZone: "UTC",
        }),
        plannedSec: vals.plannedSec,
        actualSec: vals.actualSec,
      }));
    }

    // Category Breakdown sorted desc
    const categoryBreakdown: AnalyticsCategoryPoint[] = Array.from(rangeCategoryTotals.entries())
      .filter(([, sec]) => sec > 0)
      .map(([catKey, focusSec]) => {
        const cat = catKey === "__none__" ? null : categoryMap.get(catKey) ?? null;
        return {
          categoryId: cat?.id ?? null,
          name: cat?.name ?? "Uncategorized",
          color: cat?.color ?? "#6d8274",
          focusSec,
          sharePct: totalFocusSec > 0 ? Math.round((focusSec / totalFocusSec) * 100) : 0,
        };
      })
      .sort((a, b) => b.focusSec - a.focusSec);

    // Peak Focus Heatmap (4 buckets × 7 days)
    const matrix: number[][] = PEAK_BUCKETS.map(() => WEEKDAYS_MON_SUN.map(() => 0));
    for (const s of rangeSessions) {
      const localDate = toLocalDateKey(s.startedAt, userTimezone);
      if (localDate < from || localDate > to) continue;
      const { hour, dayIdx } = getLocalHourAndMonDay(s.startedAt, userTimezone);
      const bucketIdx = hourToPeakBucket(hour);
      matrix[bucketIdx]![dayIdx] = (matrix[bucketIdx]![dayIdx] ?? 0) + s.actualDurationSec;
    }

    // 365-day Consistency Grid ending today
    const consistencyGrid: AnalyticsConsistencyDay[] = [];
    for (let i = 0; i < 365; i++) {
      const dateKey = addDaysUtc(yearStartKey, i);
      const focusSec = allDailyFocus.get(dateKey) ?? 0;
      consistencyGrid.push({
        date: dateKey,
        focusSec,
        level: intensityLevel(focusSec, dailyGoalSec),
      });
    }

    const { currentStreakDays, bestStreakDays } = computeStreaks(
      allDailyFocus,
      todayKey,
      dailyGoalSec,
    );

    const completionRatePct =
      totalSessions > 0 ? Math.round((completedSessions / totalSessions) * 100) : 0;

    return {
      range: { from, to },
      kpis: {
        totalFocusSec,
        previousPeriodFocusSec,
        deltaFocusSec: totalFocusSec - previousPeriodFocusSec,
        currentStreakDays,
        bestStreakDays,
        dailyGoalMin,
        completionRatePct,
        completedSessions,
        totalSessions,
      },
      plannedVsActual,
      categoryBreakdown,
      peakFocus: {
        buckets: PEAK_BUCKETS,
        days: WEEKDAYS_MON_SUN,
        matrix,
      },
      consistencyGrid,
    };
  }
}
