import { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Circle, Minus, Plus } from "lucide-react";
import {
  ETHIOPIC_WEEKDAYS_SHORT_AM,
  formatEthiopicDateAm,
  formatEthiopicMonthDayAm,
  formatEthiopicMonthYearAm,
  formatEthiopicScheduleEyebrowAm,
  formatEthiopicWeekdayLongAm,
  formatEthiopicWeekRangeAm,
  getEthiopicMonthGrid,
  gregorianKeyToEthiopic,
  shiftEthiopicMonth,
  type CalendarSystem,
  type CalendarTaskStatus,
} from "@temesto/shared";
import type { CalendarTaskItem } from "../../types/api";
import { useCurrentUser } from "../auth/useAuth";
import { FocusMusicCard } from "../music/FocusMusicCard";
import { AddTaskModal } from "./AddTaskModal";
import { layoutTimedBlocks } from "./calendarLayout";
import { ManageCategoriesModal } from "./ManageCategoriesModal";
import {
  addDays,
  formatDayHeading,
  formatDurationCompact,
  formatMonthYear,
  formatScheduleEyebrow,
  formatWeekRange,
  fromDateKey,
  getMonthGridDays,
  startOfWeekMonday,
  toDateKey,
} from "./dateUtils";
import { TaskDetailModal } from "./TaskDetailModal";
import { useCalendarTasks, useCategories } from "./useCalendar";

type CalendarView = "day" | "week" | "month";

const WEEKDAY_LABELS_GC = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const CALENDAR_SYSTEM_KEY = "temesto_calendar_system_v1";

function loadCalendarSystem(): CalendarSystem {
  try {
    const raw = localStorage.getItem(CALENDAR_SYSTEM_KEY);
    return raw === "ethiopic" ? "ethiopic" : "gregorian";
  } catch {
    return "gregorian";
  }
}
const TIMELINE_START_HOUR = 8;
const TIMELINE_END_HOUR = 17;
const HOUR_HEIGHT_PX = 48;

function StatusGlyph({ status, className = "h-3 w-3" }: { status: CalendarTaskStatus; className?: string }) {
  if (status === "completed") return <Check className={className} />;
  if (status === "skipped") return <Minus className={className} />;
  return <Circle className={className} />;
}

function hexToTint(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return `rgba(127, 212, 147, ${alpha})`;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function CalendarPage() {
  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const [view, setView] = useState<CalendarView>(() => {
    try {
      const raw = localStorage.getItem("temesto_local_prefs_v1");
      if (raw) {
        const parsed = JSON.parse(raw) as { defaultCalendarView?: CalendarView };
        if (
          parsed.defaultCalendarView === "day" ||
          parsed.defaultCalendarView === "week" ||
          parsed.defaultCalendarView === "month"
        ) {
          return parsed.defaultCalendarView;
        }
      }
    } catch {
      // ignore
    }
    return "month";
  });
  const [calendarSystem, setCalendarSystem] = useState<CalendarSystem>(loadCalendarSystem);
  const [anchorDate, setAnchorDate] = useState(todayKey);
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [addModal, setAddModal] = useState<{ open: boolean; date: string; startTime?: string | null }>({
    open: false,
    date: todayKey,
    startTime: null,
  });
  const [activeTask, setActiveTask] = useState<CalendarTaskItem | null>(null);
  const [manageCategoriesOpen, setManageCategoriesOpen] = useState(false);

  const toggleCalendarSystem = (next: CalendarSystem) => {
    setCalendarSystem(next);
    try {
      localStorage.setItem(CALENDAR_SYSTEM_KEY, next);
    } catch {
      // ignore storage quota errors
    }
  };

  const weekdayLabels = calendarSystem === "ethiopic" ? ETHIOPIC_WEEKDAYS_SHORT_AM : WEEKDAY_LABELS_GC;

  const { data: user } = useCurrentUser();
  const { data: categories = [] } = useCategories();

  const weekStart = useMemo(() => startOfWeekMonday(anchorDate), [anchorDate]);
  const monthMeta = useMemo(
    () =>
      calendarSystem === "ethiopic"
        ? getEthiopicMonthGrid(anchorDate)
        : getMonthGridDays(anchorDate),
    [anchorDate, calendarSystem],
  );

  const queryRange = useMemo(() => {
    if (view === "day") return { from: anchorDate, to: anchorDate };
    if (view === "week") return { from: weekStart, to: addDays(weekStart, 6) };
    return {
      from: monthMeta.gridDays[0]!.dateKey,
      to: monthMeta.gridDays[monthMeta.gridDays.length - 1]!.dateKey,
    };
  }, [view, anchorDate, weekStart, monthMeta]);

  const { data: tasks = [], isLoading } = useCalendarTasks(queryRange.from, queryRange.to);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, CalendarTaskItem[]>();
    for (const t of tasks) {
      const list = map.get(t.scheduledDate) ?? [];
      list.push(t);
      map.set(t.scheduledDate, list);
    }
    return map;
  }, [tasks]);

  const selectedDayTasks = useMemo(
    () => tasksByDate.get(selectedDate) ?? [],
    [tasksByDate, selectedDate],
  );

  const periodHeading =
    calendarSystem === "ethiopic"
      ? view === "day"
        ? formatEthiopicDateAm(anchorDate)
        : view === "week"
          ? formatEthiopicWeekRangeAm(weekStart)
          : formatEthiopicMonthYearAm(anchorDate)
      : view === "day"
        ? formatDayHeading(anchorDate)
        : view === "week"
          ? formatWeekRange(weekStart)
          : formatMonthYear(anchorDate);

  const shiftPeriod = (dir: -1 | 1) => {
    if (view === "day") {
      const next = addDays(anchorDate, dir);
      setAnchorDate(next);
      setSelectedDate(next);
    } else if (view === "week") {
      setAnchorDate(addDays(anchorDate, dir * 7));
    } else if (calendarSystem === "ethiopic") {
      setAnchorDate(shiftEthiopicMonth(anchorDate, dir));
    } else {
      const d = fromDateKey(anchorDate);
      d.setDate(1);
      d.setMonth(d.getMonth() + dir);
      setAnchorDate(toDateKey(d));
    }
  };

  const goToday = () => {
    setAnchorDate(todayKey);
    setSelectedDate(todayKey);
  };

  const hours = Array.from(
    { length: TIMELINE_END_HOUR - TIMELINE_START_HOUR + 1 },
    (_, i) => TIMELINE_START_HOUR + i,
  );
  const timelineHeight = hours.length * HOUR_HEIGHT_PX;

  return (
    <div className="flex h-[calc(100vh-36px)] flex-col gap-3">
      {/* Greeting + Minimized Toolbar Row */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <p className="text-base font-medium tracking-[0.02em] text-[#b8c8bd]">
          Welcome,{" "}
          <span className="font-semibold text-[#f1f5f2]">{user?.name ?? "there"}</span>
        </p>

        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#1f2d23] bg-[#121a14] px-3 py-1.5">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold tracking-[0.02em] text-[#f1f5f2]">
              {periodHeading}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftPeriod(-1)}
                aria-label="Previous period"
                className="flex h-6 w-6 items-center justify-center rounded-md border border-[#243429] bg-[#162019] text-[#b5c5ba] hover:text-[#f1f5f2]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => shiftPeriod(1)}
                aria-label="Next period"
                className="flex h-6 w-6 items-center justify-center rounded-md border border-[#243429] bg-[#162019] text-[#b5c5ba] hover:text-[#f1f5f2]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={goToday}
                className="h-6 rounded-md border border-[#243429] bg-[#162019] px-2 text-[11px] font-medium text-[#dce7df] hover:border-[#395040]"
              >
                Today
              </button>
            </div>
          </div>

          <span className="h-4 w-px bg-[#202d24]" aria-hidden="true" />

          <div className="flex items-center gap-1.5">
            <div
              className="inline-flex rounded-lg border border-[#223026] bg-[#0e1510] p-0.5"
              role="group"
              aria-label="Calendar system"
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
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                    calendarSystem === sys.value
                      ? "bg-[#223728] text-[#a7e8b2]"
                      : "text-[#8fa396] hover:text-[#e1ebe4]"
                  }`}
                >
                  {sys.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-lg border border-[#223026] bg-[#0e1510] p-0.5" role="tablist">
              {(["day", "week", "month"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={view === v}
                  onClick={() => setView(v)}
                  className={`rounded-md px-2.5 py-0.5 text-[11px] font-semibold capitalize transition ${
                    view === v ? "bg-[#223728] text-[#a7e8b2]" : "text-[#8fa396] hover:text-[#e1ebe4]"
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid + Right Rail */}
      <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_276px]">
        {/* Calendar Surface */}
        <section className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-[#1f2d23] bg-[#111813]">
          {view === "month" && (
            <div className="flex min-h-0 flex-1 flex-col p-2.5">
              <div className="grid shrink-0 grid-cols-7 gap-2 pb-1.5">
                {weekdayLabels.map((label) => (
                  <div
                    key={label}
                    className="py-1 text-center text-[10px] font-semibold tracking-[0.14em] text-[#6d8274]"
                  >
                    {label}
                  </div>
                ))}
              </div>
              <div className="thin-scroll grid min-h-0 flex-1 auto-rows-[minmax(88px,1fr)] grid-cols-7 gap-2 overflow-y-auto pr-0.5">
                {monthMeta.gridDays.map((cell) => {
                  const dayTasks = tasksByDate.get(cell.dateKey) ?? [];
                  const isToday = cell.dateKey === todayKey;
                  const isSelected = cell.dateKey === selectedDate;
                  return (
                    <div
                      key={cell.dateKey}
                      onClick={() => {
                        setSelectedDate(cell.dateKey);
                      }}
                      className={`group flex min-h-0 cursor-pointer flex-col gap-1 overflow-hidden rounded-md border p-2 transition ${
                        isToday
                          ? "border-[var(--t-accent)]/70 bg-[#1a2b1f]"
                          : isSelected
                            ? "border-[var(--t-border-strong)] bg-[#16221a]"
                            : cell.inCurrentMonth
                              ? "border-[#1f2d23] bg-[#121a14] hover:border-[#2c3f31] hover:bg-[#162019]"
                              : "border-[#19241d] bg-[#0e1410] opacity-50 hover:opacity-80"
                      }`}
                    >
                      <div className="flex shrink-0 items-center justify-between gap-1">
                        <span
                          className={`text-xs font-semibold ${
                            isToday ? "text-[#a7e8b2]" : "text-[#d5e0d8]"
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                        <button
                          type="button"
                          aria-label={`Add task on ${cell.dateKey}`}
                          title="Add task"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDate(cell.dateKey);
                            setAddModal({ open: true, date: cell.dateKey, startTime: null });
                          }}
                          className="flex h-5 w-5 items-center justify-center rounded border border-transparent text-[#6d8274] transition hover:border-[var(--t-border-strong)] hover:bg-[var(--t-accent-soft)] hover:text-[var(--t-accent-muted)]"
                        >
                          <Plus className="h-3 w-3 stroke-[2.2]" />
                        </button>
                      </div>

                      <div className="thin-scroll flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-0.5">
                        {dayTasks.map((task) => {
                          const color = task.category?.color ?? "#7fd493";
                          return (
                            <button
                              key={task.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedDate(cell.dateKey);
                                setActiveTask(task);
                              }}
                              style={{
                                backgroundColor: hexToTint(color, 0.16),
                                borderLeftColor: color,
                              }}
                              className="flex w-full shrink-0 items-center justify-between gap-1 rounded border-l-2 px-1.5 py-1 text-left text-[11px] font-medium text-[#edf4ef] transition hover:brightness-110"
                            >
                              <span className="truncate">{task.title}</span>
                              <StatusGlyph
                                status={task.status}
                                className="h-2.5 w-2.5 shrink-0 opacity-75"
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {view === "week" && (
            <div className="min-h-0 flex-1 overflow-auto">
              <div className="min-w-[680px]">
                {/* Header */}
                <div className="grid grid-cols-[58px_repeat(7,minmax(0,1fr))] border-b border-[#1c2920]">
                  <div className="flex items-center justify-center text-[10px] font-semibold uppercase tracking-wider text-[#6d8274]">
                    Time
                  </div>
                  {weekdayLabels.map((label, idx) => {
                    const key = addDays(weekStart, idx);
                    const dayDisplay =
                      calendarSystem === "ethiopic"
                        ? gregorianKeyToEthiopic(key).day
                        : fromDateKey(key).getDate();
                    const isToday = key === todayKey;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setSelectedDate(key);
                          setAnchorDate(key);
                        }}
                        className={`flex flex-col items-center gap-0.5 py-2.5 transition ${
                          isToday ? "bg-[#223929] text-[#dff4e3]" : "text-[#98aa9e] hover:bg-[#17211a]"
                        }`}
                      >
                        <span className="text-[10px] font-semibold tracking-wider opacity-80">
                          {label}
                        </span>
                        <span className="text-lg font-bold leading-none text-[#f1f5f2]">
                          {dayDisplay}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Timed Grid */}
                <div className="grid grid-cols-[58px_repeat(7,minmax(0,1fr))]">
                  {/* Time labels */}
                  <div className="border-r border-[#1a261e]" style={{ height: timelineHeight }}>
                    {hours.map((h) => (
                      <div
                        key={h}
                        className="pr-2 pt-1 text-right text-[10px] text-[#6d8274]"
                        style={{ height: HOUR_HEIGHT_PX }}
                      >
                        {`${String(h).padStart(2, "0")}:00`}
                      </div>
                    ))}
                  </div>

                  {/* Day columns */}
                  {Array.from({ length: 7 }).map((_, idx) => {
                    const key = addDays(weekStart, idx);
                    const dayTasks = tasksByDate.get(key) ?? [];
                    const timed = dayTasks.filter((t): t is CalendarTaskItem & { startTime: string } =>
                      Boolean(t.startTime),
                    );
                    const positioned = layoutTimedBlocks(timed);

                    return (
                      <div
                        key={key}
                        className="relative border-r border-[#1a261e] last:border-r-0"
                        style={{ height: timelineHeight }}
                      >
                        {hours.map((h) => (
                          <div
                            key={h}
                            onClick={() => {
                              setSelectedDate(key);
                              setAddModal({
                                open: true,
                                date: key,
                                startTime: `${String(h).padStart(2, "0")}:00`,
                              });
                            }}
                            className="cursor-pointer border-b border-[#19241d] hover:bg-[#162119]"
                            style={{ height: HOUR_HEIGHT_PX }}
                          />
                        ))}

                        {positioned.map(({ task, startMin, endMin, colIndex, colCount }) => {
                          const offsetMin = startMin - TIMELINE_START_HOUR * 60;
                          if (offsetMin < -60 || startMin >= (TIMELINE_END_HOUR + 1) * 60) {
                            return null;
                          }
                          const top = Math.max(0, (offsetMin / 60) * HOUR_HEIGHT_PX);
                          const height = Math.max(26, ((endMin - startMin) / 60) * HOUR_HEIGHT_PX - 2);
                          const widthPct = 100 / colCount;
                          const color = task.category?.color ?? "#7fd493";

                          return (
                            <button
                              key={task.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedDate(key);
                                setActiveTask(task);
                              }}
                              style={{
                                top,
                                height,
                                left: `calc(${colIndex * widthPct}% + 2px)`,
                                width: `calc(${widthPct}% - 4px)`,
                                backgroundColor: hexToTint(color, 0.22),
                                borderLeftColor: color,
                              }}
                              className="absolute overflow-hidden rounded-md border-l-2 px-1.5 py-1 text-left transition hover:brightness-110"
                            >
                              <p className="truncate text-[11px] font-semibold text-[#f1f5f2]">
                                {task.title}
                              </p>
                              <p className="flex items-center gap-1 text-[10px] text-[#bfd0c4]">
                                <StatusGlyph status={task.status} className="h-2.5 w-2.5" />
                                {task.startTime}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {view === "day" && (
            <div className="min-h-0 flex-1 overflow-auto">
              <div className="border-b border-[#1c2920] px-6 py-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7e9184]">
                  {calendarSystem === "ethiopic"
                    ? formatEthiopicWeekdayLongAm(anchorDate)
                    : fromDateKey(anchorDate).toLocaleDateString("en-US", { weekday: "long" })}
                </p>
                <p className="text-xl font-bold text-[#f1f5f2]">
                  {calendarSystem === "ethiopic"
                    ? formatEthiopicMonthDayAm(anchorDate)
                    : fromDateKey(anchorDate).toLocaleDateString("en-US", {
                        month: "long",
                        day: "numeric",
                      })}
                </p>
              </div>

              <div className="grid grid-cols-[62px_minmax(0,1fr)]">
                <div className="border-r border-[#1a261e]" style={{ height: timelineHeight }}>
                  {hours.map((h) => (
                    <div
                      key={h}
                      className="pr-3 pt-1 text-right text-[10px] text-[#6d8274]"
                      style={{ height: HOUR_HEIGHT_PX }}
                    >
                      {`${String(h).padStart(2, "0")}:00`}
                    </div>
                  ))}
                </div>

                <div className="relative" style={{ height: timelineHeight }}>
                  {hours.map((h) => (
                    <div
                      key={h}
                      onClick={() =>
                        setAddModal({
                          open: true,
                          date: anchorDate,
                          startTime: `${String(h).padStart(2, "0")}:00`,
                        })
                      }
                      className="cursor-pointer border-b border-[#19241d] hover:bg-[#162119]"
                      style={{ height: HOUR_HEIGHT_PX }}
                    />
                  ))}

                  {layoutTimedBlocks(
                    (tasksByDate.get(anchorDate) ?? []).filter(
                      (t): t is CalendarTaskItem & { startTime: string } => Boolean(t.startTime),
                    ),
                  ).map(({ task, startMin, endMin, colIndex, colCount }) => {
                    const offsetMin = startMin - TIMELINE_START_HOUR * 60;
                    const top = Math.max(0, (offsetMin / 60) * HOUR_HEIGHT_PX);
                    const height = Math.max(38, ((endMin - startMin) / 60) * HOUR_HEIGHT_PX - 4);
                    const widthPct = 100 / colCount;
                    const color = task.category?.color ?? "#7fd493";

                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveTask(task);
                        }}
                        style={{
                          top,
                          height,
                          left: `calc(${colIndex * widthPct}% + 10px)`,
                          width: `calc(${widthPct}% - 20px)`,
                          backgroundColor: hexToTint(color, 0.2),
                          borderLeftColor: color,
                        }}
                        className="absolute flex items-center justify-between gap-3 rounded-lg border-l-[3px] px-4 py-2 text-left transition hover:brightness-110"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#f1f5f2]">
                            {task.title}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] capitalize text-[#b8c8bd]">
                            <StatusGlyph status={task.status} className="h-3 w-3" />
                            {task.status}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs font-medium text-[#d5e5da]">
                          {task.category?.name ?? "Task"} · {formatDurationCompact(task.allocatedMin)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[#1c2920] p-3">
                <button
                  type="button"
                  onClick={() => setAddModal({ open: true, date: anchorDate, startTime: null })}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#26362b] bg-[#162019] px-3.5 py-2 text-xs font-medium text-[#dce7df] hover:border-[#395040]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add task
                </button>
              </div>
            </div>
          )}

          {isLoading && (
            <p className="px-5 py-3 text-xs text-[#6d8274]">Loading calendar tasks...</p>
          )}
        </section>

        {/* Right Rail: On Your Schedule + Focus Music */}
        <aside className="flex min-h-0 flex-col gap-3">
          <section className="flex min-h-0 flex-1 flex-col rounded-2xl border border-[#1f2d23] bg-[#121a14] p-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7fc78c]">
              {calendarSystem === "ethiopic"
                ? formatEthiopicScheduleEyebrowAm(selectedDate)
                : formatScheduleEyebrow(selectedDate)}
            </p>
            <h3 className="mt-0.5 text-base font-bold text-[#f1f5f2]">On your schedule</h3>

            <div className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
              {selectedDayTasks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#26362b] bg-[#0f1611] px-4 py-6 text-center text-xs text-[#7e9184]">
                  No tasks scheduled for this day.
                </div>
              ) : (
                selectedDayTasks.map((task) => {
                  const color = task.category?.color ?? "#7fd493";
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => setActiveTask(task)}
                      style={{
                        backgroundColor: hexToTint(color, 0.16),
                        borderLeftColor: color,
                      }}
                      className="w-full rounded-xl border-l-[3px] px-3.5 py-3 text-left transition hover:brightness-110"
                    >
                      <p className="text-[11px] font-medium text-[#b8c9bd]">
                        {task.startTime ? `${task.startTime} · ` : ""}
                        {formatDurationCompact(task.allocatedMin)}
                      </p>
                      <p className="mt-0.5 truncate text-sm font-semibold text-[#f1f5f2]">
                        {task.title}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-[11px] capitalize text-[#a4b6aa]">
                        <StatusGlyph status={task.status} className="h-3 w-3" />
                        <span>{task.status}</span>
                        {task.category && (
                          <>
                            <span>·</span>
                            <span>{task.category.name}</span>
                          </>
                        )}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          <FocusMusicCard />
        </aside>
      </div>

      {/* Category Legend Footer */}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-[11px] text-[#7e9184]">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setManageCategoriesOpen(true)}
            title="Manage categories"
            className="rounded-md border border-transparent px-1.5 py-0.5 font-semibold uppercase tracking-[0.14em] text-[#7fc78c] transition hover:border-[var(--t-border-strong)] hover:bg-[var(--t-elevated)] hover:text-[#a7e8b2]"
          >
            Categories
          </button>
          {categories.map((cat) => (
            <span key={cat.id} className="inline-flex items-center gap-1.5 text-[#b6c6bb]">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: cat.color }}
              />
              {cat.name}
            </span>
          ))}
        </div>
        <span>All times shown in your local time</span>
      </footer>

      <ManageCategoriesModal
        open={manageCategoriesOpen}
        categories={categories}
        onClose={() => setManageCategoriesOpen(false)}
      />

      <AddTaskModal
        open={addModal.open}
        defaultDate={addModal.date}
        defaultStartTime={addModal.startTime}
        categories={categories}
        calendarSystem={calendarSystem}
        onClose={() => setAddModal((prev) => ({ ...prev, open: false }))}
      />

      <TaskDetailModal
        task={activeTask}
        categories={categories}
        calendarSystem={calendarSystem}
        onClose={() => setActiveTask(null)}
      />
    </div>
  );
}
