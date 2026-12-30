import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowDown, ArrowUp, Flame } from "lucide-react";
import {
  formatEthiopicDateAm,
  formatEthiopicMonthDayAm,
  getEthiopicMonthNameAm,
  gregorianKeyToEthiopic,
  type CalendarSystem,
} from "@temesto/shared";
import { apiFetch } from "../../lib/api";
import { loadLocalPreferences, saveLocalPreferences } from "../../lib/preferences";
import { addDays, startOfWeekMonday, toDateKey } from "../calendar/dateUtils";
import { MiniMusicPill } from "../music/MiniMusicPill";

type PresetRange = "today" | "week" | "30d" | "year" | "custom";

interface AnalyticsOverview {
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
  plannedVsActual: Array<{
    date: string;
    label: string;
    plannedSec: number;
    actualSec: number;
  }>;
  categoryBreakdown: Array<{
    categoryId: string | null;
    name: string;
    color: string;
    focusSec: number;
    sharePct: number;
  }>;
  peakFocus: {
    buckets: Array<{ id: string; label: string }>;
    days: string[];
    matrix: number[][];
  };
  consistencyGrid: Array<{
    date: string;
    focusSec: number;
    level: 0 | 1 | 2 | 3 | 4;
  }>;
}

const HEATMAP_COLORS: Record<number, string> = {
  0: "var(--t-heat-0)",
  1: "var(--t-heat-1)",
  2: "var(--t-heat-2)",
  3: "var(--t-heat-3)",
  4: "var(--t-heat-4)",
};

function formatHoursMinutes(seconds: number): string {
  const totalMin = Math.floor(Math.max(0, seconds) / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function formatRangeSubtitle(from: string, to: string, calendarSystem: CalendarSystem): string {
  if (calendarSystem === "ethiopic") {
    if (from === to) return formatEthiopicDateAm(from);
    const a = gregorianKeyToEthiopic(from);
    const b = gregorianKeyToEthiopic(to);
    if (a.year === b.year && a.month === b.month) {
      return `${getEthiopicMonthNameAm(a.month)} ${a.day}–${b.day}, ${a.year}`;
    }
    return `${formatEthiopicDateAm(from)} – ${formatEthiopicDateAm(to)}`;
  }

  const fmt = (s: string) => {
    const [y, m, d] = s.split("-").map((n) => Number.parseInt(n, 10));
    return new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
  };
  const a = fmt(from);
  const b = fmt(to);
  if (from === to) {
    return a.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  }
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
    return `${a.toLocaleDateString("en-US", { month: "long" })} ${a.getDate()}–${b.getDate()}, ${a.getFullYear()}`;
  }
  return `${a.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} – ${b.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
}

function buildConsistencyWeeks(
  days: AnalyticsOverview["consistencyGrid"],
): Array<Array<{ date: string; focusSec: number; level: 0 | 1 | 2 | 3 | 4 } | null>> {
  if (days.length === 0) return [];
  const first = days[0]!;
  const [y, m, d] = first.date.split("-").map((n) => Number.parseInt(n, 10));
  const jsDay = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1)).getUTCDay();
  const leadingNulls = jsDay === 0 ? 6 : jsDay - 1; // Monday-first rows

  const padded: Array<AnalyticsOverview["consistencyGrid"][number] | null> = [
    ...Array.from({ length: leadingNulls }, () => null),
    ...days,
  ];

  const weeks: Array<Array<AnalyticsOverview["consistencyGrid"][number] | null>> = [];
  for (let i = 0; i < padded.length; i += 7) {
    const col = padded.slice(i, i + 7);
    while (col.length < 7) col.push(null);
    weeks.push(col);
  }
  return weeks;
}

export function AnalyticsPage() {
  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const [calendarSystem, setCalendarSystem] = useState<CalendarSystem>(
    () => loadLocalPreferences().defaultCalendarSystem,
  );
  const [preset, setPreset] = useState<PresetRange>("week");
  const [customFrom, setCustomFrom] = useState(() => addDays(todayKey, -6));
  const [customTo, setCustomTo] = useState(todayKey);

  const toggleCalendarSystem = (next: CalendarSystem) => {
    setCalendarSystem(next);
    saveLocalPreferences({ defaultCalendarSystem: next });
  };

  const range = useMemo(() => {
    if (preset === "today") return { from: todayKey, to: todayKey };
    if (preset === "week") {
      const ws = startOfWeekMonday(todayKey);
      return { from: ws, to: addDays(ws, 6) };
    }
    if (preset === "30d") return { from: addDays(todayKey, -29), to: todayKey };
    if (preset === "year") return { from: addDays(todayKey, -364), to: todayKey };
    return customFrom <= customTo
      ? { from: customFrom, to: customTo }
      : { from: customTo, to: customFrom };
  }, [preset, todayKey, customFrom, customTo]);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["analytics", range.from, range.to],
    queryFn: () =>
      apiFetch<AnalyticsOverview>(
        `/api/analytics/overview?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`,
      ),
  });

  const barData = useMemo(
    () =>
      (data?.plannedVsActual ?? []).map((p) => {
        const displayLabel =
          calendarSystem === "ethiopic"
            ? (data?.plannedVsActual.length ?? 0) > 31
              ? getEthiopicMonthNameAm(gregorianKeyToEthiopic(p.date).month)
              : formatEthiopicMonthDayAm(p.date)
            : p.label;
        return {
          label: displayLabel,
          plannedHours: Number((p.plannedSec / 3600).toFixed(2)),
          actualHours: Number((p.actualSec / 3600).toFixed(2)),
          plannedSec: p.plannedSec,
          actualSec: p.actualSec,
        };
      }),
    [data, calendarSystem],
  );

  const maxPeakSec = useMemo(() => {
    let max = 0;
    for (const row of data?.peakFocus.matrix ?? []) {
      for (const val of row) {
        if (val > max) max = val;
      }
    }
    return max;
  }, [data]);

  const consistencyWeeks = useMemo(
    () => buildConsistencyWeeks(data?.consistencyGrid ?? []),
    [data],
  );

  const monthMarkers = useMemo(() => {
    const raw: Array<{ colIdx: number; label: string; isPagume: boolean }> = [];
    let lastMonthKey = "";
    consistencyWeeks.forEach((week, colIdx) => {
      // In EC mode, prefer the first day of the week that isn't Pagume (5-6 days),
      // so Meskerem (month 1) is always anchored accurately right where the new year begins.
      const firstReal =
        calendarSystem === "ethiopic"
          ? week.find((d) => d !== null && gregorianKeyToEthiopic(d.date).month !== 13) ??
            week.find((d) => d !== null)
          : week.find((d) => d !== null);
      if (!firstReal) return;

      const labelInfo =
        calendarSystem === "ethiopic"
          ? (() => {
              const eth = gregorianKeyToEthiopic(firstReal.date);
              return {
                key: `${eth.year}-${eth.month}`,
                display: getEthiopicMonthNameAm(eth.month),
                isPagume: eth.month === 13,
              };
            })()
          : (() => {
              const [y, m, d] = firstReal.date.split("-").map((n) => Number.parseInt(n, 10));
              const mName = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1)).toLocaleDateString(
                "en-US",
                { month: "short", timeZone: "UTC" },
              );
              return {
                key: `${y}-${m}`,
                display: mName,
                isPagume: false,
              };
            })();

      if (labelInfo.isPagume) return; // Skip tiny 5-6 day Pagume header so Meskerem is always visible
      if (labelInfo.key !== lastMonthKey) {
        lastMonthKey = labelInfo.key;
        raw.push({ colIdx, label: labelInfo.display, isPagume: false });
      }
    });

    // Drop cramped leading/adjacent labels (e.g. partial Dec sliver right next to Jan)
    const filtered: Array<{ colIdx: number; label: string }> = [];
    for (let i = 0; i < raw.length; i++) {
      const current = raw[i]!;
      const next = raw[i + 1];
      if (i === 0 && next && next.colIdx - current.colIdx < 3) {
        continue;
      }
      const prev = filtered[filtered.length - 1];
      if (prev && current.colIdx - prev.colIdx < 3) {
        continue;
      }
      filtered.push({ colIdx: current.colIdx, label: current.label });
    }
    return filtered;
  }, [consistencyWeeks, calendarSystem]);

  const deltaLabel = (() => {
    if (!data) return null;
    const compareName =
      preset === "today"
        ? "yesterday"
        : preset === "week"
          ? "last week"
          : preset === "30d"
            ? "prior 30d"
            : preset === "year"
              ? "prior year"
              : "prior period";
    const diff = data.kpis.deltaFocusSec;
    if (diff === 0) return `Same as ${compareName}`;
    return `${formatHoursMinutes(Math.abs(diff))} vs. ${compareName}`;
  })();

  return (
    <div className="space-y-5">
      {/* Header + Date Filter */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-bold tracking-[0.02em] text-[#f1f5f2]">Analytics</h1>
          <p className="mt-1 text-sm text-[#8fa396]">
            {formatRangeSubtitle(range.from, range.to, calendarSystem)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="inline-flex rounded-xl border border-[#223026] bg-[#0e1510] p-1"
            role="group"
            aria-label="Analytics calendar system"
          >
            {(
              [
                { value: "gregorian", label: "GC" },
                { value: "ethiopic", label: "EC" },
              ] as const
            ).map((sys) => (
              <button
                key={sys.value}
                type="button"
                aria-pressed={calendarSystem === sys.value}
                onClick={() => toggleCalendarSystem(sys.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  calendarSystem === sys.value
                    ? "bg-[#223728] text-[#a7e8b2]"
                    : "text-[#8fa396] hover:text-[#e1ebe4]"
                }`}
              >
                {sys.label}
              </button>
            ))}
          </div>
          <div
            className="inline-flex rounded-xl border border-[#223026] bg-[#0e1510] p-1"
            role="tablist"
            aria-label="Analytics date range"
          >
            {(
              [
                { id: "today", label: "Today" },
                { id: "week", label: "Week" },
                { id: "30d", label: "30d" },
                { id: "year", label: "Year" },
                { id: "custom", label: "Custom" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={preset === opt.id}
                onClick={() => setPreset(opt.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  preset === opt.id
                    ? "bg-[#223728] text-[#a7e8b2]"
                    : "text-[#8fa396] hover:text-[#e1ebe4]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <MiniMusicPill />
        </div>
      </header>

      {preset === "custom" && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#1f2d23] bg-[#121a14] px-4 py-2.5 text-xs">
          <span className="text-[#8fa396]">From</span>
          <input
            type="date"
            value={customFrom}
            onChange={(e) => setCustomFrom(e.target.value)}
            className="rounded-lg border border-[#26352b] bg-[#0e1510] px-2.5 py-1.5 text-xs text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
          />
          <span className="text-[#8fa396]">To</span>
          <input
            type="date"
            value={customTo}
            onChange={(e) => setCustomTo(e.target.value)}
            className="rounded-lg border border-[#26352b] bg-[#0e1510] px-2.5 py-1.5 text-xs text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
          />
        </div>
      )}

      {isError && (
        <div className="rounded-xl border border-red-900/50 bg-red-950/30 p-4 text-sm text-red-300">
          {(error as Error)?.message ?? "Failed to load analytics."}
        </div>
      )}

      {/* 3 KPI Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <section className="rounded-2xl border border-[#1f2d23] bg-[#121a14] p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7e9184]">
            Total deep work
          </p>
          <p className="mt-2.5 text-[38px] font-bold leading-none tracking-tight tabular-nums text-[#f1f5f2]">
            {isLoading || !data ? "—" : formatHoursMinutes(data.kpis.totalFocusSec)}
          </p>
          <p className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-[#7fc78c]">
            {data && data.kpis.deltaFocusSec > 0 && <ArrowUp className="h-3.5 w-3.5" />}
            {data && data.kpis.deltaFocusSec < 0 && (
              <ArrowDown className="h-3.5 w-3.5 text-[#e88c74]" />
            )}
            <span className={data && data.kpis.deltaFocusSec < 0 ? "text-[#e88c74]" : ""}>
              {deltaLabel ?? "Focus time only"}
            </span>
          </p>
        </section>

        <section className="rounded-2xl border border-[#1f2d23] bg-[#121a14] p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7e9184]">
            Focus streak
          </p>
          <p className="mt-2.5 flex items-center gap-2 text-[38px] font-bold leading-none tracking-tight tabular-nums text-[#f1f5f2]">
            {isLoading || !data ? (
              "—"
            ) : (
              <>
                <span>
                  {data.kpis.currentStreakDays}{" "}
                  {data.kpis.currentStreakDays === 1 ? "day" : "days"}
                </span>
                {data.kpis.currentStreakDays >= 7 && (
                  <Flame
                    className="h-8 w-8 shrink-0 fill-[#fb923c] text-[#f97316] drop-shadow-[0_0_10px_rgba(251,146,60,0.6)]"
                    aria-label="7+ day streak on fire"
                  />
                )}
              </>
            )}
          </p>
          <p className="mt-2.5 text-xs text-[#7e9184]">
            {data
              ? `${data.kpis.currentStreakDays >= 7 ? "On fire · " : ""}Best ${data.kpis.bestStreakDays}d · goal ${formatHoursMinutes(data.kpis.dailyGoalMin * 60)}/day`
              : "Current streak"}
          </p>
        </section>

        <section className="rounded-2xl border border-[#1f2d23] bg-[#121a14] p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7e9184]">
            Completion rate
          </p>
          <p className="mt-2.5 text-[38px] font-bold leading-none tracking-tight tabular-nums text-[#f1f5f2]">
            {isLoading || !data ? "—" : `${data.kpis.completionRatePct}%`}
          </p>
          <p className="mt-2.5 text-xs text-[#7e9184]">
            {data
              ? `${data.kpis.completedSessions} of ${data.kpis.totalSessions} focus sessions`
              : "Completed sessions"}
          </p>
        </section>
      </div>

      {/* Planned vs. Actual + Category Breakdown */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <section className="rounded-2xl border border-[#1f2d23] bg-[#121a14] p-5">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#f1f5f2]">Planned vs. actual</h2>
              <p className="text-xs text-[#7e9184]">Focus hours by day</p>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-[#98aa9e]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: "var(--t-planned-bar)" }}
                />
                Planned
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: "var(--t-accent)" }}
                />
                Actual
              </span>
            </div>
          </div>

          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} barGap={4}>
                <CartesianGrid stroke="var(--t-border)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "var(--t-fg-secondary)", fontSize: 11 }}
                  axisLine={{ stroke: "var(--t-border)" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "var(--t-fg-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}h`}
                  width={34}
                />
                <Tooltip
                  cursor={{ fill: "var(--t-elevated)", opacity: 0.6 }}
                  contentStyle={{
                    backgroundColor: "var(--t-card)",
                    border: "1px solid var(--t-border-strong)",
                    borderRadius: "10px",
                    fontSize: "12px",
                    color: "var(--t-fg)",
                  }}
                  itemStyle={{ color: "var(--t-fg)" }}
                  labelStyle={{ color: "var(--t-fg-secondary)" }}
                  formatter={(value: unknown, name: unknown) => [
                    `${Number(value)}h`,
                    name === "plannedHours" ? "Planned" : "Actual",
                  ]}
                />
                <Bar dataKey="plannedHours" fill="var(--t-planned-bar)" radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Bar dataKey="actualHours" fill="var(--t-accent)" radius={[4, 4, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-2xl border border-[#1f2d23] bg-[#121a14] p-5">
          <div>
            <h2 className="text-base font-semibold text-[#f1f5f2]">Category breakdown</h2>
            <p className="text-xs text-[#7e9184]">Share of logged focus time</p>
          </div>

          {!data || data.categoryBreakdown.length === 0 ? (
            <div className="flex h-[210px] items-center justify-center text-xs text-[#6d8274]">
              No logged focus sessions in this range yet.
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-6">
              <div className="relative h-[175px] w-[175px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.categoryBreakdown}
                      dataKey="focusSec"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={78}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {data.categoryBreakdown.map((entry, idx) => (
                        <Cell key={`${entry.name}-${idx}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--t-card)",
                        border: "1px solid var(--t-border-strong)",
                        borderRadius: "10px",
                        fontSize: "12px",
                        color: "var(--t-fg)",
                      }}
                      itemStyle={{ color: "var(--t-fg)" }}
                      formatter={(val: unknown) => [formatHoursMinutes(Number(val)), "Focus"]}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-lg font-bold leading-none text-[#f1f5f2]">
                    {formatHoursMinutes(data.kpis.totalFocusSec)}
                  </span>
                  <span className="mt-1 text-[10px] uppercase tracking-wider text-[#6d8274]">
                    Total
                  </span>
                </div>
              </div>

              <ul className="min-w-[160px] flex-1 space-y-2.5 text-xs">
                {data.categoryBreakdown.map((cat) => (
                  <li key={cat.categoryId ?? "__none__"} className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2 text-[#d8e5dc]">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="truncate">{cat.name}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3 tabular-nums">
                      <span className="text-[#dce7df]">{formatHoursMinutes(cat.focusSec)}</span>
                      <span className="w-8 text-right text-[#6d8274]">{cat.sharePct}%</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* Peak Focus Heatmap */}
      <section className="rounded-2xl border border-[#1f2d23] bg-[#121a14] p-5">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-[#f1f5f2]">Peak focus</h2>
          <p className="text-xs text-[#7e9184]">Logged minutes by time of day</p>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[540px] space-y-2">
            <div className="grid grid-cols-[76px_repeat(7,minmax(0,1fr))] gap-2 text-center text-[10px] font-medium text-[#7e9184]">
              <div />
              {(data?.peakFocus.days ?? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]).map(
                (day) => (
                  <div key={day}>{day}</div>
                ),
              )}
            </div>

            {(data?.peakFocus.buckets ?? []).map((bucket, rowIdx) => (
              <div
                key={bucket.id}
                className="grid grid-cols-[76px_repeat(7,minmax(0,1fr))] items-center gap-2"
              >
                <span className="text-[11px] text-[#8fa396]">{bucket.label}</span>
                {(data?.peakFocus.matrix[rowIdx] ?? []).map((sec, colIdx) => {
                  const ratio = maxPeakSec > 0 ? sec / maxPeakSec : 0;
                  const level =
                    sec <= 0 ? 0 : ratio < 0.25 ? 1 : ratio < 0.55 ? 2 : ratio < 0.85 ? 3 : 4;
                  return (
                    <div
                      key={colIdx}
                      title={`${bucket.label} · ${data?.peakFocus.days[colIdx]}: ${formatHoursMinutes(sec)}`}
                      style={{ backgroundColor: HEATMAP_COLORS[level] }}
                      className="h-5 rounded transition hover:ring-1 hover:ring-[#a7e8b2]/70"
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Full-Year 365-Day Consistency Grid */}
      <section className="rounded-2xl border border-[#1f2d23] bg-[#121a14] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#f1f5f2]">Consistency grid</h2>
            <p className="text-xs text-[#7e9184]">Last 365 days · daily logged focus</p>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-[#7e9184]">
            <span>Less</span>
            {[0, 1, 2, 3, 4].map((lvl) => (
              <span
                key={lvl}
                style={{ backgroundColor: HEATMAP_COLORS[lvl] }}
                className="h-2.5 w-2.5 rounded-[2px]"
              />
            ))}
            <span>More</span>
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="inline-flex flex-col gap-1.5">
            {/* Month labels aligned to columns */}
            <div className="ml-8 flex gap-[3px] text-[10px] text-[#6d8274]">
              {consistencyWeeks.map((_, colIdx) => {
                const marker = monthMarkers.find((m) => m.colIdx === colIdx);
                return (
                  <div key={colIdx} className="w-[12px] shrink-0 overflow-visible whitespace-nowrap">
                    {marker ? marker.label : ""}
                  </div>
                );
              })}
            </div>

            <div className="flex gap-2">
              <div className="flex w-6 flex-col justify-between py-0.5 text-[10px] text-[#6d8274]">
                <span>Mon</span>
                <span>Wed</span>
                <span>Fri</span>
              </div>

              <div className="flex gap-[3px]">
                {consistencyWeeks.map((week, colIdx) => (
                  <div key={colIdx} className="flex flex-col gap-[3px]">
                    {week.map((day, rowIdx) =>
                      day ? (
                        <div
                          key={day.date}
                          title={`${calendarSystem === "ethiopic" ? formatEthiopicDateAm(day.date) : day.date}: ${formatHoursMinutes(day.focusSec)}`}
                          style={{ backgroundColor: HEATMAP_COLORS[day.level] }}
                          className="h-[12px] w-[12px] rounded-[2px] transition hover:ring-1 hover:ring-[#a7e8b2]"
                        />
                      ) : (
                        <div key={`empty-${colIdx}-${rowIdx}`} className="h-[12px] w-[12px]" />
                      ),
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
