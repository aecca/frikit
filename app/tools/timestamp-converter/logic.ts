export const units = ["seconds", "milliseconds", "microseconds", "nanoseconds"] as const;

export type Unit = (typeof units)[number];

export type Reading =
  | { kind: "empty" }
  | { kind: "timestamp"; ms: number; unit: Unit }
  | { kind: "date"; ms: number; zoned: boolean }
  | { kind: "invalid" }
  | { kind: "range" };

export type ReadOptions = { timeZone: string; dayFirst: boolean; unit?: Unit };

export type Description = {
  seconds: number;
  milliseconds: number;
  iso: string;
  rfc2822: string;
  local: string;
  utc: string;
  offset: string;
  relative: string;
};

const limit = 8.64e15;

const nanosecondsPer: Record<Unit, bigint> = {
  seconds: 1_000_000_000n,
  milliseconds: 1_000_000n,
  microseconds: 1_000n,
  nanoseconds: 1n,
};

const fractionDigits: Record<Unit, number> = { seconds: 9, milliseconds: 6, microseconds: 3, nanoseconds: 0 };

const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const namedZones: Record<string, number> = {
  z: 0,
  ut: 0,
  utc: 0,
  gmt: 0,
  est: -300,
  edt: -240,
  cst: -360,
  cdt: -300,
  mst: -420,
  mdt: -360,
  pst: -480,
  pdt: -420,
};

type Fields = { year: number; month: number; day: number; hour: number; minute: number; second: number; millisecond: number };

function cached<Key extends string[], Value>(make: (...key: Key) => Value) {
  const made = new Map<string, Value>();
  return (...key: Key) => {
    const joined = key.join("|");
    const found = made.get(joined);
    if (found !== undefined) return found;
    const value = make(...key);
    made.set(joined, value);
    return value;
  };
}

function partsFormat(timeZone: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    era: "short",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  });
}

function offsetFormat(timeZone: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "shortOffset" });
}

function relativeFormat(locale: string) {
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
}

function dateFormat(locale: string, timeZone: string, fraction: string) {
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: fraction === "ms" ? 3 : undefined,
  });
}

function readsDayFirst(locale: string) {
  const parts = new Intl.DateTimeFormat(locale).formatToParts(Date.UTC(2026, 11, 5, 12));
  return parts.findIndex((part) => part.type === "day") < parts.findIndex((part) => part.type === "month");
}

const partsFormatter = cached(partsFormat);

const offsetFormatter = cached(offsetFormat);

const relativeFormatter = cached(relativeFormat);

const dateFormatter = cached(dateFormat);

export const dayFirstIn = cached(readsDayFirst);

const systemFormatter = new Intl.DateTimeFormat();

function wallClock(ms: number, timeZone: string) {
  const parts = partsFormatter(timeZone).formatToParts(ms);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  const year = Number(part("year"));
  return {
    year: part("era") === "BC" ? 1 - year : year,
    month: Number(part("month")),
    day: Number(part("day")),
    hour: Number(part("hour")),
    minute: Number(part("minute")),
    second: Number(part("second")),
    weekday: part("weekday"),
  };
}

function utcOf({ year, month, day, hour, minute, second, millisecond }: Fields) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, millisecond);
  return date.getTime();
}

function daysIn(year: number, month: number) {
  const date = new Date(0);
  date.setUTCFullYear(year, month, 0);
  return date.getUTCDate();
}

export function localTimeZone() {
  return systemFormatter.resolvedOptions().timeZone;
}

export function isTimeZone(timeZone: string) {
  try {
    partsFormatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

export function offsetMinutes(ms: number, timeZone: string) {
  const clock = wallClock(ms, timeZone);
  const asUtc = utcOf({ ...clock, millisecond: 0 });
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60_000);
}

function inZone(fields: Fields, timeZone: string) {
  const guess = utcOf(fields);
  const first = guess - offsetMinutes(guess, timeZone) * 60_000;
  return guess - offsetMinutes(first, timeZone) * 60_000;
}

function zoneOffset(zone: string): number | null {
  const named = namedZones[zone.toLowerCase()];
  if (named !== undefined) return named;
  const match = /^([+-])(\d{2}):?(\d{2})?$/.exec(zone);
  if (!match) return null;
  const hours = Number(match[2]);
  const minutes = Number(match[3] ?? 0);
  if (hours > 23 || minutes > 59) return null;
  return (match[1] === "-" ? -1 : 1) * (hours * 60 + minutes);
}

function hour24(hour: number, meridiem: string | undefined) {
  if (!meridiem) return hour;
  if (hour < 1 || hour > 12) return Number.NaN;
  return (hour % 12) + (meridiem.toLowerCase() === "p" ? 12 : 0);
}

function isValid(fields: Fields) {
  const { year, month, day, hour, minute, second } = fields;
  if (Object.values(fields).some((value) => !Number.isFinite(value))) return false;
  return month >= 1 && month <= 12 && day >= 1 && day <= daysIn(year, month) && hour <= 23 && minute <= 59 && second <= 59;
}

function finish(fields: Fields, zone: string | undefined, timeZone: string): Reading {
  if (!isValid(fields)) return { kind: "invalid" };
  let ms: number;
  if (zone) {
    const offset = zoneOffset(zone);
    if (offset === null) return { kind: "invalid" };
    ms = utcOf(fields) - offset * 60_000;
  } else {
    ms = inZone(fields, timeZone);
  }
  if (!Number.isFinite(ms) || Math.abs(ms) > limit) return { kind: "range" };
  return { kind: "date", ms, zoned: zone !== undefined };
}

function millisecondsOf(fraction: string | undefined) {
  return Number((fraction ?? "").padEnd(3, "0").slice(0, 3));
}

function clockFields(hour = "0", minute = "0", second = "0", fraction?: string, meridiem?: string) {
  return {
    hour: hour24(Number(hour), meridiem),
    minute: Number(minute),
    second: Number(second),
    millisecond: millisecondsOf(fraction),
  };
}

function monthOf(name: string) {
  const index = monthNames.findIndex((month) => month.toLowerCase() === name.toLowerCase());
  return index < 0 ? Number.NaN : index + 1;
}

const time = String.raw`(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d+))?)?(?:\s?([ap])\.?\s?m\.?)?`;

const isoPattern = new RegExp(
  String.raw`^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:(?:t|\s|,\s?)${time})?\s?(z|utc|gmt|[+-]\d{2}(?::?\d{2})?)?$`,
  "i",
);

const numericPattern = new RegExp(String.raw`^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:(?:\s|,\s?)${time})?$`, "i");

const rfc2822Pattern =
  /^(?:[a-z]{3},?\s)?(\d{1,2})\s([a-z]{3})\s(\d{2}|\d{4})\s(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s([+-]\d{4}|[a-z]{1,3}))?$/i;

const dateStringPattern = /^[a-z]{3}\s([a-z]{3})\s(\d{1,2})\s(\d{4})\s(\d{2}):(\d{2}):(\d{2})\sgmt([+-]\d{4})(?:\s\(.*\))?$/i;

function readDate(text: string, timeZone: string, dayFirst: boolean): Reading {
  let match = isoPattern.exec(text);
  if (match) {
    const [, year, month, day, hour, minute, second, fraction, meridiem, zone] = match;
    const date = { year: Number(year), month: Number(month), day: Number(day) };
    return finish({ ...date, ...clockFields(hour, minute, second, fraction, meridiem) }, zone, timeZone);
  }
  match = numericPattern.exec(text);
  if (match) {
    const [, first, middle, year, hour, minute, second, fraction, meridiem] = match;
    const [day, month] = dayFirst ? [first, middle] : [middle, first];
    const date = { year: Number(year), month: Number(month), day: Number(day) };
    return finish({ ...date, ...clockFields(hour, minute, second, fraction, meridiem) }, undefined, timeZone);
  }
  match = rfc2822Pattern.exec(text);
  if (match) {
    const [, day, month, year, hour, minute, second, zone] = match;
    const shortYear = Number(year);
    const fullYear = year.length === 2 ? shortYear + (shortYear < 50 ? 2000 : 1900) : shortYear;
    const date = { year: fullYear, month: monthOf(month), day: Number(day) };
    return finish({ ...date, ...clockFields(hour, minute, second) }, zone, timeZone);
  }
  match = dateStringPattern.exec(text);
  if (match) {
    const [, month, day, year, hour, minute, second, zone] = match;
    const date = { year: Number(year), month: monthOf(month), day: Number(day) };
    return finish({ ...date, ...clockFields(hour, minute, second) }, zone, timeZone);
  }
  return { kind: "invalid" };
}

export function unitOf(digits: string): Unit {
  const length = digits.replace(/^0+(?=\d)/, "").length;
  if (length <= 11) return "seconds";
  if (length <= 14) return "milliseconds";
  if (length <= 17) return "microseconds";
  return "nanoseconds";
}

function readTimestamp(text: string, forced: Unit | undefined): Reading | null {
  const match = /^([+-]?)(\d+)(?:[.,](\d+))?$/.exec(text.replace(/[\s_]/g, ""));
  if (!match) return null;
  const [, sign, whole, fraction = ""] = match;
  const unit = forced ?? unitOf(whole);
  const digits = fractionDigits[unit];
  const total = BigInt(whole) * nanosecondsPer[unit] + BigInt(fraction.padEnd(digits, "0").slice(0, digits) || "0");
  const signed = sign === "-" ? -total : total;
  const ms = signed >= 0n ? signed / 1_000_000n : -((-signed + 999_999n) / 1_000_000n);
  if (ms > BigInt(limit) || ms < -BigInt(limit)) return { kind: "range" };
  return { kind: "timestamp", ms: Number(ms), unit };
}

export function readTime(text: string, { timeZone, dayFirst, unit }: ReadOptions): Reading {
  const trimmed = text.trim();
  if (!trimmed) return { kind: "empty" };
  return readTimestamp(trimmed, unit) ?? readDate(trimmed.replace(/\s+/g, " "), timeZone, dayFirst);
}

function pad(value: number, length = 2) {
  return String(Math.abs(value)).padStart(length, "0");
}

export function isoString(ms: number) {
  const iso = new Date(ms).toISOString();
  return ms % 1000 === 0 ? iso.replace(/\.000Z$/, "Z") : iso;
}

export function rfc2822String(ms: number, timeZone: string) {
  const clock = wallClock(ms, timeZone);
  const offset = offsetMinutes(ms, timeZone);
  const year = `${clock.year < 0 ? "-" : ""}${pad(clock.year, 4)}`;
  const zone = `${offset < 0 ? "-" : "+"}${pad(Math.floor(Math.abs(offset) / 60))}${pad(Math.abs(offset) % 60)}`;
  return `${clock.weekday}, ${pad(clock.day)} ${monthNames[clock.month - 1]} ${year} ${pad(clock.hour)}:${pad(clock.minute)}:${pad(clock.second)} ${zone}`;
}

const relativeSteps: [Intl.RelativeTimeFormatUnit, number][] = [
  ["second", 60],
  ["minute", 60],
  ["hour", 24],
  ["day", 30.436875],
  ["month", 12],
];

export function relativeTime(ms: number, now: number, locale: string) {
  const format = relativeFormatter(locale);
  let value = (ms - now) / 1000;
  for (const [unit, size] of relativeSteps) {
    if (Math.abs(Math.round(value)) < size) return format.format(Math.round(value), unit);
    value /= size;
  }
  return format.format(Math.round(value), "year");
}

function dateText(ms: number, locale: string, timeZone: string) {
  return dateFormatter(locale, timeZone, ms % 1000 === 0 ? "s" : "ms").format(ms);
}

function offsetText(ms: number, timeZone: string) {
  const parts = offsetFormatter(timeZone).formatToParts(ms);
  return parts.find((part) => part.type === "timeZoneName")?.value ?? "";
}

export function describeTime(ms: number, { timeZone, locale, now }: { timeZone: string; locale: string; now: number }): Description {
  return {
    seconds: Math.floor(ms / 1000),
    milliseconds: ms,
    iso: isoString(ms),
    rfc2822: rfc2822String(ms, timeZone),
    local: dateText(ms, locale, timeZone),
    utc: dateText(ms, locale, "UTC"),
    offset: offsetText(ms, timeZone),
    relative: relativeTime(ms, now, locale),
  };
}
