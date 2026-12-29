import type { CalendarSystem } from "@temesto/shared";

export type ThemeMode = "dark" | "light";
export type ColorPalette = "forest" | "ocean" | "amber" | "violet";
export type FontChoice = "pally" | "sans" | "serif" | "mono";

export interface LocalPreferences {
  completionSound: boolean;
  desktopAlerts: boolean;
  defaultCalendarView: "day" | "week" | "month";
  defaultCalendarSystem: CalendarSystem;
  defaultVolume: number; // 0..1
  loopAmbient: boolean;
  themeMode: ThemeMode;
  colorPalette: ColorPalette;
  fontChoice: FontChoice;
}

const PREFS_KEY = "temesto_local_prefs_v1";
const CALENDAR_SYSTEM_KEY = "temesto_calendar_system_v1";

export const DEFAULT_LOCAL_PREFERENCES: LocalPreferences = {
  completionSound: true,
  desktopAlerts: false,
  defaultCalendarView: "month",
  defaultCalendarSystem: "gregorian",
  defaultVolume: 0.65,
  loopAmbient: true,
  themeMode: "dark",
  colorPalette: "forest",
  fontChoice: "pally",
};

export function loadLocalPreferences(): LocalPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<LocalPreferences>) : {};
    const calSys = localStorage.getItem(CALENDAR_SYSTEM_KEY);
    return {
      ...DEFAULT_LOCAL_PREFERENCES,
      ...parsed,
      ...(calSys === "ethiopic" || calSys === "gregorian" ? { defaultCalendarSystem: calSys } : {}),
    };
  } catch {
    return DEFAULT_LOCAL_PREFERENCES;
  }
}

export function applyAppearancePreferences(prefs: Pick<LocalPreferences, "themeMode" | "colorPalette" | "fontChoice">): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = prefs.themeMode;
  root.dataset.palette = prefs.colorPalette;
  root.dataset.font = prefs.fontChoice;
  root.classList.toggle("dark", prefs.themeMode === "dark");

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute("content", prefs.themeMode === "light" ? "#f4f6f4" : "#0b100d");
  }
}

export function saveLocalPreferences(patch: Partial<LocalPreferences>): LocalPreferences {
  const next = { ...loadLocalPreferences(), ...patch };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    if (patch.defaultCalendarSystem) {
      localStorage.setItem(CALENDAR_SYSTEM_KEY, patch.defaultCalendarSystem);
    }
  } catch {
    // ignore storage quota errors
  }
  applyAppearancePreferences(next);
  return next;
}
