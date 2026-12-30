import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import type { CalendarSystem } from "@temesto/shared";
import { apiFetch } from "../../lib/api";
import {
  loadLocalPreferences,
  saveLocalPreferences,
  type ColorPalette,
  type FontChoice,
  type LocalPreferences,
  type ThemeMode,
} from "../../lib/preferences";
import { AUTH_QUERY_KEY, useCurrentUser } from "../auth/useAuth";
import { CategoriesManager } from "../calendar/ManageCategoriesModal";
import { useCategories } from "../calendar/useCalendar";

function ToggleSwitch({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition ${
        checked
          ? "border-[#5ca970] bg-[#a7e8b2]"
          : "border-[#2a3b2f] bg-[#162019]"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full transition ${
          checked ? "translate-x-5.5 bg-[#0a170d]" : "translate-x-1 bg-[#7e9184]"
        }`}
      />
    </button>
  );
}

export function SettingsPage() {
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const { data: categories = [] } = useCategories();
  const [localPrefs, setLocalPrefs] = useState<LocalPreferences>(loadLocalPreferences);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const flashSaved = (msg = "Preferences saved") => {
    setSavedToast(msg);
    window.setTimeout(() => setSavedToast(null), 1600);
  };

  const updateServerSettings = useMutation({
    mutationFn: (payload: {
      pomoFocusMin?: number;
      pomoShortBreakMin?: number;
      pomoLongBreakMin?: number;
      dailyFocusGoalMin?: number;
      timezone?: string;
    }) =>
      apiFetch("/api/settings", {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
      flashSaved();
    },
  });

  const patchLocal = (patch: Partial<LocalPreferences>) => {
    const next = saveLocalPreferences(patch);
    setLocalPrefs(next);
    flashSaved();
  };

  const handleDesktopAlertsToggle = async (next: boolean) => {
    if (next && typeof Notification !== "undefined" && Notification.permission === "default") {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          patchLocal({ desktopAlerts: false });
          return;
        }
      } catch {
        patchLocal({ desktopAlerts: false });
        return;
      }
    }
    patchLocal({ desktopAlerts: next });
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[34px] font-bold tracking-tight text-[#f1f5f2]">Settings</h1>
          <p className="mt-1 text-sm text-[#8fa396]">
            Make your workspace work the way you do.
          </p>
        </div>
        {savedToast && (
          <span className="rounded-lg border border-[#2a4531] bg-[#16231a] px-3 py-1.5 text-xs font-medium text-[#a7e8b2]">
            {savedToast}
          </span>
        )}
      </header>

      <div className="max-w-[960px] space-y-8">
        {/* Appearance Section: Light/Dark, Color Combination, Fonts */}
        <section className="grid gap-4 md:grid-cols-[240px_minmax(0,1fr)]">
          <div>
            <h2 className="text-base font-semibold text-[#f1f5f2]">Appearance</h2>
            <p className="mt-1 text-xs text-[#7e9184]">Theme mode, colors, and typography.</p>
          </div>
          <div className="divide-y divide-[#1e2b22] rounded-2xl border border-[#1f2d23] bg-[#121a14]">
            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium text-[#edf4ef]">Theme mode</p>
                <p className="text-xs text-[#7e9184]">Switch between dark and white mode.</p>
              </div>
              <div className="inline-flex rounded-xl border border-[var(--t-border)] bg-[var(--t-input)] p-1">
                {(
                  [
                    { value: "dark", label: "Dark" },
                    { value: "light", label: "White" },
                  ] as Array<{ value: ThemeMode; label: string }>
                ).map((mode) => (
                  <button
                    key={mode.value}
                    type="button"
                    onClick={() => patchLocal({ themeMode: mode.value })}
                    className={`rounded-lg px-3.5 py-1 text-xs font-semibold transition ${
                      localPrefs.themeMode === mode.value
                        ? "bg-[var(--t-accent-soft)] text-[var(--t-accent-muted)]"
                        : "text-[var(--t-fg-secondary)] hover:text-[var(--t-fg)]"
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium text-[#edf4ef]">Color combination</p>
                <p className="text-xs text-[#7e9184]">Pick the accent mood you focus best in.</p>
              </div>
              <div className="flex items-center gap-2">
                {(
                  [
                    { id: "forest", label: "Forest", swatch: "#a7e8b2" },
                    { id: "ocean", label: "Ocean", swatch: "#8ad3f5" },
                    { id: "amber", label: "Amber", swatch: "#f3c87b" },
                    { id: "violet", label: "Violet", swatch: "#c7a6f7" },
                  ] as Array<{ id: ColorPalette; label: string; swatch: string }>
                ).map((pal) => {
                  const active = localPrefs.colorPalette === pal.id;
                  return (
                    <button
                      key={pal.id}
                      type="button"
                      onClick={() => patchLocal({ colorPalette: pal.id })}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        active
                          ? "border-[var(--t-accent)] bg-[var(--t-accent-soft)] text-[var(--t-fg)]"
                          : "border-[var(--t-border)] bg-[var(--t-elevated)] text-[var(--t-fg-secondary)] hover:text-[var(--t-fg)]"
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: pal.swatch }}
                      />
                      {pal.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium text-[#edf4ef]">Font</p>
                <p className="text-xs text-[#7e9184]">Choose the typeface across Temesጦ.</p>
              </div>
              <select
                value={localPrefs.fontChoice}
                onChange={(e) => patchLocal({ fontChoice: e.target.value as FontChoice })}
                className="rounded-lg border border-[#26352b] bg-[#162019] px-3 py-1.5 text-xs font-medium text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
              >
                <option value="pally">Pally (Default)</option>
                <option value="sans">Modern Sans</option>
                <option value="serif">Classic Serif</option>
                <option value="mono">Monospace</option>
              </select>
            </div>
          </div>
        </section>

        {/* Focus Timer Section */}
        <section className="grid gap-4 md:grid-cols-[240px_minmax(0,1fr)]">
          <div>
            <h2 className="text-base font-semibold text-[#f1f5f2]">Focus timer</h2>
            <p className="mt-1 text-xs text-[#7e9184]">Defaults for new sessions.</p>
          </div>
          <div className="divide-y divide-[#1e2b22] rounded-2xl border border-[#1f2d23] bg-[#121a14]">
            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium text-[#edf4ef]">Pomodoro focus</p>
                <p className="text-xs text-[#7e9184]">Length of a default focus block.</p>
              </div>
              <select
                value={user?.pomoFocusMin ?? 25}
                onChange={(e) =>
                  updateServerSettings.mutate({
                    pomoFocusMin: Number.parseInt(e.target.value, 10),
                  })
                }
                className="rounded-lg border border-[#26352b] bg-[#162019] px-3 py-1.5 text-xs font-medium text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
              >
                {[15, 25, 30, 45, 50, 60].map((m) => (
                  <option key={m} value={m}>
                    {m} min
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium text-[#edf4ef]">Daily focus goal</p>
                <p className="text-xs text-[#7e9184]">Used for your Analytics focus streak.</p>
              </div>
              <select
                value={user?.dailyFocusGoalMin ?? 120}
                onChange={(e) =>
                  updateServerSettings.mutate({
                    dailyFocusGoalMin: Number.parseInt(e.target.value, 10),
                  })
                }
                className="rounded-lg border border-[#26352b] bg-[#162019] px-3 py-1.5 text-xs font-medium text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
              >
                {[30, 60, 90, 120, 180, 240, 300, 360].map((m) => (
                  <option key={m} value={m}>
                    {m >= 60 ? `${m / 60}h` : `${m} min`}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium text-[#edf4ef]">Completion sound</p>
                <p className="text-xs text-[#7e9184]">Play a soft sound when a session ends.</p>
              </div>
              <ToggleSwitch
                label="Completion sound"
                checked={localPrefs.completionSound}
                onChange={(v) => patchLocal({ completionSound: v })}
              />
            </div>

            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium text-[#edf4ef]">Desktop alerts</p>
                <p className="text-xs text-[#7e9184]">Show a completion alert outside the app.</p>
              </div>
              <ToggleSwitch
                label="Desktop alerts"
                checked={localPrefs.desktopAlerts}
                onChange={(v) => void handleDesktopAlertsToggle(v)}
              />
            </div>
          </div>
        </section>

        {/* Calendar Section */}
        <section className="grid gap-4 md:grid-cols-[240px_minmax(0,1fr)]">
          <div>
            <h2 className="text-base font-semibold text-[#f1f5f2]">Calendar</h2>
            <p className="mt-1 text-xs text-[#7e9184]">Set how your schedule is shown.</p>
          </div>
          <div className="divide-y divide-[#1e2b22] rounded-2xl border border-[#1f2d23] bg-[#121a14]">
            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium text-[#edf4ef]">Default view</p>
                <p className="text-xs text-[#7e9184]">Open the calendar to this view.</p>
              </div>
              <select
                value={localPrefs.defaultCalendarView}
                onChange={(e) =>
                  patchLocal({
                    defaultCalendarView: e.target.value as "day" | "week" | "month",
                  })
                }
                className="rounded-lg border border-[#26352b] bg-[#162019] px-3 py-1.5 text-xs font-medium text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
              >
                <option value="day">Day</option>
                <option value="week">Week</option>
                <option value="month">Month</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium text-[#edf4ef]">Calendar system</p>
                <p className="text-xs text-[#7e9184]">Choose Gregorian or Ethiopian (Amharic).</p>
              </div>
              <select
                value={localPrefs.defaultCalendarSystem}
                onChange={(e) =>
                  patchLocal({ defaultCalendarSystem: e.target.value as CalendarSystem })
                }
                className="rounded-lg border border-[#26352b] bg-[#162019] px-3 py-1.5 text-xs font-medium text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
              >
                <option value="gregorian">Gregorian (GC)</option>
                <option value="ethiopic">Ethiopian (EC · አማርኛ)</option>
              </select>
            </div>
          </div>
        </section>

        {/* Categories Section */}
        <section className="grid gap-4 md:grid-cols-[240px_minmax(0,1fr)]">
          <div>
            <h2 className="text-base font-semibold text-[#f1f5f2]">Categories</h2>
            <p className="mt-1 text-xs text-[#7e9184]">Add or delete your task categories.</p>
          </div>
          <div className="rounded-2xl border border-[#1f2d23] bg-[#121a14] p-5">
            <CategoriesManager categories={categories} />
          </div>
        </section>

        {/* Audio Section */}
        <section className="grid gap-4 md:grid-cols-[240px_minmax(0,1fr)]">
          <div>
            <h2 className="text-base font-semibold text-[#f1f5f2]">Audio</h2>
            <p className="mt-1 text-xs text-[#7e9184]">Defaults for focus music.</p>
          </div>
          <div className="divide-y divide-[#1e2b22] rounded-2xl border border-[#1f2d23] bg-[#121a14]">
            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium text-[#edf4ef]">Default volume</p>
                <p className="text-xs text-[#7e9184]">Starting volume when a track is played.</p>
              </div>
              <select
                value={Math.round(localPrefs.defaultVolume * 100)}
                onChange={(e) =>
                  patchLocal({ defaultVolume: Number.parseInt(e.target.value, 10) / 100 })
                }
                className="rounded-lg border border-[#26352b] bg-[#162019] px-3 py-1.5 text-xs font-medium text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
              >
                {[25, 50, 65, 80, 100].map((v) => (
                  <option key={v} value={v}>
                    {v}%
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium text-[#edf4ef]">Loop ambient track</p>
                <p className="text-xs text-[#7e9184]">Keep the built-in track playing.</p>
              </div>
              <ToggleSwitch
                label="Loop ambient track"
                checked={localPrefs.loopAmbient}
                onChange={(v) => patchLocal({ loopAmbient: v })}
              />
            </div>
          </div>
        </section>

        {/* Export Backup */}
        <section className="grid gap-4 md:grid-cols-[240px_minmax(0,1fr)]">
          <div>
            <h2 className="text-base font-semibold text-[#f1f5f2]">Data export</h2>
            <p className="mt-1 text-xs text-[#7e9184]">Download a copy of your data anytime.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#1f2d23] bg-[#121a14] px-5 py-4">
            <a
              href="/api/settings/export?format=json"
              className="inline-flex items-center gap-2 rounded-lg border border-[#26362b] bg-[#162019] px-4 py-2 text-xs font-semibold text-[#dce7df] transition hover:border-[#395040]"
            >
              <Download className="h-3.5 w-3.5 text-[#a7e8b2]" />
              Export JSON backup
            </a>
            <a
              href="/api/settings/export?format=csv"
              className="inline-flex items-center gap-2 rounded-lg border border-[#26362b] bg-[#162019] px-4 py-2 text-xs font-semibold text-[#dce7df] transition hover:border-[#395040]"
            >
              <Download className="h-3.5 w-3.5 text-[#a7e8b2]" />
              Export focus CSV
            </a>
          </div>
        </section>

        <p className="text-xs text-[#6d8274]">Preferences save automatically.</p>
      </div>
    </div>
  );
}
