import { describe, expect, it } from "vitest";
import {
  CalendarError,
  civilFromDays,
  daysFromCivil,
  findWeekday,
  formatMonthCalendarText,
  getDateRange,
  getDayInfo,
  getJapaneseEra,
  getMonthCalendar,
  getNowJst,
  isLeapYear,
  parseWeekday,
  verifyText,
  verifyWeekdays,
  weekdayFromDays,
} from "../src/calendar.js";

describe("Gregorian calendar & leap years", () => {
  it("evaluates leap years accurately including century rules", () => {
    expect(isLeapYear(1900)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
    expect(isLeapYear(2028)).toBe(true);
    expect(isLeapYear(2100)).toBe(false);
  });

  it("rejects invalid Gregorian dates strictly", () => {
    expect(() => getDayInfo("2026-02-29")).toThrow(CalendarError);
    expect(() => getDayInfo("2026-02-30")).toThrow(CalendarError);
    expect(() => getDayInfo("2026-04-31")).toThrow(CalendarError);
    expect(() => getDayInfo("1900-02-29")).toThrow(CalendarError);
    expect(() => getDayInfo("2026-13-01")).toThrow(CalendarError);
    expect(() => getDayInfo("2026-00-10")).toThrow(CalendarError);
    expect(() => getDayInfo("2026-1-1")).toThrow(CalendarError);
    expect(() => getDayInfo("not-a-date")).toThrow(CalendarError);
  });

  it("accepts valid leap day dates", () => {
    expect(getDayInfo("2000-02-29").weekdayJa).toBe("火");
    expect(getDayInfo("2024-02-29").weekdayJa).toBe("木");
    expect(getDayInfo("2028-02-29").weekdayJa).toBe("火");
  });

  it("matches Date.UTC across daysFromCivil / civilFromDays roundtrip", () => {
    const samples: Array<[number, number, number]> = [
      [1868, 10, 23],
      [1970, 1, 1],
      [1999, 12, 31],
      [2000, 2, 29],
      [2019, 5, 1],
      [2026, 12, 11],
      [2026, 12, 14],
      [2099, 12, 31],
    ];
    for (const [y, m, d] of samples) {
      const z = daysFromCivil(y, m, d);
      expect(civilFromDays(z)).toEqual({ year: y, month: m, day: d });
      const jsDate = new Date(Date.UTC(y, m - 1, d));
      expect(weekdayFromDays(z)).toBe(jsDate.getUTCDay());
    }
  });
});

describe("Japanese Era (和暦) conversion", () => {
  it("handles all era boundaries accurately", () => {
    expect(getJapaneseEra(1868, 10, 22)).toBeNull();
    expect(getJapaneseEra(1868, 10, 23)).toEqual({
      name: "Meiji",
      kanji: "明治",
      year: 1,
      label: "明治元年",
      short: "M1",
    });
    expect(getJapaneseEra(1912, 7, 29)).toEqual({
      name: "Meiji",
      kanji: "明治",
      year: 45,
      label: "明治45年",
      short: "M45",
    });
    expect(getJapaneseEra(1912, 7, 30)).toEqual({
      name: "Taisho",
      kanji: "大正",
      year: 1,
      label: "大正元年",
      short: "T1",
    });
    expect(getJapaneseEra(1926, 12, 24)).toEqual({
      name: "Taisho",
      kanji: "大正",
      year: 15,
      label: "大正15年",
      short: "T15",
    });
    expect(getJapaneseEra(1926, 12, 25)).toEqual({
      name: "Showa",
      kanji: "昭和",
      year: 1,
      label: "昭和元年",
      short: "S1",
    });
    expect(getJapaneseEra(1989, 1, 7)).toEqual({
      name: "Showa",
      kanji: "昭和",
      year: 64,
      label: "昭和64年",
      short: "S64",
    });
    expect(getJapaneseEra(1989, 1, 8)).toEqual({
      name: "Heisei",
      kanji: "平成",
      year: 1,
      label: "平成元年",
      short: "H1",
    });
    expect(getJapaneseEra(2019, 4, 30)).toEqual({
      name: "Heisei",
      kanji: "平成",
      year: 31,
      label: "平成31年",
      short: "H31",
    });
    expect(getJapaneseEra(2019, 5, 1)).toEqual({
      name: "Reiwa",
      kanji: "令和",
      year: 1,
      label: "令和元年",
      short: "R1",
    });
    expect(getJapaneseEra(2026, 12, 11)).toEqual({
      name: "Reiwa",
      kanji: "令和",
      year: 8,
      label: "令和8年",
      short: "R8",
    });
  });
});

describe("getDayInfo & getNowJst", () => {
  it("returns complete DayInfo fields", () => {
    const info = getDayInfo("2026-12-14");
    expect(info).toEqual({
      date: "2026-12-14",
      year: 2026,
      month: 12,
      day: 14,
      weekday: "Monday",
      weekdayShort: "Mon",
      weekdayJa: "月",
      weekdayJaFull: "月曜日",
      weekdayIndex: 1,
      isWeekend: false,
      isLeapYear: false,
      isoWeek: 51,
      dayOfYear: 348,
      era: {
        name: "Reiwa",
        kanji: "令和",
        year: 8,
        label: "令和8年",
        short: "R8",
      },
    });
  });

  it("calculates ISO weeks accurately across year boundaries", () => {
    expect(getDayInfo("2021-01-01").isoWeek).toBe(53);
    expect(getDayInfo("2025-12-29").isoWeek).toBe(1);
    expect(getDayInfo("2026-01-01").isoWeek).toBe(1);
    expect(getDayInfo("2026-12-31").isoWeek).toBe(53);
  });

  it("converts UTC instant to JST across date rollover", () => {
    const now = getNowJst(new Date("2026-12-11T16:30:45Z"));
    expect(now.utc).toBe("2026-12-11T16:30:45Z");
    expect(now.jst).toBe("2026-12-12T01:30:45+09:00");
    expect(now.date).toBe("2026-12-12");
    expect(now.time).toBe("01:30:45");
    expect(now.weekdayJa).toBe("土");
    expect(now.isWeekend).toBe(true);
    expect(now.timezone).toBe("Asia/Tokyo");
    expect(now.utcOffset).toBe("+09:00");
  });
});

describe("parseWeekday", () => {
  it("parses Japanese, English, numeric, and full-width variants", () => {
    expect(parseWeekday("日")).toBe(0);
    expect(parseWeekday("日曜")).toBe(0);
    expect(parseWeekday("日曜日")).toBe(0);
    expect(parseWeekday("Sun")).toBe(0);
    expect(parseWeekday("SUNDAY")).toBe(0);
    expect(parseWeekday("　火曜　")).toBe(2);
    expect(parseWeekday("tues")).toBe(2);
    expect(parseWeekday("Ｓａｔ")).toBe(6);
    expect(parseWeekday("０")).toBe(0);
    expect(parseWeekday("6")).toBe(6);
    expect(parseWeekday(5)).toBe(5);
    expect(parseWeekday("7")).toBeNull();
    expect(parseWeekday("invalid")).toBeNull();
  });
});

describe("findWeekday", () => {
  it("finds next and prev weekday relative to anchor date", () => {
    // 2026-12-11 is Friday
    const nextTue = findWeekday({ weekday: "火", from: "2026-12-11", direction: "next" });
    expect(nextTue.mode).toBe("relative");
    if (nextTue.mode === "relative") {
      expect(nextTue.result.date).toBe("2026-12-15");
      expect(nextTue.offsetDays).toBe(4);
    }

    const nextFriExcluded = findWeekday({
      weekday: "Fri",
      from: "2026-12-11",
      direction: "next",
      includeFrom: false,
    });
    if (nextFriExcluded.mode === "relative") {
      expect(nextFriExcluded.result.date).toBe("2026-12-18");
      expect(nextFriExcluded.offsetDays).toBe(7);
    }

    const nextFriIncluded = findWeekday({
      weekday: "金曜日",
      from: "2026-12-11",
      direction: "next",
      includeFrom: true,
    });
    if (nextFriIncluded.mode === "relative") {
      expect(nextFriIncluded.result.date).toBe("2026-12-11");
      expect(nextFriIncluded.offsetDays).toBe(0);
    }

    const prevFriExcluded = findWeekday({
      weekday: "金",
      from: "2026-12-11",
      direction: "prev",
      includeFrom: false,
    });
    if (prevFriExcluded.mode === "relative") {
      expect(prevFriExcluded.result.date).toBe("2026-12-04");
      expect(prevFriExcluded.offsetDays).toBe(-7);
    }

    const prevMon = findWeekday({
      weekday: "Mon",
      from: "2026-12-11",
      direction: "prev",
    });
    if (prevMon.mode === "relative") {
      expect(prevMon.result.date).toBe("2026-12-07");
      expect(prevMon.offsetDays).toBe(-4);
    }
  });

  it("finds nth, last (-1 / 'last'), and missing 5th weekday of month", () => {
    const thirdFri = findWeekday({ year: 2026, month: 12, weekday: "金", nth: 3 });
    expect(thirdFri.mode).toBe("nth");
    if (thirdFri.mode === "nth") {
      expect(thirdFri.found).toBe(true);
      expect(thirdFri.result?.date).toBe("2026-12-18");
    }

    const lastFri = findWeekday({ year: 2026, month: 12, weekday: "金", nth: "last" });
    if (lastFri.mode === "nth") {
      expect(lastFri.found).toBe(true);
      expect(lastFri.result?.date).toBe("2026-12-25");
    }

    const lastFriNeg = findWeekday({ year: 2026, month: 12, weekday: "金", nth: -1 });
    if (lastFriNeg.mode === "nth") {
      expect(lastFriNeg.found).toBe(true);
      expect(lastFriNeg.result?.date).toBe("2026-12-25");
    }

    // Dec 2026 has 4 Mondays (7, 14, 21, 28) — no 5th Monday
    const fifthMon = findWeekday({ year: 2026, month: 12, weekday: "月", nth: 5 });
    expect(fifthMon.mode).toBe("nth");
    if (fifthMon.mode === "nth") {
      expect(fifthMon.found).toBe(false);
      expect(fifthMon.result).toBeNull();
      expect(fifthMon.message).toContain("第5月曜日");
    }
  });

  it("finds all occurrences of a weekday in a month", () => {
    const allTues = findWeekday({ year: 2026, month: 12, weekday: "火" });
    expect(allTues.mode).toBe("month_all");
    if (allTues.mode === "month_all") {
      expect(allTues.count).toBe(5);
      expect(allTues.results.map((d) => d.date)).toEqual([
        "2026-12-01",
        "2026-12-08",
        "2026-12-15",
        "2026-12-22",
        "2026-12-29",
      ]);
    }
  });
});

describe("getMonthCalendar & getDateRange", () => {
  it("generates accurate month calendars and text grid", () => {
    const dec2026 = getMonthCalendar(2026, 12);
    expect(dec2026.daysInMonth).toBe(31);
    expect(dec2026.firstWeekdayJa).toBe("火");
    expect(dec2026.days[0]?.date).toBe("2026-12-01");
    expect(dec2026.days[30]?.date).toBe("2026-12-31");

    const text = formatMonthCalendarText(dec2026);
    expect(text).toContain("2026年12月 (令和8年)");
    expect(text).toContain("日 月 火 水 木 金 土");
    expect(text).toContain("       1  2  3  4  5");

    expect(getMonthCalendar(2024, 2).daysInMonth).toBe(29);
    expect(getMonthCalendar(2026, 2).daysInMonth).toBe(28);
  });

  it("validates date range limits (max 366 days)", () => {
    const week = getDateRange("2026-12-11", "2026-12-17");
    expect(week.count).toBe(7);
    expect(week.days[0]?.weekdayJa).toBe("金");
    expect(week.days[6]?.weekdayJa).toBe("木");

    // 2024 is a leap year -> 366 days inclusive
    expect(getDateRange("2024-01-01", "2024-12-31").count).toBe(366);
    expect(() => getDateRange("2024-01-01", "2025-01-01")).toThrow(CalendarError);
    expect(() => getDateRange("2026-12-15", "2026-12-14")).toThrow(CalendarError);
  });
});

describe("verifyWeekdays & verifyText", () => {
  it("catches LLM weekday hallucinations in free Japanese text", () => {
    const res = verifyText(
      "12/14(火)と12/27(日)、あと2027年3月8日（月）に予定あり",
      2026,
    );
    expect(res.allValid).toBe(false);
    expect(res.checkedCount).toBe(3);
    expect(res.invalidCount).toBe(1);
    expect(res.results[0]).toEqual({
      match: "12/14(火)",
      date: "2026-12-14",
      expectedWeekday: "火",
      actualWeekdayJa: "月",
      actualWeekdayShort: "Mon",
      valid: false,
      corrected: "12/14(月)",
    });
    expect(res.results[1]?.valid).toBe(true);
    expect(res.results[2]?.valid).toBe(true);
    expect(res.correctedText).toBe(
      "12/14(月)と12/27(日)、あと2027年3月8日（月）に予定あり",
    );
  });

  it("verifies structured items across all supported string & object formats", () => {
    const res = verifyWeekdays(
      [
        "2026-12-14(火)",
        "2026/12/14（火）",
        "2026年12月14日(火曜)",
        "12/14(火)",
        "12月14日（火）",
        "2026-12-14 (Tue)",
        { date: "2026-12-14", expectedWeekday: "火" },
        { date: "2026-12-27", expectedWeekday: "日" },
      ],
      2026,
    );

    expect(res.allValid).toBe(false);
    expect(res.checkedCount).toBe(8);
    expect(res.invalidCount).toBe(7);
    expect(res.results.map((r) => r.corrected)).toEqual([
      "2026-12-14(月)",
      "2026/12/14（月）",
      "2026年12月14日(月曜)",
      "12/14(月)",
      "12月14日（月）",
      "2026-12-14 (Mon)",
      "2026-12-14(月)",
      "2026-12-27(日)",
    ]);
  });

  it("handles Japanese era dates, full-width digits, and invalid calendar dates in text", () => {
    const res = verifyText("令和元年5月1日(木)と１２／１４（火）と2026-02-29(日)", 2026);
    expect(res.checkedCount).toBe(3);
    expect(res.invalidCount).toBe(3);
    expect(res.results[0]?.date).toBe("2019-05-01");
    expect(res.results[0]?.corrected).toBe("令和元年5月1日(水)");
    expect(res.results[1]?.date).toBe("2026-12-14");
    expect(res.results[1]?.corrected).toBe("１２／１４（月）");
    expect(res.results[2]?.valid).toBe(false);
    expect(res.results[2]?.corrected).toBeNull();
    expect(res.results[2]?.error).toContain("Invalid calendar date");
  });
});
