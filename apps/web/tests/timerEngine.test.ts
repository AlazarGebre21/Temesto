import { describe, expect, it } from "vitest";
import {
  buildFocusSessionPayload,
  computeDisplaySec,
  computeElapsedSec,
  computeProgress,
  createInitialTimerState,
  formatClock,
  isTargetReached,
  timerReducer,
} from "../src/features/timer/timerEngine";

describe("timerEngine", () => {
  it("tracks elapsed and remaining time accurately across pauses (drift-free)", () => {
    let state = createInitialTimerState({
      pomoFocusMin: 25,
      pomoShortBreakMin: 5,
      pomoLongBreakMin: 15,
    });
    const t0 = 1_000_000;

    state = timerReducer(state, { type: "START", nowMs: t0, sessionId: "s-1" });
    // Jump ahead 10 minutes as if the tab was throttled/sleeping
    expect(computeElapsedSec(state, t0 + 600_000)).toBe(600);
    expect(computeDisplaySec(state, t0 + 600_000)).toBe(900);
    expect(computeProgress(state, t0 + 600_000)).toBeCloseTo(0.4, 2);

    // Pause at 10m, resume 5m later — active elapsed must stay 10m!
    state = timerReducer(state, { type: "PAUSE", nowMs: t0 + 600_000 });
    expect(computeElapsedSec(state, t0 + 900_000)).toBe(600);

    state = timerReducer(state, { type: "RESUME", nowMs: t0 + 900_000 });
    expect(computeElapsedSec(state, t0 + 960_000)).toBe(660);
    expect(computeDisplaySec(state, t0 + 960_000)).toBe(840);

    // Extend by +5 min mid-session
    state = timerReducer(state, { type: "EXTEND_BY", deltaSec: 300 });
    expect(computeDisplaySec(state, t0 + 960_000)).toBe(1140);
  });

  it("supports Flowtime (stopwatch) counting up and saving completed payload", () => {
    let state = createInitialTimerState();
    state = timerReducer(state, { type: "SET_MODE", mode: "stopwatch" });
    expect(state.targetDurationSec).toBeNull();

    const t0 = 2_000_000;
    state = timerReducer(state, { type: "START", nowMs: t0, sessionId: "flow-1" });
    expect(computeDisplaySec(state, t0 + 125_000)).toBe(125);
    expect(formatClock(computeDisplaySec(state, t0 + 125_000))).toBe("02:05");
    expect(isTargetReached(state, t0 + 9_999_999)).toBe(false);

    const payload = buildFocusSessionPayload(state, "completed", t0 + 125_000);
    expect(payload).not.toBeNull();
    expect(payload!.mode).toBe("stopwatch");
    expect(payload!.plannedDurationSec).toBeNull();
    expect(payload!.actualDurationSec).toBe(125);
    expect(payload!.calendarTaskId).toBeNull();
  });

  it("cycles Pomodoro breaks cleanly and excludes break phases from analytics payloads", () => {
    const prefs = { pomoFocusMin: 25, pomoShortBreakMin: 5, pomoLongBreakMin: 15 };
    let state = createInitialTimerState(prefs);
    const t0 = 3_000_000;

    // 4th completed focus triggers long_break
    state = { ...state, completedPomodoros: 3 };
    state = timerReducer(state, { type: "START", nowMs: t0, sessionId: "p-4" });
    expect(isTargetReached(state, t0 + 25 * 60_000)).toBe(true);

    const focusPayload = buildFocusSessionPayload(state, "completed", t0 + 25 * 60_000);
    expect(focusPayload?.actualDurationSec).toBe(1500);

    state = timerReducer(state, { type: "COMPLETE_CURRENT", nowMs: t0 + 25 * 60_000, prefs });
    expect(state.phase).toBe("long_break");
    expect(state.targetDurationSec).toBe(15 * 60);

    // Starting and finishing a break must return null payload (focus time only!)
    state = timerReducer(state, { type: "START", nowMs: t0 + 30 * 60_000, sessionId: "brk-1" });
    expect(buildFocusSessionPayload(state, "completed", t0 + 45 * 60_000)).toBeNull();
  });

  it("preserves linked task metadata on focus payload when optionally linked", () => {
    let state = createInitialTimerState();
    state = timerReducer(state, {
      type: "LINK_TASK",
      task: { id: "task-1", title: "Design system", categoryId: "cat-1" },
      suggestedDurationSec: 5400,
    });
    expect(state.targetDurationSec).toBe(5400);

    state = timerReducer(state, { type: "START", nowMs: 1000, sessionId: "s-linked" });
    const payload = buildFocusSessionPayload(state, "interrupted", 1000 + 600_000);
    expect(payload?.calendarTaskId).toBe("task-1");
    expect(payload?.categoryId).toBe("cat-1");
    expect(payload?.status).toBe("interrupted");
    expect(payload?.actualDurationSec).toBe(600);
  });
});
