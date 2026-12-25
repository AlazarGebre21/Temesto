export interface DailyDurationSlice {
  localDate: string; // YYYY-MM-DD in target IANA timezone
  seconds: number;
}

const dateFormatterCache = new Map<string, Intl.DateTimeFormat>();

function getDateFormatter(timezone: string): Intl.DateTimeFormat {
  let formatter = dateFormatterCache.get(timezone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    dateFormatterCache.set(timezone, formatter);
  }
  return formatter;
}

export function isValidTimezone(timezone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function toLocalDateKey(date: Date, timezone: string): string {
  const safeTz = isValidTimezone(timezone) ? timezone : "UTC";
  const parts = getDateFormatter(safeTz).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Splits a focus session interval [startedAt, endedAt] across local calendar dates
 * in the user's IANA timezone, scaling cleanly to match totalSeconds (excluding pauses).
 */
export function splitSessionByLocalDate(
  startedAt: Date,
  endedAt: Date,
  totalSeconds: number,
  timezone: string,
): DailyDurationSlice[] {
  if (totalSeconds <= 0) return [];
  const startMs = startedAt.getTime();
  const endMs = endedAt.getTime();
  if (endMs <= startMs) {
    return [{ localDate: toLocalDateKey(startedAt, timezone), seconds: totalSeconds }];
  }

  const startDate = toLocalDateKey(startedAt, timezone);
  const endDate = toLocalDateKey(endedAt, timezone);
  if (startDate === endDate) {
    return [{ localDate: startDate, seconds: totalSeconds }];
  }

  // Walk in 1-minute steps (binary search for exact boundary per day transition)
  const rawBuckets = new Map<string, number>();
  let cursorMs = startMs;

  while (cursorMs < endMs) {
    const currentDay = toLocalDateKey(new Date(cursorMs), timezone);
    // Find the first millisecond after cursorMs that falls on a different local date (max 26h ahead)
    let lo = cursorMs;
    let hi = Math.min(endMs, cursorMs + 26 * 60 * 60 * 1000);

    if (toLocalDateKey(new Date(hi), timezone) === currentDay) {
      rawBuckets.set(currentDay, (rawBuckets.get(currentDay) ?? 0) + (hi - cursorMs));
      cursorMs = hi;
      continue;
    }

    while (hi - lo > 1000) {
      const mid = Math.floor((lo + hi) / 2);
      if (toLocalDateKey(new Date(mid), timezone) === currentDay) {
        lo = mid;
      } else {
        hi = mid;
      }
    }

    const segmentMs = Math.max(0, hi - cursorMs);
    rawBuckets.set(currentDay, (rawBuckets.get(currentDay) ?? 0) + segmentMs);
    cursorMs = hi;
  }

  const totalRawMs = Array.from(rawBuckets.values()).reduce((sum, v) => sum + v, 0);
  if (totalRawMs <= 0) {
    return [{ localDate: startDate, seconds: totalSeconds }];
  }

  const entries = Array.from(rawBuckets.entries());
  let allocated = 0;
  const result: DailyDurationSlice[] = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;
    const [localDate, ms] = entry;
    if (i === entries.length - 1) {
      const remainder = totalSeconds - allocated;
      if (remainder > 0) result.push({ localDate, seconds: remainder });
    } else {
      const sec = Math.round((ms / totalRawMs) * totalSeconds);
      if (sec > 0) {
        result.push({ localDate, seconds: sec });
        allocated += sec;
      }
    }
  }

  return result;
}
