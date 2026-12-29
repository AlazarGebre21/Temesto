import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AccountPage } from "../features/account/AccountPage";
import { AnalyticsPage } from "../features/analytics/AnalyticsPage";
import { AuthPage } from "../features/auth/AuthPage";
import { CalendarPage } from "../features/calendar/CalendarPage";
import { PlannerPage } from "../features/planner/PlannerPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { ThoughtsPage } from "../features/thoughts/ThoughtsPage";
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

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
          <Route element={<AppShell />}>
            <Route index element={<CalendarPage />} />
            <Route path="timer" element={<TimerPage />} />
            <Route path="thoughts" element={<ThoughtsPage />} />
            <Route path="planner" element={<PlannerPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="account" element={<AccountPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
