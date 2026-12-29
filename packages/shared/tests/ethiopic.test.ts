import { describe, expect, it } from "vitest";
import {
  ethiopicToGregorianKey,
  formatEthiopicDateAm,
  formatEthiopicMonthYearAm,
  getEthiopicMonthDays,
  getEthiopicMonthGrid,
  gregorianKeyToEthiopic,
  isEthiopicLeapYear,
  shiftEthiopicMonth,
} from "../src/index.js";

describe("Ethiopian calendar utilities", () => {
  it("converts Enqutatash and Pagume accurately across normal and leap years", () => {
    // 2018 -> 2019 (normal year: Pagume has 5 days, Enqutatash = Sep 11, 2026)
    expect(isEthiopicLeapYear(2018)).toBe(false);
    expect(getEthiopicMonthDays(2018, 13)).toBe(5);
    expect(gregorianKeyToEthiopic("2026-09-10")).toEqual({ year: 2018, month: 13, day: 5 });
    expect(gregorianKeyToEthiopic("2026-09-11")).toEqual({ year: 2019, month: 1, day: 1 });

    // 2019 -> 2020 (Ethiopian leap year: Pagume has 6 days, Enqutatash = Sep 12, 2027)
    expect(isEthiopicLeapYear(2019)).toBe(true);
    expect(getEthiopicMonthDays(2019, 13)).toBe(6);
    expect(gregorianKeyToEthiopic("2027-09-11")).toEqual({ year: 2019, month: 13, day: 6 });
    expect(gregorianKeyToEthiopic("2027-09-12")).toEqual({ year: 2020, month: 1, day: 1 });

    // Today's Tahsas 19, 2019
    expect(gregorianKeyToEthiopic("2026-12-28")).toEqual({ year: 2019, month: 4, day: 19 });
    expect(formatEthiopicDateAm("2026-12-28")).toBe("ታኅሣሥ 19, 2019");
    expect(formatEthiopicMonthYearAm("2026-12-28")).toBe("ታኅሣሥ 2019");
  });

  it("round-trips Ethiopian -> Gregorian -> Ethiopian accurately", () => {
    const samples = [
      "2025-01-07",
      "2026-09-10",
      "2026-09-11",
      "2026-12-28",
      "2027-09-11",
      "2027-09-12",
      "2028-02-29",
    ];
    for (const key of samples) {
      const eth = gregorianKeyToEthiopic(key);
      expect(ethiopicToGregorianKey(eth)).toBe(key);
    }
  });

  it("wraps month navigation across Pagume and Meskerem boundaries", () => {
    // From Pagume 2018 -> Meskerem 2019
    const nextFromPagume = shiftEthiopicMonth("2026-09-10", 1);
    expect(nextFromPagume).toBe("2026-09-11");

    // From Meskerem 2019 -> Pagume 1, 2018
    const prevFromMeskerem = shiftEthiopicMonth("2026-09-11", -1);
    expect(gregorianKeyToEthiopic(prevFromMeskerem)).toEqual({ year: 2018, month: 13, day: 1 });
  });

  it("builds a Monday-aligned Ethiopian month grid for Pagume", () => {
    const grid = getEthiopicMonthGrid("2027-09-08"); // Pagume 2019 (6 days)
    expect(grid.ethYear).toBe(2019);
    expect(grid.ethMonth).toBe(13);
    const inMonth = grid.gridDays.filter((d) => d.inCurrentMonth);
    expect(inMonth).toHaveLength(6);
    expect(grid.gridDays.length % 7).toBe(0);
    expect(inMonth[0]?.dayNum).toBe(1);
    expect(inMonth[5]?.dayNum).toBe(6);
  });

  it("throws a clear error on empty or malformed ISO date keys", () => {
    expect(() => gregorianKeyToEthiopic("")).toThrow(/Invalid ISO date key/);
    expect(() => gregorianKeyToEthiopic("not-a-date")).toThrow(/Invalid ISO date key/);
  });
});
