import { useEffect, useMemo, useState } from "react";
import { Check, Pause, Play, Plus, X } from "lucide-react";
import type { TimerMode } from "@temesto/shared";
import { addDays, formatDurationCompact, toDateKey } from "../calendar/dateUtils";
import { useCalendarTasks } from "../calendar/useCalendar";
import { MiniMusicPill } from "../music/MiniMusicPill";
import { useCreateThought } from "../thoughts/useThoughts";
import { useTimer } from "./TimerContext";
import { formatClock } from "./timerEngine";

const MODE_OPTIONS: Array<{ value: TimerMode; label: string }> = [
  { value: "pomodoro", label: "Pomodoro" },
  { value: "countdown", label: "Countdown" },
  { value: "stopwatch", label: "Flowtime" },
];

const RING_SIZE = 264;
const RING_STROKE = 3.5;
const RING_RADIUS = (RING_SIZE - 36) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function TimerPage() {
  const {
    state,
    displaySec,
    progress,
    pendingSyncCount,
    setMode,
    adjustTarget,
    extendBy,
    linkTask,
    start,
    pause,
    resume,
    finish,
    discard,
    dismissNotice,
  } = useTimer();

  const [thoughtOpen, setThoughtOpen] = useState(false);
  const [thoughtDraft, setThoughtDraft] = useState("");
  const [thoughtSaved, setThoughtSaved] = useState(false);
  const [taskMenuOpen, setTaskMenuOpen] = useState(false);
  const createThought = useCreateThought();

  // Keyboard shortcut: Space toggles Start / Pause / Resume when not typing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      if (thoughtOpen) return;
      e.preventDefault();
      if (state.status === "idle") start();
      else if (state.status === "running") pause();
      else resume();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state.status, start, pause, resume, thoughtOpen]);

  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const { data: linkableTasks = [] } = useCalendarTasks(
    addDays(todayKey, -1),
    addDays(todayKey, 7),
  );

  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progress);
  const dotAngleRad = progress * 2 * Math.PI - Math.PI / 2;
  const cx = RING_SIZE / 2;
  const cy = RING_SIZE / 2;
  const dotX = cx + RING_RADIUS * Math.cos(dotAngleRad);
  const dotY = cy + RING_RADIUS * Math.sin(dotAngleRad);

  const statusEyebrow =
    state.status === "running"
      ? state.phase === "focus"
        ? "Focus in progress"
        : "Break in progress"
      : state.status === "paused"
        ? "Session paused"
        : state.phase === "short_break"
          ? "Ready for short break"
          : state.phase === "long_break"
            ? "Ready for long break"
            : "Ready to focus";

  const modeSubLabel =
    state.mode === "stopwatch"
      ? "FLOWTIME / STOPWATCH"
      : state.mode === "countdown"
        ? "COUNTDOWN / FOCUS BLOCK"
        : state.phase === "short_break"
          ? "POMODORO / SHORT BREAK"
          : state.phase === "long_break"
            ? "POMODORO / LONG BREAK"
            : "POMODORO / FOCUS BLOCK";

  const handleCaptureThought = async () => {
    const trimmed = thoughtDraft.trim();
    if (!trimmed) return;
    await createThought.mutateAsync(trimmed);
    setThoughtDraft("");
    setThoughtSaved(true);
    window.setTimeout(() => {
      setThoughtSaved(false);
      setThoughtOpen(false);
    }, 650);
  };

  return (
    <div className="flex h-[calc(100vh-36px)] flex-col justify-center gap-3">
      {(pendingSyncCount > 0 || state.lastCompletedNotice) && (
        <div className="flex items-center justify-between gap-3">
          {state.lastCompletedNotice ? (
            <div className="flex flex-1 items-center justify-between rounded-xl border border-[#2a4531] bg-[#152419] px-4 py-2 text-xs">
              <div className="flex items-center gap-2 text-[#d7f3dc]">
                <Check className="h-3.5 w-3.5 text-[#a7e8b2]" />
                <span>
                  {state.lastCompletedNotice.phase === "focus"
                    ? `Focus session saved (${formatClock(state.lastCompletedNotice.elapsedSec)}).`
                    : "Break complete. Ready when you are."}
                </span>
              </div>
              <button
                type="button"
                onClick={dismissNotice}
                className="text-[#8fa396] hover:text-[#f1f5f2]"
                aria-label="Dismiss notice"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div />
          )}
          {pendingSyncCount > 0 && (
            <span className="rounded-lg border border-[#2a3f30] bg-[#16231a] px-3 py-1.5 text-xs text-[#a7e8b2]">
              Syncing session...
            </span>
          )}
        </div>
      )}

      {/* Main Timer Surface — compact, fits comfortably with zero scrolling */}
      <section className="relative flex flex-col items-center overflow-hidden rounded-2xl border border-[#1f2d23] bg-[#121a14] px-6 py-6">
        <div className="absolute right-4 top-4 z-20">
          <MiniMusicPill />
        </div>
        {/* Mode Switcher */}
        <div
          className="inline-flex rounded-xl border border-[#223026] bg-[#0e1510] p-1"
          role="tablist"
          aria-label="Timer mode"
        >
          {MODE_OPTIONS.map((option) => {
            const active = state.mode === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={state.status !== "idle"}
                onClick={() => setMode(option.value)}
                className={`rounded-lg px-5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-[#223728] text-[#a7e8b2]"
                    : "text-[#8fa396] hover:text-[#e1ebe4] disabled:opacity-50"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {/* Circular Timer Ring with Soft Glow Halo */}
        <div className="relative my-3 flex h-[264px] w-[264px] items-center justify-center">
          <div className="timer-halo pointer-events-none absolute -inset-12 rounded-full" />

          <svg width={RING_SIZE} height={RING_SIZE} className="relative z-10">
            {/* Subtle outer tick marks */}
            {Array.from({ length: 60 }).map((_, idx) => {
              const angle = (idx / 60) * 2 * Math.PI - Math.PI / 2;
              const isMajor = idx % 5 === 0;
              const r1 = RING_RADIUS + (isMajor ? 9 : 11);
              const r2 = RING_RADIUS + 15;
              return (
                <line
                  key={idx}
                  x1={cx + r1 * Math.cos(angle)}
                  y1={cy + r1 * Math.sin(angle)}
                  x2={cx + r2 * Math.cos(angle)}
                  y2={cy + r2 * Math.sin(angle)}
                  stroke={isMajor ? "#36503e" : "#223127"}
                  strokeWidth={isMajor ? 1.5 : 1}
                  strokeLinecap="round"
                />
              );
            })}

            {/* Track ring */}
            <circle
              cx={cx}
              cy={cy}
              r={RING_RADIUS}
              fill="none"
              stroke="var(--t-ring-track)"
              strokeWidth={RING_STROKE}
            />

            {/* Active progress arc */}
            <circle
              cx={cx}
              cy={cy}
              r={RING_RADIUS}
              fill="none"
              stroke="var(--t-accent)"
              strokeWidth={RING_STROKE}
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={strokeDashoffset}
              transform={`rotate(-90 ${cx} ${cy})`}
              className="transition-[stroke-dashoffset] duration-200"
            />

            {/* Moving indicator dot */}
            <circle cx={dotX} cy={dotY} r={4.5} fill="var(--t-accent)" />
          </svg>

          {/* Center Readout */}
          <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center text-center">
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7fc78c]">
              {statusEyebrow}
            </span>
            <span className="mt-2 font-sans text-[62px] font-bold leading-none tracking-tight tabular-nums text-[#f1f5f2]">
              {formatClock(displaySec)}
            </span>
            <span className="mt-2.5 text-[10px] font-medium uppercase tracking-[0.16em] text-[#6d8274]">
              {modeSubLabel}
            </span>
          </div>
        </div>

        {/* Primary Controls */}
        <div className="relative z-10 flex flex-col items-center gap-3">
          {state.status === "idle" ? (
            <div className="flex items-center gap-3">
              {state.mode !== "stopwatch" && (
                <button
                  type="button"
                  onClick={() => adjustTarget(-5 * 60)}
                  className="rounded-lg border border-[#26362b] bg-[#162019] px-4 py-2 text-xs font-medium text-[#b9c8be] transition hover:border-[#395040] hover:text-[#f1f5f2]"
                >
                  − 5 min
                </button>
              )}
              <button
                type="button"
                onClick={start}
                className="inline-flex items-center gap-2 rounded-lg bg-[#a7e8b2] px-6 py-2.5 text-sm font-semibold text-[#0a170d] transition hover:bg-[#bceec4]"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Start focus
              </button>
              {state.mode !== "stopwatch" && (
                <button
                  type="button"
                  onClick={() => adjustTarget(5 * 60)}
                  className="rounded-lg border border-[#26362b] bg-[#162019] px-4 py-2 text-xs font-medium text-[#b9c8be] transition hover:border-[#395040] hover:text-[#f1f5f2]"
                >
                  + 5 min
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3">
                {state.mode !== "stopwatch" && (
                  <button
                    type="button"
                    onClick={() => extendBy(5 * 60)}
                    className="rounded-lg border border-[#26362b] bg-[#162019] px-4 py-2 text-xs font-medium text-[#b9c8be] transition hover:border-[#395040] hover:text-[#f1f5f2]"
                  >
                    + 5 min
                  </button>
                )}
                <button
                  type="button"
                  onClick={state.status === "running" ? pause : resume}
                  className="inline-flex min-w-[120px] items-center justify-center gap-2 rounded-lg bg-[#a7e8b2] px-6 py-2.5 text-sm font-semibold text-[#0a170d] transition hover:bg-[#bceec4]"
                >
                  {state.status === "running" ? (
                    <>
                      <Pause className="h-3.5 w-3.5 fill-current" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Resume
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={finish}
                  className="rounded-lg border border-[#26362b] bg-[#162019] px-5 py-2 text-xs font-semibold text-[#dce7df] transition hover:border-[#395040] hover:bg-[#1b271f]"
                >
                  Finish
                </button>
              </div>
              <button
                type="button"
                onClick={discard}
                className="rounded-lg border border-[#202d24] bg-transparent px-4 py-1.5 text-xs font-medium text-[#8fa396] transition hover:border-[#394f40] hover:text-[#f1f5f2]"
              >
                Discard
              </button>
            </>
          )}

          {state.status === "idle" && (
            <p className="mt-1 text-xs text-[#6d8274]">
              {state.mode === "stopwatch"
                ? "Count up and finish whenever you're ready."
                : "A sound will let you know when the session ends."}
            </p>
          )}
        </div>

        {/* Session Task Bar */}
        <div className="mt-6 flex w-full max-w-[680px] flex-wrap items-center justify-between gap-3 rounded-xl border border-[#213026] bg-[#101712] px-5 py-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#667a6c]">
              Session Task
            </p>
            <p className="mt-0.5 text-sm font-semibold text-[#edf3ef]">
              {state.linkedTask ? state.linkedTask.title : "Standalone session"}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {state.linkedTask ? (
              <button
                type="button"
                onClick={() => linkTask(null)}
                className="rounded-lg border border-[#2c4433] bg-[#1c2e22] px-3.5 py-1.5 text-xs font-semibold text-[#a7e8b2] hover:bg-[#23392a]"
              >
                Calendar task · Unlink
              </button>
            ) : (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setTaskMenuOpen((o) => !o)}
                  className="rounded-lg border border-[#26362b] bg-[#162019] px-3.5 py-1.5 text-xs font-medium text-[#dce7df] transition hover:border-[#395040]"
                >
                  Link a task ▾
                </button>
                {taskMenuOpen && (
                  <div className="absolute bottom-full right-0 z-30 mb-2 w-64 rounded-xl border border-[#26362b] bg-[#131b16] p-1.5 shadow-2xl">
                    {linkableTasks.length === 0 ? (
                      <p className="px-3 py-2 text-xs text-[#7e9184]">
                        No upcoming calendar tasks yet.
                      </p>
                    ) : (
                      <ul className="max-h-56 space-y-1 overflow-y-auto">
                        {linkableTasks.map((t) => (
                          <li key={t.id}>
                            <button
                              type="button"
                              onClick={() => {
                                linkTask(
                                  { id: t.id, title: t.title, categoryId: t.categoryId },
                                  t.allocatedMin * 60,
                                );
                                setTaskMenuOpen(false);
                              }}
                              className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#dce7df] hover:bg-[#1e2c22]"
                            >
                              <span className="truncate font-medium">{t.title}</span>
                              <span className="shrink-0 text-[10px] text-[#7e9184]">
                                {formatDurationCompact(t.allocatedMin)}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setThoughtOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#26362b] bg-[#162019] px-3.5 py-1.5 text-xs font-semibold text-[#e1ebe4] transition hover:border-[#395040] hover:bg-[#1c2820]"
            >
              <Plus className="h-3.5 w-3.5" />
              Capture thought
            </button>
          </div>
        </div>
      </section>

      <p className="text-center text-[11px] tracking-[0.06em] text-[#5e7264]">
        Press <span className="font-semibold text-[#7fc78c]">Space</span> to start or pause. Capture a
        distraction anytime without leaving your session.
      </p>

      {/* Lightweight Quick Thought Capture Modal */}
      {thoughtOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Capture thought"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#243429] bg-[#131b16] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#f1f5f2]">Capture a thought</h2>
              <button
                type="button"
                onClick={() => setThoughtOpen(false)}
                className="text-[#7f9285] hover:text-[#f1f5f2]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              autoFocus
              type="text"
              placeholder="What's distracting you? Park it here..."
              value={thoughtDraft}
              onChange={(e) => setThoughtDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCaptureThought();
              }}
              className="mt-3 w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3.5 py-2.5 text-sm text-[#f1f5f2] placeholder-[#586a5e] outline-none focus:border-[#7fc78c]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setThoughtOpen(false)}
                className="rounded-lg border border-[#26352b] px-3.5 py-1.5 text-xs text-[#98aa9e] hover:text-[#f1f5f2]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCaptureThought}
                className="rounded-lg bg-[#a7e8b2] px-4 py-1.5 text-xs font-semibold text-[#0a170d] hover:bg-[#bceec4]"
              >
                {thoughtSaved ? "Saved!" : "Save thought"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
