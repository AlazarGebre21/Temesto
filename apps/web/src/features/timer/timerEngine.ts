import type { SessionStatus, TimerMode } from "@temesto/shared";

export type TimerPhase = "focus" | "short_break" | "long_break";
export type TimerRunStatus = "idle" | "running" | "paused";

export interface LinkedTaskRef {
  id: string;
  title: string;
  categoryId: string | null;
}

export interface TimerPreferences {
  pomoFocusMin: number;
  pomoShortBreakMin: number;
  pomoLongBreakMin: number;
}

export interface TimerState {
  sessionId: string | null;
  mode: TimerMode;
  phase: TimerPhase;
  completedPomodoros: number;
  status: TimerRunStatus;
  targetDurationSec: number | null; // null only in stopwatch (flowtime) mode
  startedAtMs: number | null;
  pausedAtMs: number | null;
  accumulatedPausedMs: number;
  linkedTask: LinkedTaskRef | null;
  lastCompletedNotice: {
    phase: TimerPhase;
    elapsedSec: number;
    finishedAtMs: number;
  } | null;
}

export const DEFAULT_TIMER_PREFS: TimerPreferences = {
  pomoFocusMin: 25,
  pomoShortBreakMin: 5,
  pomoLongBreakMin: 15,
};

export function getDefaultTargetSec(
  mode: TimerMode,
  phase: TimerPhase,
  prefs: TimerPreferences = DEFAULT_TIMER_PREFS,
): number | null {
  if (mode === "stopwatch") return null;
  if (mode === "countdown") return 45 * 60;
  if (phase === "short_break") return prefs.pomoShortBreakMin * 60;
  if (phase === "long_break") return prefs.pomoLongBreakMin * 60;
  return prefs.pomoFocusMin * 60;
}

export function createInitialTimerState(
  prefs: TimerPreferences = DEFAULT_TIMER_PREFS,
): TimerState {
  return {
    sessionId: null,
    mode: "pomodoro",
    phase: "focus",
    completedPomodoros: 0,
    status: "idle",
    targetDurationSec: getDefaultTargetSec("pomodoro", "focus", prefs),
    startedAtMs: null,
    pausedAtMs: null,
    accumulatedPausedMs: 0,
    linkedTask: null,
    lastCompletedNotice: null,
  };
}

export type TimerAction =
  | { type: "SET_MODE"; mode: TimerMode; prefs?: TimerPreferences }
  | { type: "SET_PHASE"; phase: TimerPhase; prefs?: TimerPreferences }
  | { type: "ADJUST_TARGET"; deltaSec: number }
  | { type: "LINK_TASK"; task: LinkedTaskRef | null; suggestedDurationSec?: number }
  | { type: "START"; nowMs: number; sessionId: string }
  | { type: "PAUSE"; nowMs: number }
  | { type: "RESUME"; nowMs: number }
  | { type: "EXTEND_BY"; deltaSec: number }
  | { type: "COMPLETE_CURRENT"; nowMs: number; prefs?: TimerPreferences }
  | { type: "DISCARD"; prefs?: TimerPreferences }
  | { type: "DISMISS_NOTICE" }
  | { type: "HYDRATE"; state: TimerState };

export function timerReducer(state: TimerState, action: TimerAction): TimerState {
  switch (action.type) {
    case "HYDRATE":
      return action.state;

    case "DISMISS_NOTICE":
      return { ...state, lastCompletedNotice: null };

    case "SET_MODE": {
      if (state.status !== "idle") return state;
      return {
        ...state,
        mode: action.mode,
        phase: "focus",
        targetDurationSec: getDefaultTargetSec(action.mode, "focus", action.prefs),
        lastCompletedNotice: null,
      };
    }

    case "SET_PHASE": {
      if (state.status !== "idle" || state.mode !== "pomodoro") return state;
      return {
        ...state,
        phase: action.phase,
        targetDurationSec: getDefaultTargetSec("pomodoro", action.phase, action.prefs),
        lastCompletedNotice: null,
      };
    }

    case "ADJUST_TARGET": {
      if (state.status !== "idle" || state.targetDurationSec === null) return state;
      const next = Math.max(5 * 60, Math.min(180 * 60, state.targetDurationSec + action.deltaSec));
      return { ...state, targetDurationSec: next };
    }

    case "LINK_TASK": {
      const nextTarget =
        state.status === "idle" &&
        action.suggestedDurationSec &&
        state.mode !== "stopwatch"
          ? Math.max(60, Math.min(180 * 60, action.suggestedDurationSec))
          : state.targetDurationSec;
      return {
        ...state,
        linkedTask: action.task,
        targetDurationSec: nextTarget,
      };
    }

    case "START": {
      if (state.status !== "idle") return state;
      return {
        ...state,
        sessionId: action.sessionId,
        status: "running",
        startedAtMs: action.nowMs,
        pausedAtMs: null,
        accumulatedPausedMs: 0,
        lastCompletedNotice: null,
      };
    }

    case "PAUSE": {
      if (state.status !== "running" || state.startedAtMs === null) return state;
      return {
        ...state,
        status: "paused",
        pausedAtMs: action.nowMs,
      };
    }

    case "RESUME": {
      if (state.status !== "paused" || state.pausedAtMs === null) return state;
      const pausedDelta = Math.max(0, action.nowMs - state.pausedAtMs);
      return {
        ...state,
        status: "running",
        pausedAtMs: null,
        accumulatedPausedMs: state.accumulatedPausedMs + pausedDelta,
      };
    }

    case "EXTEND_BY": {
      if (state.targetDurationSec === null) return state;
      const next = Math.max(60, Math.min(24 * 60 * 60, state.targetDurationSec + action.deltaSec));
      return { ...state, targetDurationSec: next };
    }

    case "COMPLETE_CURRENT": {
      const prefs = action.prefs ?? DEFAULT_TIMER_PREFS;
      const elapsedSec = computeElapsedSec(state, action.nowMs);
      const finishedPhase = state.phase;

      let nextPhase: TimerPhase = "focus";
      let nextCompletedPomodoros = state.completedPomodoros;

      if (state.mode === "pomodoro") {
        if (finishedPhase === "focus") {
          nextCompletedPomodoros += 1;
          nextPhase = nextCompletedPomodoros % 4 === 0 ? "long_break" : "short_break";
        } else {
          nextPhase = "focus";
        }
      }

      return {
        ...state,
        sessionId: null,
        phase: nextPhase,
        completedPomodoros: nextCompletedPomodoros,
        status: "idle",
        targetDurationSec: getDefaultTargetSec(state.mode, nextPhase, prefs),
        startedAtMs: null,
        pausedAtMs: null,
        accumulatedPausedMs: 0,
        lastCompletedNotice: {
          phase: finishedPhase,
          elapsedSec,
          finishedAtMs: action.nowMs,
        },
      };
    }

    case "DISCARD": {
      const prefs = action.prefs ?? DEFAULT_TIMER_PREFS;
      return {
        ...state,
        sessionId: null,
        status: "idle",
        targetDurationSec: getDefaultTargetSec(state.mode, state.phase, prefs),
        startedAtMs: null,
        pausedAtMs: null,
        accumulatedPausedMs: 0,
        lastCompletedNotice: null,
      };
    }
  }
}

/**
 * Computes exact elapsed active focus seconds from timestamps (immune to tab throttling).
 */
export function computeElapsedSec(state: TimerState, nowMs: number): number {
  if (state.status === "idle" || state.startedAtMs === null) return 0;
  const effectiveNow =
    state.status === "paused" && state.pausedAtMs !== null ? state.pausedAtMs : nowMs;
  const elapsedMs = Math.max(0, effectiveNow - state.startedAtMs - state.accumulatedPausedMs);
  return Math.floor(elapsedMs / 1000);
}

/**
 * Returns remaining seconds for countdown/pomodoro, or elapsed seconds for flowtime/stopwatch.
 */
export function computeDisplaySec(state: TimerState, nowMs: number): number {
  if (state.targetDurationSec === null) {
    return computeElapsedSec(state, nowMs);
  }
  if (state.status === "idle") {
    return state.targetDurationSec;
  }
  const elapsed = computeElapsedSec(state, nowMs);
  return Math.max(0, state.targetDurationSec - elapsed);
}

export function computeProgress(state: TimerState, nowMs: number): number {
  if (state.status === "idle") return 0;
  if (state.targetDurationSec === null || state.targetDurationSec <= 0) {
    // Gentle repeating 60-min visual sweep for open-ended flowtime
    return (computeElapsedSec(state, nowMs) % 3600) / 3600;
  }
  return Math.min(1, computeElapsedSec(state, nowMs) / state.targetDurationSec);
}

export function isTargetReached(state: TimerState, nowMs: number): boolean {
  if (state.status !== "running" || state.targetDurationSec === null) return false;
  return computeElapsedSec(state, nowMs) >= state.targetDurationSec;
}

export function formatClock(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export interface SessionSavePayload {
  id: string;
  calendarTaskId: string | null;
  categoryId: string | null;
  mode: TimerMode;
  status: SessionStatus;
  plannedDurationSec: number | null;
  actualDurationSec: number;
  startedAt: string;
  endedAt: string;
}

/**
 * Builds the POST /api/sessions payload.
 * Returns null for break phases (analytics tracks focus time ONLY) or < 1s sessions.
 */
export function buildFocusSessionPayload(
  state: TimerState,
  endStatus: SessionStatus,
  nowMs: number,
): SessionSavePayload | null {
  if (state.phase !== "focus") return null;
  if (!state.sessionId || state.startedAtMs === null) return null;

  const rawElapsed = computeElapsedSec(state, nowMs);
  const cappedElapsed =
    state.targetDurationSec !== null && endStatus === "completed"
      ? Math.min(rawElapsed, state.targetDurationSec)
      : rawElapsed;

  const actualDurationSec = Math.max(0, cappedElapsed);
  if (actualDurationSec < 1) return null;

  const effectiveEndMs =
    state.status === "paused" && state.pausedAtMs !== null ? state.pausedAtMs : nowMs;

  return {
    id: state.sessionId,
    calendarTaskId: state.linkedTask?.id ?? null,
    categoryId: state.linkedTask?.categoryId ?? null,
    mode: state.mode,
    status: endStatus,
    plannedDurationSec: state.targetDurationSec,
    actualDurationSec,
    startedAt: new Date(state.startedAtMs).toISOString(),
    endedAt: new Date(Math.max(state.startedAtMs, effectiveEndMs)).toISOString(),
  };
}
