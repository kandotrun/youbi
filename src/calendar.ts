export interface JapaneseEra {
  name: "Meiji" | "Taisho" | "Showa" | "Heisei" | "Reiwa";
  kanji: "明治" | "大正" | "昭和" | "平成" | "令和";
  year: number;
  label: string;
  short: string;
}

export interface DayInfo {
  date: string;
  year: number;
  month: number;
  day: number;
  weekday: string;
  weekdayShort: string;
  weekdayJa: string;
  weekdayJaFull: string;
  weekdayIndex: number;
  isWeekend: boolean;
  isLeapYear: boolean;
  isoWeek: number;
  dayOfYear: number;
  era: JapaneseEra | null;
}

export interface NowJstInfo extends DayInfo {
  jst: string;
  utc: string;
  timezone: "Asia/Tokyo";
  utcOffset: "+09:00";
  time: string;
}

export interface MonthCalendar {
  year: number;
  month: number;
  daysInMonth: number;
  isLeapYear: boolean;
  firstWeekday: string;
  firstWeekdayJa: string;
  era: JapaneseEra | null;
  days: DayInfo[];
}

export interface DateRangeResult {
  from: string;
  to: string;
  count: number;
  days: DayInfo[];
}

export type FindWeekdayOptions =
  | {
      weekday: string | number;
      from: string;
      direction: "next" | "prev";
      includeFrom?: boolean;
    }
  | {
      weekday: string | number;
      year: number;
      month: number;
      nth: number | "last";
    }
  | {
      weekday: string | number;
      year: number;
      month: number;
      nth?: undefined;
    };

export interface FindWeekdayRelativeResult {
  mode: "relative";
  found: true;
  query: {
    weekday: string;
    weekdayIndex: number;
    from: string;
    direction: "next" | "prev";
    includeFrom: boolean;
  };
  offsetDays: number;
  result: DayInfo;
}

export interface FindWeekdayNthResult {
  mode: "nth";
  found: boolean;
  query: {
    year: number;
    month: number;
    weekday: string;
    weekdayIndex: number;
    nth: number | "last";
  };
  result: DayInfo | null;
  message?: string;
}

export interface FindWeekdayMonthAllResult {
  mode: "month_all";
  found: true;
  query: {
    year: number;
    month: number;
    weekday: string;
    weekdayIndex: number;
  };
  count: number;
  results: DayInfo[];
}

export type FindWeekdayResult =
  | FindWeekdayRelativeResult
  | FindWeekdayNthResult
  | FindWeekdayMonthAllResult;

export type VerifyItemInput =
  | string
  | {
      date: string;
      expectedWeekday: string;
    };

export interface VerificationEntry {
  match: string;
  date: string | null;
  expectedWeekday: string;
  actualWeekdayJa: string | null;
  actualWeekdayShort: string | null;
  valid: boolean;
  corrected: string | null;
  error?: string;
}

export interface VerificationResult {
  allValid: boolean;
  checkedCount: number;
  invalidCount: number;
  results: VerificationEntry[];
  correctedText?: string;
}

export class CalendarError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code = "INVALID_ARGUMENT", status = 400) {
    super(message);
    this.name = "CalendarError";
    this.code = code;
    this.status = status;
  }
}

export const MAX_RANGE_DAYS = 366;

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

export const WEEKDAYS_EN = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const WEEKDAYS_SHORT = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
] as const;

export const WEEKDAYS_JA = ["日", "月", "火", "水", "木", "金", "土"] as const;

export const WEEKDAYS_JA_FULL = [
  "日曜日",
  "月曜日",
  "火曜日",
  "水曜日",
  "木曜日",
  "金曜日",
  "土曜日",
] as const;

interface EraDefinition {
  name: JapaneseEra["name"];
  kanji: JapaneseEra["kanji"];
  shortPrefix: string;
  startYear: number;
  startKey: number; // YYYYMMDD
}

const ERAS: readonly EraDefinition[] = [
  { name: "Reiwa", kanji: "令和", shortPrefix: "R", startYear: 2019, startKey: 20190501 },
  { name: "Heisei", kanji: "平成", shortPrefix: "H", startYear: 1989, startKey: 19890108 },
  { name: "Showa", kanji: "昭和", shortPrefix: "S", startYear: 1926, startKey: 19261225 },
  { name: "Taisho", kanji: "大正", shortPrefix: "T", startYear: 1912, startKey: 19120730 },
  { name: "Meiji", kanji: "明治", shortPrefix: "M", startYear: 1868, startKey: 18681023 },
];

const ERA_START_YEAR_BY_KANJI: Record<string, number> = {
  明治: 1868,
  大正: 1912,
  昭和: 1926,
  平成: 1989,
  令和: 2019,
};

const WEEKDAY_LOOKUP: ReadonlyMap<string, number> = new Map<string, number>([
  ["0", 0],
  ["1", 1],
  ["2", 2],
  ["3", 3],
  ["4", 4],
  ["5", 5],
  ["6", 6],
  ["日", 0],
  ["日曜", 0],
  ["日曜日", 0],
  ["月", 1],
  ["月曜", 1],
  ["月曜日", 1],
  ["火", 2],
  ["火曜", 2],
  ["火曜日", 2],
  ["水", 3],
  ["水曜", 3],
  ["水曜日", 3],
  ["木", 4],
  ["木曜", 4],
  ["木曜日", 4],
  ["金", 5],
  ["金曜", 5],
  ["金曜日", 5],
  ["土", 6],
  ["土曜", 6],
  ["土曜日", 6],
  ["sun", 0],
  ["sunday", 0],
  ["mon", 1],
  ["monday", 1],
  ["tue", 2],
  ["tues", 2],
  ["tuesday", 2],
  ["wed", 3],
  ["weds", 3],
  ["wednesday", 3],
  ["thu", 4],
  ["thur", 4],
  ["thurs", 4],
  ["thursday", 4],
  ["fri", 5],
  ["friday", 5],
  ["sat", 6],
  ["saturday", 6],
]);

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function pad4(n: number): string {
  return String(n).padStart(4, "0");
}

export function formatIsoDate(year: number, month: number, day: number): string {
  return `${pad4(year)}-${pad2(month)}-${pad2(day)}`;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInMonth(year: number, month: number): number {
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    throw new CalendarError(`Invalid year: ${year}. Expected an integer between 1 and 9999.`);
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new CalendarError(`Invalid month: ${month}. Expected an integer between 1 and 12.`);
  }
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

export function isValidGregorianDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || year < 1 || year > 9999) return false;
  if (!Number.isInteger(month) || month < 1 || month > 12) return false;
  if (!Number.isInteger(day) || day < 1) return false;
  return day <= getDaysInMonth(year, month);
}

/**
 * Days since 1970-01-01 using Howard Hinnant's proleptic Gregorian algorithm.
 */
export function daysFromCivil(year: number, month: number, day: number): number {
  const yr = month <= 2 ? year - 1 : year;
  const era = Math.floor(yr / 400);
  const yoe = yr - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/**
 * Inverse of daysFromCivil: converts days since 1970-01-01 to Gregorian (year, month, day).
 */
export function civilFromDays(daysSinceEpoch: number): {
  year: number;
  month: number;
  day: number;
} {
  const shifted = daysSinceEpoch + 719468;
  const era = Math.floor(shifted / 146097);
  const doe = shifted - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  let year = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp + (mp < 10 ? 3 : -9);
  if (month <= 2) {
    year += 1;
  }
  return { year, month, day };
}

export function weekdayFromDays(daysSinceEpoch: number): number {
  // 1970-01-01 (day 0) was Thursday (index 4).
  return (((daysSinceEpoch + 4) % 7) + 7) % 7;
}

export function parseIsoDate(isoDate: string): { year: number; month: number; day: number } {
  if (typeof isoDate !== "string") {
    throw new CalendarError("Date must be a string in YYYY-MM-DD format.");
  }
  const trimmed = isoDate.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    throw new CalendarError(`Invalid date format: "${isoDate}". Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidGregorianDate(year, month, day)) {
    throw new CalendarError(`Invalid calendar date: "${trimmed}".`);
  }
  return { year, month, day };
}

export function getJapaneseEra(year: number, month: number, day: number): JapaneseEra | null {
  if (!isValidGregorianDate(year, month, day)) {
    throw new CalendarError(
      `Invalid calendar date: "${formatIsoDate(year, month, day)}".`,
    );
  }
  const dateKey = year * 10000 + month * 100 + day;
  for (const era of ERAS) {
    if (dateKey >= era.startKey) {
      const eraYear = year - era.startYear + 1;
      const yearLabel = eraYear === 1 ? "元" : String(eraYear);
      return {
        name: era.name,
        kanji: era.kanji,
        year: eraYear,
        label: `${era.kanji}${yearLabel}年`,
        short: `${era.shortPrefix}${eraYear}`,
      };
    }
  }
  return null;
}

function getIsoWeekNumber(daysSinceEpoch: number, weekdayIndex: number): number {
  const isoDow = weekdayIndex === 0 ? 7 : weekdayIndex; // Mon=1 .. Sun=7
  const thursdayDays = daysSinceEpoch + (4 - isoDow);
  const { year: isoYear } = civilFromDays(thursdayDays);
  const jan1Days = daysFromCivil(isoYear, 1, 1);
  return Math.floor((thursdayDays - jan1Days) / 7) + 1;
}

export function getDayInfoFromParts(year: number, month: number, day: number): DayInfo {
  if (!isValidGregorianDate(year, month, day)) {
    throw new CalendarError(`Invalid calendar date: "${year}-${pad2(month)}-${pad2(day)}".`);
  }
  const z = daysFromCivil(year, month, day);
  const weekdayIndex = weekdayFromDays(z);
  const jan1 = daysFromCivil(year, 1, 1);
  const dayOfYear = z - jan1 + 1;
  const isoWeek = getIsoWeekNumber(z, weekdayIndex);

  return {
    date: formatIsoDate(year, month, day),
    year,
    month,
    day,
    weekday: WEEKDAYS_EN[weekdayIndex]!,
    weekdayShort: WEEKDAYS_SHORT[weekdayIndex]!,
    weekdayJa: WEEKDAYS_JA[weekdayIndex]!,
    weekdayJaFull: WEEKDAYS_JA_FULL[weekdayIndex]!,
    weekdayIndex,
    isWeekend: weekdayIndex === 0 || weekdayIndex === 6,
    isLeapYear: isLeapYear(year),
    isoWeek,
    dayOfYear,
    era: getJapaneseEra(year, month, day),
  };
}

export function getDayInfo(isoDate: string): DayInfo {
  const { year, month, day } = parseIsoDate(isoDate);
  return getDayInfoFromParts(year, month, day);
}

export function getNowJst(now: Date = new Date()): NowJstInfo {
  const utcMs = now.getTime();
  const jstDate = new Date(utcMs + JST_OFFSET_MS);

  const year = jstDate.getUTCFullYear();
  const month = jstDate.getUTCMonth() + 1;
  const day = jstDate.getUTCDate();
  const hours = jstDate.getUTCHours();
  const minutes = jstDate.getUTCMinutes();
  const seconds = jstDate.getUTCSeconds();

  const dayInfo = getDayInfoFromParts(year, month, day);
  const time = `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
  const jst = `${dayInfo.date}T${time}+09:00`;
  const utc = `${pad4(now.getUTCFullYear())}-${pad2(now.getUTCMonth() + 1)}-${pad2(now.getUTCDate())}T${pad2(now.getUTCHours())}:${pad2(now.getUTCMinutes())}:${pad2(now.getUTCSeconds())}Z`;

  return {
    jst,
    utc,
    timezone: "Asia/Tokyo",
    utcOffset: "+09:00",
    time,
    ...dayInfo,
  };
}

export function normalizeHalfWidth(input: string): string {
  return input
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, " ");
}

export function parseWeekday(input: string | number): number | null {
  if (typeof input === "number") {
    return Number.isInteger(input) && input >= 0 && input <= 6 ? input : null;
  }
  if (typeof input !== "string") {
    return null;
  }
  const normalized = normalizeHalfWidth(input).trim().toLowerCase();
  const found = WEEKDAY_LOOKUP.get(normalized);
  return found !== undefined ? found : null;
}

export function getMonthCalendar(year: number, month: number): MonthCalendar {
  const totalDays = getDaysInMonth(year, month);
  const days: DayInfo[] = [];
  for (let d = 1; d <= totalDays; d++) {
    days.push(getDayInfoFromParts(year, month, d));
  }
  const firstDay = days[0]!;
  return {
    year,
    month,
    daysInMonth: totalDays,
    isLeapYear: isLeapYear(year),
    firstWeekday: firstDay.weekday,
    firstWeekdayJa: firstDay.weekdayJa,
    era: firstDay.era,
    days,
  };
}

export function formatMonthCalendarText(calendar: MonthCalendar): string {
  const eraSuffix = calendar.era ? ` (${calendar.era.label})` : "";
  const lines: string[] = [
    `${calendar.year}年${calendar.month}月${eraSuffix}`,
    "日 月 火 水 木 金 土",
  ];

  const firstIndex = calendar.days[0]!.weekdayIndex;
  const cells: string[] = [];
  for (let i = 0; i < firstIndex; i++) {
    cells.push("  ");
  }
  for (const d of calendar.days) {
    cells.push(String(d.day).padStart(2, " "));
  }
  for (let i = 0; i < cells.length; i += 7) {
    lines.push(cells.slice(i, i + 7).join(" ").trimEnd());
  }
  return lines.join("\n") + "\n";
}

export function getDateRange(from: string, to: string): DateRangeResult {
  const start = parseIsoDate(from);
  const end = parseIsoDate(to);
  const startDays = daysFromCivil(start.year, start.month, start.day);
  const endDays = daysFromCivil(end.year, end.month, end.day);

  if (startDays > endDays) {
    throw new CalendarError(
      `Invalid range: "from" (${from}) must be on or before "to" (${to}).`,
    );
  }
  const count = endDays - startDays + 1;
  if (count > MAX_RANGE_DAYS) {
    throw new CalendarError(
      `Date range too large: ${count} days requested, maximum allowed is ${MAX_RANGE_DAYS} days.`,
    );
  }

  const days: DayInfo[] = [];
  for (let z = startDays; z <= endDays; z++) {
    const { year, month, day } = civilFromDays(z);
    days.push(getDayInfoFromParts(year, month, day));
  }

  return {
    from: formatIsoDate(start.year, start.month, start.day),
    to: formatIsoDate(end.year, end.month, end.day),
    count,
    days,
  };
}

export function findWeekday(options: FindWeekdayOptions): FindWeekdayResult {
  const targetIndex = parseWeekday(options.weekday);
  if (targetIndex === null) {
    throw new CalendarError(
      `Invalid weekday: "${String(options.weekday)}". Expected e.g. 日..土, Sun..Sat, Sunday..Saturday, or 0..6.`,
    );
  }
  const weekdayJa = WEEKDAYS_JA[targetIndex]!;

  if ("from" in options) {
    const { year, month, day } = parseIsoDate(options.from);
    const fromIso = formatIsoDate(year, month, day);
    const direction = options.direction;
    if (direction !== "next" && direction !== "prev") {
      throw new CalendarError(`Invalid direction: "${String(direction)}". Expected "next" or "prev".`);
    }
    const includeFrom = options.includeFrom ?? false;
    const fromDays = daysFromCivil(year, month, day);
    const fromWeekday = weekdayFromDays(fromDays);

    let offsetDays: number;
    if (direction === "next") {
      const diff = (targetIndex - fromWeekday + 7) % 7;
      offsetDays = diff === 0 && !includeFrom ? 7 : diff;
    } else {
      const diff = (fromWeekday - targetIndex + 7) % 7;
      offsetDays = diff === 0 && !includeFrom ? -7 : -diff;
    }

    const targetCivil = civilFromDays(fromDays + offsetDays);
    if (!isValidGregorianDate(targetCivil.year, targetCivil.month, targetCivil.day)) {
      throw new CalendarError("Resulting date is out of supported range (0001-01-01..9999-12-31).");
    }

    return {
      mode: "relative",
      found: true,
      query: {
        weekday: weekdayJa,
        weekdayIndex: targetIndex,
        from: fromIso,
        direction,
        includeFrom,
      },
      offsetDays,
      result: getDayInfoFromParts(targetCivil.year, targetCivil.month, targetCivil.day),
    };
  }

  // Month-based lookup (Mode 2: nth, or Mode 3: all occurrences)
  const { year, month, nth } = options;
  const totalDays = getDaysInMonth(year, month);
  const matches: DayInfo[] = [];
  for (let d = 1; d <= totalDays; d++) {
    const z = daysFromCivil(year, month, d);
    if (weekdayFromDays(z) === targetIndex) {
      matches.push(getDayInfoFromParts(year, month, d));
    }
  }

  if (nth === undefined) {
    return {
      mode: "month_all",
      found: true,
      query: {
        year,
        month,
        weekday: weekdayJa,
        weekdayIndex: targetIndex,
      },
      count: matches.length,
      results: matches,
    };
  }

  if (nth === "last" || nth === -1) {
    return {
      mode: "nth",
      found: true,
      query: {
        year,
        month,
        weekday: weekdayJa,
        weekdayIndex: targetIndex,
        nth,
      },
      result: matches[matches.length - 1]!,
    };
  }

  if (!Number.isInteger(nth) || nth < 1 || nth > 5) {
    throw new CalendarError(
      `Invalid nth value: "${String(nth)}". Expected integer 1..5, -1, or "last".`,
    );
  }

  const picked = matches[nth - 1] ?? null;
  if (!picked) {
    return {
      mode: "nth",
      found: false,
      query: {
        year,
        month,
        weekday: weekdayJa,
        weekdayIndex: targetIndex,
        nth,
      },
      result: null,
      message: `${year}年${month}月には第${nth}${WEEKDAYS_JA_FULL[targetIndex]!}が存在しません（この月の${WEEKDAYS_JA_FULL[targetIndex]!}は${matches.length}回です）。`,
    };
  }

  return {
    mode: "nth",
    found: true,
    query: {
      year,
      month,
      weekday: weekdayJa,
      weekdayIndex: targetIndex,
      nth,
    },
    result: picked,
  };
}

function formatWeekdayMatchingStyle(actualIndex: number, expectedSample: string): string {
  const trimmed = expectedSample.trim();
  const normalized = normalizeHalfWidth(trimmed);

  if (trimmed.endsWith("曜日")) {
    return WEEKDAYS_JA_FULL[actualIndex]!;
  }
  if (trimmed.endsWith("曜")) {
    return `${WEEKDAYS_JA[actualIndex]!}曜`;
  }
  if (/^[日月火水木金土]$/.test(trimmed)) {
    return WEEKDAYS_JA[actualIndex]!;
  }
  if (/^[0-6]$/.test(normalized)) {
    return String(actualIndex);
  }

  const lower = normalized.toLowerCase();
  const useShort = lower.length <= 4;
  const base = useShort ? WEEKDAYS_SHORT[actualIndex]! : WEEKDAYS_EN[actualIndex]!;

  if (normalized === normalized.toUpperCase()) {
    return base.toUpperCase();
  }
  if (normalized === normalized.toLowerCase()) {
    return base.toLowerCase();
  }
  return base;
}

function normalizeFullWidthSameLength(input: string): string {
  return input
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, " ");
}

const WEEKDAY_TOKEN_PATTERN =
  "(?:[日月火水木金土](?:曜日?)?|Sun(?:day)?|Mon(?:day)?|Tue(?:s(?:day)?)?|Wed(?:s|nesday)?|Thu(?:r(?:s(?:day)?)?|sday)?|Fri(?:day)?|Sat(?:urday)?)";

// Matches date + parenthesized weekday in free text.
// Ordered from most-specific (era / 4-digit year) to month/day so year-bearing dates are never split.
const DATE_WEEKDAY_REGEX = new RegExp(
  `(?<!\\d)(?:` +
    `(?<era>明治|大正|昭和|平成|令和)(?<eraYear>元|\\d{1,2})年\\s*(?<eraMonth>\\d{1,2})月\\s*(?<eraDay>\\d{1,2})日|` +
    `(?<jpYear>\\d{4})年\\s*(?<jpMonth>\\d{1,2})月\\s*(?<jpDay>\\d{1,2})日|` +
    `(?<isoYear>\\d{4})(?<isoSep>[-/.])(?<isoMonth>\\d{1,2})\\k<isoSep>(?<isoDay>\\d{1,2})|` +
    `(?<mdJpMonth>\\d{1,2})月\\s*(?<mdJpDay>\\d{1,2})日|` +
    `(?<mdMonth>\\d{1,2})[-/](?<mdDay>\\d{1,2})` +
    `)\\s*[（(]\\s*(?<weekday>${WEEKDAY_TOKEN_PATTERN})\\s*[）)]`,
  "gi",
);

interface ExtractedDateMatch {
  start: number;
  end: number;
  match: string;
  year: number;
  month: number;
  day: number;
  expectedWeekday: string;
  weekdayStartInMatch: number;
  weekdayEndInMatch: number;
}

function extractDateWeekdayMatches(text: string, defaultYear: number): ExtractedDateMatch[] {
  const normalizedForScan = normalizeFullWidthSameLength(text);
  const matches: ExtractedDateMatch[] = [];
  DATE_WEEKDAY_REGEX.lastIndex = 0;

  let m: RegExpExecArray | null;
  while ((m = DATE_WEEKDAY_REGEX.exec(normalizedForScan)) !== null) {
    const groups = m.groups!;
    const start = m.index;
    const end = start + m[0].length;
    const rawMatch = text.slice(start, end);
    const normalizedMatch = m[0];

    let year: number;
    let month: number;
    let day: number;

    if (groups.era && groups.eraYear && groups.eraMonth && groups.eraDay) {
      const startYear = ERA_START_YEAR_BY_KANJI[groups.era]!;
      const eraYear = groups.eraYear === "元" ? 1 : Number(groups.eraYear);
      year = startYear + eraYear - 1;
      month = Number(groups.eraMonth);
      day = Number(groups.eraDay);
    } else if (groups.jpYear && groups.jpMonth && groups.jpDay) {
      year = Number(groups.jpYear);
      month = Number(groups.jpMonth);
      day = Number(groups.jpDay);
    } else if (groups.isoYear && groups.isoMonth && groups.isoDay) {
      year = Number(groups.isoYear);
      month = Number(groups.isoMonth);
      day = Number(groups.isoDay);
    } else if (groups.mdJpMonth && groups.mdJpDay) {
      year = defaultYear;
      month = Number(groups.mdJpMonth);
      day = Number(groups.mdJpDay);
    } else {
      year = defaultYear;
      month = Number(groups.mdMonth);
      day = Number(groups.mdDay);
    }

    const expectedWeekday = groups.weekday!;
    const openParenIndex = normalizedMatch.lastIndexOf("(");
    const weekdayStartInMatch = normalizedMatch.indexOf(expectedWeekday, openParenIndex + 1);
    const weekdayEndInMatch = weekdayStartInMatch + expectedWeekday.length;
    const rawExpectedWeekday = rawMatch.slice(weekdayStartInMatch, weekdayEndInMatch);

    matches.push({
      start,
      end,
      match: rawMatch,
      year,
      month,
      day,
      expectedWeekday: rawExpectedWeekday,
      weekdayStartInMatch,
      weekdayEndInMatch,
    });
  }

  return matches;
}

function evaluateExtractedMatch(item: ExtractedDateMatch): VerificationEntry {
  const expectedIndex = parseWeekday(item.expectedWeekday);
  if (expectedIndex === null) {
    return {
      match: item.match,
      date: null,
      expectedWeekday: item.expectedWeekday,
      actualWeekdayJa: null,
      actualWeekdayShort: null,
      valid: false,
      corrected: null,
      error: `Unrecognized weekday: "${item.expectedWeekday}".`,
    };
  }

  if (!isValidGregorianDate(item.year, item.month, item.day)) {
    return {
      match: item.match,
      date: `${pad4(item.year)}-${pad2(item.month)}-${pad2(item.day)}`,
      expectedWeekday: item.expectedWeekday,
      actualWeekdayJa: null,
      actualWeekdayShort: null,
      valid: false,
      corrected: null,
      error: `Invalid calendar date: ${pad4(item.year)}-${pad2(item.month)}-${pad2(item.day)}`,
    };
  }

  const info = getDayInfoFromParts(item.year, item.month, item.day);
  const valid = info.weekdayIndex === expectedIndex;
  const replacementWeekday = formatWeekdayMatchingStyle(info.weekdayIndex, item.expectedWeekday);
  const corrected =
    item.match.slice(0, item.weekdayStartInMatch) +
    replacementWeekday +
    item.match.slice(item.weekdayEndInMatch);

  return {
    match: item.match,
    date: info.date,
    expectedWeekday: item.expectedWeekday,
    actualWeekdayJa: info.weekdayJa,
    actualWeekdayShort: info.weekdayShort,
    valid,
    corrected,
  };
}

function resolveDefaultYear(defaultYear?: number): number {
  if (defaultYear === undefined) {
    return getNowJst().year;
  }
  if (!Number.isInteger(defaultYear) || defaultYear < 1 || defaultYear > 9999) {
    throw new CalendarError(
      `Invalid defaultYear: "${String(defaultYear)}". Expected an integer between 1 and 9999.`,
    );
  }
  return defaultYear;
}

function parseFlexibleDateParts(
  input: string,
  defaultYear: number,
): { year: number; month: number; day: number } | null {
  const normalized = normalizeHalfWidth(input).trim();

  let m = /^(明治|大正|昭和|平成|令和)(元|\d{1,2})年\s*(\d{1,2})月\s*(\d{1,2})日$/.exec(normalized);
  if (m) {
    const startYear = ERA_START_YEAR_BY_KANJI[m[1]!]!;
    const eraYear = m[2] === "元" ? 1 : Number(m[2]);
    return { year: startYear + eraYear - 1, month: Number(m[3]), day: Number(m[4]) };
  }

  m = /^(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日$/.exec(normalized);
  if (m) {
    return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  }

  m = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/.exec(normalized);
  if (m) {
    return { year: Number(m[1]), month: Number(m[3]), day: Number(m[4]) };
  }

  m = /^(\d{1,2})月\s*(\d{1,2})日$/.exec(normalized);
  if (m) {
    return { year: defaultYear, month: Number(m[1]), day: Number(m[2]) };
  }

  m = /^(\d{1,2})[-/](\d{1,2})$/.exec(normalized);
  if (m) {
    return { year: defaultYear, month: Number(m[1]), day: Number(m[2]) };
  }

  return null;
}

export function verifyText(text: string, defaultYear?: number): VerificationResult {
  if (typeof text !== "string") {
    throw new CalendarError("text must be a string.");
  }
  const resolvedYear = resolveDefaultYear(defaultYear);
  const extracted = extractDateWeekdayMatches(text, resolvedYear);
  const results: VerificationEntry[] = [];

  let correctedText = "";
  let cursor = 0;

  for (const item of extracted) {
    const entry = evaluateExtractedMatch(item);
    results.push(entry);
    correctedText += text.slice(cursor, item.start);
    correctedText += !entry.valid && entry.corrected !== null ? entry.corrected : item.match;
    cursor = item.end;
  }
  correctedText += text.slice(cursor);

  const invalidCount = results.filter((r) => !r.valid).length;
  return {
    allValid: invalidCount === 0,
    checkedCount: results.length,
    invalidCount,
    results,
    correctedText,
  };
}

export function verifyWeekdays(
  items: readonly VerifyItemInput[],
  defaultYear?: number,
): VerificationResult {
  if (!Array.isArray(items)) {
    throw new CalendarError("items must be an array.");
  }
  const resolvedYear = resolveDefaultYear(defaultYear);
  const results: VerificationEntry[] = [];

  for (const item of items) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      const extracted = extractDateWeekdayMatches(trimmed, resolvedYear);
      if (extracted.length === 1 && extracted[0]!.start === 0 && extracted[0]!.end === trimmed.length) {
        results.push(evaluateExtractedMatch(extracted[0]!));
      } else if (extracted.length > 0) {
        // String contained one or more date(weekday) substrings; evaluate all found.
        for (const found of extracted) {
          results.push(evaluateExtractedMatch(found));
        }
      } else {
        results.push({
          match: item,
          date: null,
          expectedWeekday: "",
          actualWeekdayJa: null,
          actualWeekdayShort: null,
          valid: false,
          corrected: null,
          error: `Could not parse date and weekday from "${item}". Expected e.g. "2026-12-14(火)" or "12/14(火)".`,
        });
      }
      continue;
    }

    if (item && typeof item === "object" && typeof item.date === "string" && typeof item.expectedWeekday === "string") {
      const matchLabel = `${item.date}(${item.expectedWeekday})`;
      const expectedIndex = parseWeekday(item.expectedWeekday);
      const parsedParts = parseFlexibleDateParts(item.date, resolvedYear);

      if (!parsedParts) {
        results.push({
          match: matchLabel,
          date: null,
          expectedWeekday: item.expectedWeekday,
          actualWeekdayJa: null,
          actualWeekdayShort: null,
          valid: false,
          corrected: null,
          error: `Invalid date format: "${item.date}".`,
        });
        continue;
      }

      if (!isValidGregorianDate(parsedParts.year, parsedParts.month, parsedParts.day)) {
        const candidateDate = `${pad4(parsedParts.year)}-${pad2(parsedParts.month)}-${pad2(parsedParts.day)}`;
        results.push({
          match: matchLabel,
          date: candidateDate,
          expectedWeekday: item.expectedWeekday,
          actualWeekdayJa: null,
          actualWeekdayShort: null,
          valid: false,
          corrected: null,
          error: `Invalid calendar date: ${candidateDate}`,
        });
        continue;
      }

      const info = getDayInfoFromParts(parsedParts.year, parsedParts.month, parsedParts.day);
      if (expectedIndex === null) {
        results.push({
          match: matchLabel,
          date: info.date,
          expectedWeekday: item.expectedWeekday,
          actualWeekdayJa: info.weekdayJa,
          actualWeekdayShort: info.weekdayShort,
          valid: false,
          corrected: `${item.date}(${info.weekdayJa})`,
          error: `Invalid expectedWeekday: "${item.expectedWeekday}".`,
        });
        continue;
      }

      const valid = info.weekdayIndex === expectedIndex;
      const replacementWeekday = formatWeekdayMatchingStyle(info.weekdayIndex, item.expectedWeekday);
      results.push({
        match: matchLabel,
        date: info.date,
        expectedWeekday: item.expectedWeekday,
        actualWeekdayJa: info.weekdayJa,
        actualWeekdayShort: info.weekdayShort,
        valid,
        corrected: `${item.date}(${replacementWeekday})`,
      });
      continue;
    }

    results.push({
      match: String(item),
      date: null,
      expectedWeekday: "",
      actualWeekdayJa: null,
      actualWeekdayShort: null,
      valid: false,
      corrected: null,
      error: "Item must be a string or an object with { date, expectedWeekday }.",
    });
  }

  const invalidCount = results.filter((r) => !r.valid).length;
  return {
    allValid: invalidCount === 0,
    checkedCount: results.length,
    invalidCount,
    results,
  };
}

export function verifyCombined(params: {
  items?: readonly VerifyItemInput[];
  text?: string;
  defaultYear?: number;
}): VerificationResult {
  const hasItems = params.items !== undefined;
  const hasText = params.text !== undefined;
  if (!hasItems && !hasText) {
    throw new CalendarError('Provide at least one of "items" or "text".');
  }
  const resolvedYear = resolveDefaultYear(params.defaultYear);

  if (hasItems && !hasText) {
    return verifyWeekdays(params.items!, resolvedYear);
  }
  if (!hasItems && hasText) {
    return verifyText(params.text!, resolvedYear);
  }

  const itemsRes = verifyWeekdays(params.items!, resolvedYear);
  const textRes = verifyText(params.text!, resolvedYear);
  const results = [...itemsRes.results, ...textRes.results];
  const invalidCount = results.filter((r) => !r.valid).length;
  return {
    allValid: invalidCount === 0,
    checkedCount: results.length,
    invalidCount,
    results,
    correctedText: textRes.correctedText,
  };
}
