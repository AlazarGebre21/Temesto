import { Link, Navigate, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  BarChart3,
  Calendar,
  LayoutGrid,
  MessageSquareText,
  Pause,
  Play,
  Settings,
  Timer,
  User,
} from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { useCurrentUser } from "../features/auth/useAuth";
import { MusicProvider } from "../features/music/MusicContext";
import { TimerProvider, useTimer } from "../features/timer/TimerContext";
import { formatClock } from "../features/timer/timerEngine";

const WORKSPACE_NAV = [
  { to: "/", label: "Calendar", icon: Calendar, end: true },
  { to: "/timer", label: "Timer", icon: Timer, end: false },
  { to: "/thoughts", label: "Thoughts", icon: MessageSquareText, end: false },
  { to: "/planner", label: "Planner", icon: LayoutGrid, end: false },
  { to: "/analytics", label: "Analytics", icon: BarChart3, end: false },
];

const BOTTOM_NAV = [
  { to: "/settings", label: "Settings", icon: Settings },
  { to: "/account", label: "Account", icon: User },
];

function PersistentMiniTimerBar() {
  const { pathname } = useLocation();
  const { state, displaySec, pause, resume } = useTimer();
  if (state.status === "idle" || pathname === "/timer") return null;

  const phaseLabel =
    state.phase === "focus"
      ? state.status === "paused"
        ? "Paused"
        : "Focusing"
      : state.phase === "long_break"
        ? "Long break"
        : "Short break";

  const taskLabel = state.linkedTask?.title ?? "Standalone session";

  return (
    <div className="sticky bottom-3 z-30 mt-3 px-1">
      <div className="flex items-center justify-between rounded-2xl border border-[var(--t-border-strong)] bg-[var(--t-card)]/95 px-4 py-2 shadow-lg backdrop-blur">
        <Link to="/timer" className="flex items-center gap-3 text-sm hover:opacity-90">
          <Timer className="h-4 w-4 text-[var(--t-accent-muted)]" />
          <span className="font-mono text-base font-semibold tabular-nums text-[var(--t-accent-muted)]">
            {formatClock(displaySec)}
          </span>
          <span className="text-[var(--t-fg)]">
            {phaseLabel}
            <span className="mx-1.5 text-[var(--t-fg-muted)]">·</span>
            <span className="text-[var(--t-fg-secondary)]">{taskLabel}</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={state.status === "running" ? pause : resume}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[var(--t-accent-muted)] transition hover:bg-[var(--t-elevated)]"
        >
          {state.status === "running" ? (
            <>
              <Pause className="h-3.5 w-3.5" />
              Pause
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" />
              Resume
            </>
          )}
        </button>
      </div>
    </div>
  );
}

function ShellLayout() {
  return (
    <div className="flex min-h-screen gap-4 bg-[var(--t-bg)] p-3.5 text-[var(--t-fg)]">
      {/* Self-Contained Floating Left Sidebar */}
      <aside className="sticky top-3.5 flex h-[calc(100vh-28px)] w-[212px] shrink-0 flex-col justify-between rounded-2xl border border-[var(--t-border)] bg-[var(--t-sidebar)] px-3.5 py-5 shadow-lg shadow-black/15">
        <div className="space-y-7">
          <div className="px-2.5">
            <BrandLogo />
          </div>

          <nav className="space-y-1">
            {WORKSPACE_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium tracking-[0.02em] transition ${
                      isActive
                        ? "bg-[var(--t-accent-soft)] text-[var(--t-accent-muted)]"
                        : "text-[var(--t-fg-secondary)] hover:bg-[var(--t-elevated)] hover:text-[var(--t-fg)]"
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-[var(--t-border)] pt-3">
          <nav className="space-y-1">
            {BOTTOM_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium tracking-[0.02em] transition ${
                      isActive
                        ? "bg-[var(--t-accent-soft)] text-[var(--t-accent-muted)]"
                        : "text-[var(--t-fg-secondary)] hover:bg-[var(--t-elevated)] hover:text-[var(--t-fg)]"
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-2 py-1">
          <Outlet />
        </main>
        <PersistentMiniTimerBar />
      </div>
    </div>
  );
}

export function AppShell() {
  const { data: user, isLoading } = useCurrentUser();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--t-bg)] text-sm text-[var(--t-fg-secondary)]">
        Loading...
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" replace />;

  return (
    <MusicProvider>
      <TimerProvider
        preferences={{
          pomoFocusMin: user.pomoFocusMin,
          pomoShortBreakMin: user.pomoShortBreakMin,
          pomoLongBreakMin: user.pomoLongBreakMin,
        }}
      >
        <ShellLayout />
      </TimerProvider>
    </MusicProvider>
  );
}
