import type { AgentTool } from "~/lib/agent";
import { withVisitorRegion } from "~/lib/country";
import { numberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { isoDate, utcDate } from "./calendar";
import {
  addBusinessDays,
  calendars,
  type Country,
  countBetween,
  countries,
  countryFromLanguages,
  hasOptionalDays,
  isVerified,
  maxCount,
  readDate,
  type Skipped,
  yearRange,
} from "./logic";

const listLimit = 100;

const dateRule = `Dates are written YYYY-MM-DD, between ${yearRange.min} and ${yearRange.max}.`;

const shared = {
  country: {
    type: "string",
    enum: countries,
    description:
      "The country whose national holidays count: ar Argentina, br Brazil, cl Chile, co Colombia, ec Ecuador, mx Mexico, pe Peru, uy Uruguay. Leave it out to use the country of the browser's language, or else Peru (Brazil on the Portuguese page).",
  },
  saturdays: { type: "boolean", default: false, description: "Count Saturdays as business days." },
  skipOptionalDaysOff: {
    type: "boolean",
    default: false,
    description:
      "Also skip optional days off: public-sector days off in Peru, Holy Thursday and the tourism days in Argentina, Carnival and Corpus Christi in Brazil, and the feriados laborables in Uruguay (Carnival, Tourism Week and other holidays with no legal day off). Other countries have none.",
  },
};

const result = `Holidays are only the national ones, not regional or local ones. The result also has the country used, holidays (each skipped holiday with its date and its name in the page's language, optional: true for optional days off, and movedFrom when it was moved; at most ${listLimit} days are listed), verified (false when the dates go beyond the years checked against official calendars, so a holiday set by decree may be missing) and source (the official calendar).`;

type Settings = { country: Country; saturdays: boolean; optional: boolean };

function isCountry(value: unknown): value is Country {
  return countries.some((country) => country === value);
}

function settings(input: Record<string, unknown>, lang: Lang): Settings | { error: string } {
  const country = input.country ?? countryFromLanguages(withVisitorRegion(navigator.languages), lang);
  if (!isCountry(country)) return { error: `Set country to one of ${countries.join(", ")}, or leave it out.` };
  for (const name of ["saturdays", "skipOptionalDaysOff"]) {
    if (input[name] !== undefined && typeof input[name] !== "boolean") {
      return { error: `Set ${name} to true or false, or leave it out.` };
    }
  }
  return {
    country,
    saturdays: input.saturdays === true,
    optional: input.skipOptionalDaysOff === true && hasOptionalDays(country),
  };
}

function day(value: unknown, name: string) {
  const read = typeof value === "string" ? readDate(value) : "empty";
  if (read === "empty") return { error: `Send ${name} as a date like 2026-12-31.` };
  if (read === "invalid") return { error: `${name} isn't a real date we can use. ${dateRule}` };
  return read;
}

function details(country: Country, skipped: Skipped[], first: number, last: number, lang: Lang) {
  const holidays = skipped.filter((entry) => entry.kind === "holiday").length;
  return {
    holidayDays: holidays,
    optionalDaysOff: skipped.length - holidays,
    holidays: skipped.slice(0, listLimit).flatMap((entry) =>
      entry.holidays.map((holiday) => ({
        date: isoDate(entry.day),
        name: holiday.name[lang],
        ...(entry.kind === "optional" && { optional: true }),
        ...(holiday.movedFrom !== undefined && { movedFrom: isoDate(holiday.movedFrom) }),
      })),
    ),
    verified: isVerified(country, first, last),
    source: calendars[country].source,
  };
}

const longDates = new Map<string, Intl.DateTimeFormat>();

function longDateFormat(locale: string) {
  let format = longDates.get(locale);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    longDates.set(locale, format);
  }
  return format;
}

export function agentTools(lang: Lang): AgentTool[] {
  const locale = numberLocale(lang);
  const longDate = longDateFormat(locale);
  return [
    {
      name: "count_business_days",
      description: `Counts the business days between two dates, counting both dates, like the "Between two dates" tab of this page. Business days are Monday to Friday (Saturday too if you ask) that aren't national holidays of the country. ${dateRule} Returns businessDays, totalDays, weekendDays (only Sundays when Saturdays count), holidayDays and optionalDaysOff. ${result}`,
      input: {
        type: "object",
        properties: {
          from: { type: "string", format: "date", description: "The first date, YYYY-MM-DD." },
          to: { type: "string", format: "date", description: "The last date, YYYY-MM-DD." },
          ...shared,
        },
        required: ["from", "to"],
      },
      readOnly: true,
      run: (input) => {
        const options = settings(input, lang);
        if ("error" in options) return options;
        const from = day(input.from, "from");
        if (typeof from !== "number") return from;
        const to = day(input.to, "to");
        if (typeof to !== "number") return to;
        const counted = countBetween(options.country, from, to, options);
        return {
          country: options.country,
          from: isoDate(counted.from),
          to: isoDate(counted.to),
          businessDays: counted.businessDays,
          totalDays: counted.total,
          weekendDays: counted.weekend,
          ...details(options.country, counted.skipped, counted.from, counted.to, lang),
        };
      },
    },
    {
      name: "add_business_days",
      description: `Finds the date that is a number of business days after or before a date, like the "Add business days" tab of this page: use it for deadlines. The start date itself isn't counted. Business days are Monday to Friday (Saturday too if you ask) that aren't national holidays of the country. ${dateRule} Returns date (YYYY-MM-DD), dateText (that date written out in the page's language, with its weekday), totalDays (calendar days from the start date), weekendDays, holidayDays and optionalDaysOff skipped on the way. ${result}`,
      input: {
        type: "object",
        properties: {
          start: { type: "string", format: "date", description: "The date to count from, YYYY-MM-DD." },
          days: { type: "integer", minimum: 1, maximum: maxCount, description: "How many business days to add." },
          direction: {
            type: "string",
            enum: ["after", "before"],
            default: "after",
            description: "after for a date later than start, before for an earlier one.",
          },
          ...shared,
        },
        required: ["start", "days"],
      },
      readOnly: true,
      run: (input) => {
        const options = settings(input, lang);
        if ("error" in options) return options;
        const start = day(input.start, "start");
        if (typeof start !== "number") return start;
        const count = input.days;
        if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > maxCount) {
          return { error: `Send days as a whole number from 1 to ${maxCount}.` };
        }
        const direction = input.direction ?? "after";
        if (direction !== "after" && direction !== "before") return { error: "Set direction to after or before." };
        const added = addBusinessDays(options.country, start, count, direction, options);
        const written = longDate.format(utcDate(added.day));
        return {
          country: options.country,
          date: isoDate(added.day),
          dateText: written.charAt(0).toLocaleUpperCase(locale) + written.slice(1),
          totalDays: added.total,
          weekendDays: added.weekend,
          ...details(options.country, added.skipped, Math.min(start, added.day), Math.max(start, added.day), lang),
        };
      },
    },
  ];
}
