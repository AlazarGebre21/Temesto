import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthPage } from "../features/auth/AuthPage";
import { CalendarPage } from "../features/calendar/CalendarPage";
import { TimerPage } from "../features/timer/TimerPage";
import { AppShell } from "./AppShell";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

function PlaceholderPage({
  eyebrow,
  title,
  subtitle,
  phase,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  phase: string;
}) {
  return (
    <div className="space-y-6">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7fc78c]">
          {eyebrow}
        </p>
        <h1 className="mt-1 text-[34px] font-bold tracking-tight text-[#f1f5f2]">{title}</h1>
        <p className="mt-1 text-sm text-[#8fa396]">{subtitle}</p>
      </header>
      <section className="rounded-2xl border border-[#1f2d23] bg-[#121a14] p-8 text-sm text-[#8fa396]">
        Ready to implement in <span className="font-medium text-[#a7e8b2]">{phase}</span> matching
        your mockup in <code className="text-[#c9d6cd]">temesto_ui_inspirations/</code>.
      </section>
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
          <Route element={<AppShell />}>
            <Route index element={<CalendarPage />} />
            <Route path="timer" element={<TimerPage />} />
            <Route
              path="thoughts"
              element={
                <PlaceholderPage
                  eyebrow="03 / Focus Workspace"
                  title="Thoughts"
                  subtitle="Get it out of your head and come back to it later."
                  phase="Phase 3"
                />
              }
            />
            <Route
              path="planner"
              element={
                <PlaceholderPage
                  eyebrow="04 / Focus Workspace"
                  title="Planner"
                  subtitle="Sketch how things fit together."
                  phase="Phase 3"
                />
              }
            />
            <Route
              path="analytics"
              element={
                <PlaceholderPage
                  eyebrow="05 / Focus Workspace"
                  title="Analytics"
                  subtitle="Deep work trends and consistency."
                  phase="Phase 4"
                />
              }
            />
            <Route
              path="settings"
              element={
                <PlaceholderPage
                  eyebrow="06 / Workspace Preferences"
                  title="Settings"
                  subtitle="Make your workspace work the way you do."
                  phase="Phase 5"
                />
              }
            />
            <Route
              path="account"
              element={
                <PlaceholderPage
                  eyebrow="07 / Workspace Preferences"
                  title="Account"
                  subtitle="Manage your profile and sign-in details."
                  phase="Phase 5"
                />
              }
            />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
