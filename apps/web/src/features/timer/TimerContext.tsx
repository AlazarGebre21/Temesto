import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { TimerMode } from "@temesto/shared";
import { notifyPhaseCompleted, playCompletionChime } from "../../lib/notifications";
import { loadLocalPreferences } from "../../lib/preferences";
import { enqueueFocusSession, flushSessionOutbox } from "../../lib/sessionOutbox";
import {
  buildFocusSessionPayload,
  computeDisplaySec,
  computeElapsedSec,
  computeProgress,
  createInitialTimerState,
  DEFAULT_TIMER_PREFS,
  formatClock,
  isTargetReached,
  timerReducer,
  type LinkedTaskRef,
  type TimerPhase,
  type TimerPreferences,
  type TimerState,
} from "./timerEngine";

const TIMER_STORAGE_KEY = "temesto_timer_state_v1";
const TIMER_CHANNEL_NAME = "temesto_timer_channel_v1";

function loadPersistedState(prefs: TimerPreferences): TimerState {
  try {
    const raw = localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return createInitialTimerState(prefs);
    const parsed = JSON.parse(raw) as TimerState;
    if (!parsed || typeof parsed !== "object" || !parsed.mode || !parsed.status) {
      return createInitialTimerState(prefs);
    }
    return parsed;
  } catch {
    return createInitialTimerState(prefs);
  }
}

function savePersistedState(state: TimerState): void {
  try {
    localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

interface TimerContextValue {
  state: TimerState;
  displaySec: number;
  elapsedSec: number;
  progress: number;
  pendingSyncCount: number;
  setMode: (mode: TimerMode) => void;
  setPhase: (phase: TimerPhase) => void;
  adjustTarget: (deltaSec: number) => void;
  extendBy: (deltaSec: number) => void;
  linkTask: (task: LinkedTaskRef | null, suggestedDurationSec?: number) => void;
  start: () => void;
  pause: () => void;
  resume: () => void;
  finish: () => void;
  discard: () => void;
  dismissNotice: () => void;
  startWithTask: (task: LinkedTaskRef, durationMin?: number) => void;
}

const TimerContext = createContext<TimerContextValue | null>(null);

export function TimerProvider({
  children,
  preferences = DEFAULT_TIMER_PREFS,
}: {
  children: ReactNode;
  preferences?: TimerPreferences;
}) {
  const queryClient = useQueryClient();
  const [state, dispatch] = useReducer(timerReducer, preferences, loadPersistedState);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pendingSyncCount, setPendingSyncCount] = useState(0);

  const channelRef = useRef<BroadcastChannel | null>(null);
  const lastBroadcastRef = useRef<string>("");
  const prefsRef = useRef(preferences);
  prefsRef.current = preferences;
  const stateRef = useRef(state);
  stateRef.current = state;

  const commitSessionAndFlush = useCallback(
    (payload: ReturnType<typeof buildFocusSessionPayload>) => {
      if (!payload) return;
      enqueueFocusSession(payload);
      setPendingSyncCount((c) => c + 1);
      void flushSessionOutbox().then((synced) => {
        if (synced > 0) {
          setPendingSyncCount(0);
          void queryClient.invalidateQueries({ queryKey: ["analytics"] });
          void queryClient.invalidateQueries({ queryKey: ["calendar-tasks"] });
        }
      });
    },
    [queryClient],
  );

  // Flush any offline queued sessions on mount and reconnect
  useEffect(() => {
    void flushSessionOutbox();
    const onOnline = () => void flushSessionOutbox();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  // Persist to localStorage and broadcast across tabs on state change
  useEffect(() => {
    const serialized = JSON.stringify(state);
    if (serialized === lastBroadcastRef.current) return;
    lastBroadcastRef.current = serialized;
    savePersistedState(state);
    channelRef.current?.postMessage({ type: "STATE_UPDATE", state });
  }, [state]);

  // Multi-tab sync via BroadcastChannel + storage event fallback
  useEffect(() => {
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(TIMER_CHANNEL_NAME);
      channelRef.current = channel;
      channel.onmessage = (event) => {
        if (event.data?.type === "STATE_UPDATE" && event.data.state) {
          const incoming = JSON.stringify(event.data.state);
          if (incoming !== lastBroadcastRef.current) {
            lastBroadcastRef.current = incoming;
            dispatch({ type: "HYDRATE", state: event.data.state as TimerState });
          }
        }
      };
      return () => {
        channel.close();
        channelRef.current = null;
      };
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === TIMER_STORAGE_KEY && e.newValue && e.newValue !== lastBroadcastRef.current) {
        try {
          const parsed = JSON.parse(e.newValue) as TimerState;
          lastBroadcastRef.current = e.newValue;
          dispatch({ type: "HYDRATE", state: parsed });
        } catch {
          // ignore malformed storage
        }
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // High-frequency timestamp tick + immediate visibilitychange catch-up (zero drift)
  useEffect(() => {
    if (state.status !== "running") return;

    const tick = () => {
      const now = Date.now();
      setNowMs(now);
      const current = stateRef.current;
      if (isTargetReached(current, now)) {
        const payload = buildFocusSessionPayload(current, "completed", now);
        dispatch({ type: "COMPLETE_CURRENT", nowMs: now, prefs: prefsRef.current });
        commitSessionAndFlush(payload);
        const localPrefs = loadLocalPreferences();
        if (localPrefs.completionSound) {
          playCompletionChime();
        }
        if (localPrefs.desktopAlerts) {
          notifyPhaseCompleted(
            current.phase === "focus" ? "Focus session complete" : "Break finished",
            current.phase === "focus"
              ? current.linkedTask
                ? `Finished focusing on ${current.linkedTask.title}.`
                : "Nice work! Take a short breather."
              : "Ready for your next focus session.",
          );
        }
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    const onVisibility = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [state.status, commitSessionAndFlush]);

  const displaySec = useMemo(() => computeDisplaySec(state, nowMs), [state, nowMs]);
  const elapsedSec = useMemo(() => computeElapsedSec(state, nowMs), [state, nowMs]);
  const progress = useMemo(() => computeProgress(state, nowMs), [state, nowMs]);

  // Live countdown in browser tab title
  useEffect(() => {
    if (state.status === "idle") {
      document.title = "Temesጦ";
      return;
    }
    const label = state.phase === "focus" ? (state.linkedTask?.title ?? "Focus") : "Break";
    document.title = `${formatClock(displaySec)} — ${label} · Temesጦ`;
  }, [state.status, state.phase, state.linkedTask, displaySec]);

  const value = useMemo<TimerContextValue>(
    () => ({
      state,
      displaySec,
      elapsedSec,
      progress,
      pendingSyncCount,
      setMode: (mode) => dispatch({ type: "SET_MODE", mode, prefs: prefsRef.current }),
      setPhase: (phase) => dispatch({ type: "SET_PHASE", phase, prefs: prefsRef.current }),
      adjustTarget: (deltaSec) => dispatch({ type: "ADJUST_TARGET", deltaSec }),
      extendBy: (deltaSec) => dispatch({ type: "EXTEND_BY", deltaSec }),
      linkTask: (task, suggestedDurationSec) =>
        dispatch({ type: "LINK_TASK", task, suggestedDurationSec }),
      start: () => {
        if (typeof Notification !== "undefined" && Notification.permission === "default") {
          void Notification.requestPermission().catch(() => undefined);
        }
        const now = Date.now();
        setNowMs(now);
        dispatch({ type: "START", nowMs: now, sessionId: crypto.randomUUID() });
      },
      pause: () => {
        const now = Date.now();
        setNowMs(now);
        dispatch({ type: "PAUSE", nowMs: now });
      },
      resume: () => {
        const now = Date.now();
        setNowMs(now);
        dispatch({ type: "RESUME", nowMs: now });
      },
      finish: () => {
        const now = Date.now();
        const current = stateRef.current;
        const payload = buildFocusSessionPayload(
          current,
          current.mode === "stopwatch" ? "completed" : "interrupted",
          now,
        );
        dispatch({ type: "COMPLETE_CURRENT", nowMs: now, prefs: prefsRef.current });
        commitSessionAndFlush(payload);
      },
      discard: () => dispatch({ type: "DISCARD", prefs: prefsRef.current }),
      dismissNotice: () => dispatch({ type: "DISMISS_NOTICE" }),
      startWithTask: (task, durationMin) => {
        const current = stateRef.current;
        if (current.status !== "idle") return;
        const suggestedDurationSec = durationMin ? durationMin * 60 : undefined;
        dispatch({ type: "LINK_TASK", task, suggestedDurationSec });
        const now = Date.now();
        setNowMs(now);
        dispatch({ type: "START", nowMs: now, sessionId: crypto.randomUUID() });
      },
    }),
    [state, displaySec, elapsedSec, progress, pendingSyncCount, commitSessionAndFlush],
  );

  return <TimerContext.Provider value={value}>{children}</TimerContext.Provider>;
}

export function useTimer(): TimerContextValue {
  const ctx = useContext(TimerContext);
  if (!ctx) {
    throw new Error("useTimer must be used within a TimerProvider");
  }
  return ctx;
}
