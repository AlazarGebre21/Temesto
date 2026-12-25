import { Link, Navigate, NavLink, Outlet } from "react-router-dom";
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
  const { state, displaySec, pause, resume } = useTimer();
  if (state.status === "idle") return null;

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
    <div className="sticky bottom-4 z-30 mx-6 mt-6">
      <div className="flex items-center justify-between rounded-xl border border-[#2a3f30] bg-[#16231a]/95 px-4 py-2.5 shadow-xl shadow-black/40 backdrop-blur">
        <Link to="/timer" className="flex items-center gap-3 text-sm hover:opacity-90">
          <Timer className="h-4 w-4 text-[#a7e8b2]" />
          <span className="font-mono text-base font-semibold tabular-nums text-[#a7e8b2]">
            {formatClock(displaySec)}
          </span>
          <span className="text-[#c9d6cd]">
            {phaseLabel}
            <span className="mx-1.5 text-[#5b7162]">·</span>
            <span className="text-[#96a99c]">{taskLabel}</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={state.status === "running" ? pause : resume}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#a7e8b2] transition hover:bg-[#223528]"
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
    <div className="flex min-h-screen bg-[#0b100d] text-[#f1f5f2]">
      {/* Fixed Left Sidebar */}
      <aside className="sticky top-0 flex h-screen w-[228px] shrink-0 flex-col justify-between border-r border-[#1a261e] bg-[#0e1410] px-3.5 py-5">
        <div className="space-y-8">
          <div className="px-2">
            <BrandLogo />
          </div>

          <div className="space-y-1.5">
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#5d7163]">
              Workspace
            </p>
            <nav className="space-y-1">
              {WORKSPACE_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                        isActive
                          ? "bg-[#223628] text-[#dff4e3]"
                          : "text-[#92a598] hover:bg-[#162019] hover:text-[#e4eee7]"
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
        </div>

        <div className="space-y-3 border-t border-[#19241d] pt-3">
          <nav className="space-y-1">
            {BOTTOM_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                      isActive
                        ? "bg-[#223628] text-[#dff4e3]"
                        : "text-[#92a598] hover:bg-[#162019] hover:text-[#e4eee7]"
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 px-3 pt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#667a6c]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#7fd493]" />
            <span>Personal Workspace</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col justify-between pb-4">
        <main className="mx-auto w-full max-w-[1320px] flex-1 px-8 py-7">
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
      <div className="flex min-h-screen items-center justify-center bg-[#0b100d] text-sm text-[#98aa9e]">
        Loading workspace...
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
