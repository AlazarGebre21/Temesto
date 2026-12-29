export type CalendarSystem = "gregorian" | "ethiopic";

export interface EthiopicDate {
  year: number;
  month: number; // 1..13 (13 = ጳጉሜን)
  day: number; // 1..30 (1..5 or 1..6 for ጳጉሜን)
}

export const ETHIOPIC_MONTHS_AM = [
  "መስከረም",
  "ጥቅምት",
  "ኅዳር",
  "ታኅሣሥ",
  "ጥር",
  "የካቲት",
  "መጋቢት",
  "ሚያዝያ",
  "ግንቦት",
  "ሰኔ",
  "ሐምሌ",
  "ነሐሴ",
  "ጳጉሜን",
] as const;

export const ETHIOPIC_WEEKDAYS_SHORT_AM = [
  "ሰኞ",
  "ማክሰ",
  "ረቡዕ",
  "ሐሙስ",
  "ዓርብ",
  "ቅዳሜ",
  "እሑድ",
] as const;

export const ETHIOPIC_WEEKDAYS_LONG_AM = [
  "እሑድ", // JS getDay() === 0
  "ሰኞ", // 1
  "ማክሰኞ", // 2
  "ረቡዕ", // 3
  "ሐሙስ", // 4
  "ዓርብ", // 5
  "ቅዳሜ", // 6
] as const;

const ethiopicPartsFormatter = new Intl.DateTimeFormat("en-US-u-ca-ethiopic", {
  timeZone: "UTC",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

function parseIsoDateUtc(dateKey: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) {
    throw new Error(`Invalid ISO date key: "${dateKey}" (expected YYYY-MM-DD)`);
  }
  const year = Number.parseInt(match[1]!, 10);
  const month = Number.parseInt(match[2]!, 10);
  const day = Number.parseInt(match[3]!, 10);
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
}

function toIsoDateKeyUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysUtc(dateKey: string, delta: number): string {
  const d = parseIsoDateUtc(dateKey);
  d.setUTCDate(d.getUTCDate() + delta);
  return toIsoDateKeyUtc(d);
}

/**
 * Ethiopian leap years occur every 4 years when year % 4 === 3 (Pagume has 6 days).
 */
export function isEthiopicLeapYear(ethYear: number): boolean {
  return ((ethYear % 4) + 4) % 4 === 3;
}

export function getEthiopicMonthDays(ethYear: number, ethMonth: number): number {
  if (ethMonth === 13) {
    return isEthiopicLeapYear(ethYear) ? 6 : 5;
  }
  return 30;
}

export function getEthiopicMonthNameAm(ethMonth: number): string {
  return ETHIOPIC_MONTHS_AM[ethMonth - 1] ?? ETHIOPIC_MONTHS_AM[0];
}

export function gregorianKeyToEthiopic(dateKey: string): EthiopicDate {
  const parts = ethiopicPartsFormatter.formatToParts(parseIsoDateUtc(dateKey));
  let year = 0;
  let month = 1;
  let day = 1;
  for (const part of parts) {
    if (part.type === "year") year = Number.parseInt(part.value, 10);
    else if (part.type === "month") month = Number.parseInt(part.value, 10);
    else if (part.type === "day") day = Number.parseInt(part.value, 10);
  }
  return { year, month, day };
}

/**
 * Converts an Ethiopian date back to its exact Gregorian YYYY-MM-DD key.
 * Uses the exact offset (year + 7/8) as an anchor and adjusts via Intl to stay immune to edge cases.
 */
export function ethiopicToGregorianKey(eth: EthiopicDate): string {
  // Meskerem 1 is always Sep 11 or Sep 12 of (eth.year + 7)
  const sepYear = eth.year + 7;
  let candidate = `${sepYear}-09-11`;
  const checkMeskerem = gregorianKeyToEthiopic(candidate);
  const enqutatashKey =
    checkMeskerem.year === eth.year && checkMeskerem.month === 1 && checkMeskerem.day === 1
      ? candidate
      : `${sepYear}-09-12`;

  const dayOffset = (eth.month - 1) * 30 + (eth.day - 1);
  return addDaysUtc(enqutatashKey, dayOffset);
}

/**
 * Shifts the given Gregorian dateKey to the 1st day of the previous/next Ethiopian month.
 */
export function shiftEthiopicMonth(anchorDateKey: string, deltaMonths: -1 | 1): string {
  const eth = gregorianKeyToEthiopic(anchorDateKey);
  let nextMonth = eth.month + deltaMonths;
  let nextYear = eth.year;

  if (nextMonth > 13) {
    nextMonth = 1;
    nextYear += 1;
  } else if (nextMonth < 1) {
    nextMonth = 13;
    nextYear -= 1;
  }

  return ethiopicToGregorianKey({ year: nextYear, month: nextMonth, day: 1 });
}

/**
 * Builds a Monday-aligned calendar grid covering an entire Ethiopian month.
 * Every cell retains its canonical Gregorian dateKey for DB/API persistence.
 */
export function getEthiopicMonthGrid(anchorDateKey: string): {
  ethYear: number;
  ethMonth: number;
  monthStartKey: string;
  monthEndKey: string;
  gridDays: Array<{
    dateKey: string;
    dayNum: number;
    inCurrentMonth: boolean;
    eth: EthiopicDate;
  }>;
} {
  const anchorEth = gregorianKeyToEthiopic(anchorDateKey);
  const daysInMonth = getEthiopicMonthDays(anchorEth.year, anchorEth.month);
  const monthStartKey = ethiopicToGregorianKey({
    year: anchorEth.year,
    month: anchorEth.month,
    day: 1,
  });
  const monthEndKey = addDaysUtc(monthStartKey, daysInMonth - 1);

  const startDate = parseIsoDateUtc(monthStartKey);
  const jsDay = startDate.getUTCDay(); // 0=Sun..6=Sat
  const offsetFromMonday = jsDay === 0 ? 6 : jsDay - 1;
  const totalSlots = Math.ceil((offsetFromMonday + daysInMonth) / 7) * 7;

  const gridStartKey = addDaysUtc(monthStartKey, -offsetFromMonday);
  const gridDays: Array<{
    dateKey: string;
    dayNum: number;
    inCurrentMonth: boolean;
    eth: EthiopicDate;
  }> = [];

  for (let i = 0; i < totalSlots; i++) {
    const key = addDaysUtc(gridStartKey, i);
    const eth = gregorianKeyToEthiopic(key);
    gridDays.push({
      dateKey: key,
      dayNum: eth.day,
      inCurrentMonth: eth.year === anchorEth.year && eth.month === anchorEth.month,
      eth,
    });
  }

  return {
    ethYear: anchorEth.year,
    ethMonth: anchorEth.month,
    monthStartKey,
    monthEndKey,
    gridDays,
  };
}

export function formatEthiopicMonthYearAm(dateKey: string): string {
  const eth = gregorianKeyToEthiopic(dateKey);
  return `${getEthiopicMonthNameAm(eth.month)} ${eth.year}`;
}

export function formatEthiopicDateAm(dateKey: string): string {
  const eth = gregorianKeyToEthiopic(dateKey);
  return `${getEthiopicMonthNameAm(eth.month)} ${eth.day}, ${eth.year}`;
}

export function formatEthiopicMonthDayAm(dateKey: string): string {
  const eth = gregorianKeyToEthiopic(dateKey);
  return `${getEthiopicMonthNameAm(eth.month)} ${eth.day}`;
}

export function formatEthiopicWeekdayLongAm(dateKey: string): string {
  const jsDay = parseIsoDateUtc(dateKey).getUTCDay();
  return ETHIOPIC_WEEKDAYS_LONG_AM[jsDay] ?? "";
}

export function formatEthiopicScheduleEyebrowAm(dateKey: string): string {
  return `${formatEthiopicWeekdayLongAm(dateKey)}፣ ${formatEthiopicMonthDayAm(dateKey)}`;
}

export function formatEthiopicWeekRangeAm(weekStartKey: string): string {
  const start = gregorianKeyToEthiopic(weekStartKey);
  const end = gregorianKeyToEthiopic(addDaysUtc(weekStartKey, 6));

  if (start.year === end.year && start.month === end.month) {
    return `${getEthiopicMonthNameAm(start.month)} ${start.day}–${end.day}, ${start.year}`;
  }
  if (start.year === end.year) {
    return `${getEthiopicMonthNameAm(start.month)} ${start.day} – ${getEthiopicMonthNameAm(end.month)} ${end.day}, ${end.year}`;
  }
  return `${getEthiopicMonthNameAm(start.month)} ${start.day}, ${start.year} – ${getEthiopicMonthNameAm(end.month)} ${end.day}, ${end.year}`;
}
