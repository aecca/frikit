import type { AgentTool } from "~/lib/agent";
import { inputReader, localDay } from "~/lib/agent-input";
import { withVisitorRegion } from "~/lib/country";
import type { Lang } from "~/lib/paths";
import { isoDate, yearOf } from "../business-days/calendar";
import { countryFromLanguages } from "../business-days/logic";
import { shownYear } from "./link";
import { countries, type Entry, nextHoliday, sourceOf, yearEntries, yearsOf } from "./logic";

function coveredYears() {
  const byRange = new Map<string, string[]>();
  for (const country of countries) {
    const years = yearsOf(country);
    const range = `${years[0]} to ${years[years.length - 1]}`;
    byRange.set(range, [...(byRange.get(range) ?? []), country]);
  }
  const list = new Intl.ListFormat("en");
  return list.format([...byRange].map(([range, where]) => `${range} for ${list.format(where)}`));
}

function listed(entry: Entry) {
  return {
    date: entry.date,
    names: entry.names,
    ...(entry.movedFrom !== undefined && { movedFrom: isoDate(entry.movedFrom) }),
    daysOffInARow: entry.rest,
  };
}

export function agentTools(lang: Lang): AgentTool[] {
  const allYears = [...new Set(countries.flatMap((country) => yearsOf(country)))].sort((a, b) => a - b);
  return [
    {
      name: "list_public_holidays",
      description: `Lists a country's national public holidays for a year, like this page, with their names in the page's language: only national ones, not regional or local ones. Optional days off come apart: public-sector days off in Peru, the tourism days and Holy Thursday in Argentina, Carnival and Corpus Christi in Brazil, and the feriados laborables in Uruguay (Carnival, Tourism Week and other holidays with no legal day off); private employers decide on those for themselves, and other countries have none. Only years checked against official calendars: ${coveredYears()}. Returns country; year; holidays, in date order, each with date (YYYY-MM-DD), names (more than one when holidays share a day), movedFrom (the original date, when it was moved) and daysOffInARow (the run of days off around it, counting weekends and other holidays); optionalDaysOff, the same way, counting holidays and optional days off; next, the next holiday from today (date, names, daysLeft, 0 when it is today), or null; and source, the official calendar.`,
      input: {
        type: "object",
        properties: {
          country: {
            type: "string",
            enum: countries,
            description:
              "ar Argentina, br Brazil, cl Chile, co Colombia, ec Ecuador, mx Mexico, pe Peru, uy Uruguay. Leave it out to use the country of the browser's language, or else Peru (Brazil on the Portuguese page).",
          },
          year: {
            type: "integer",
            enum: allYears,
            description: "The year to list. Leave it out for this year, like the page.",
          },
        },
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const country = read.choice("country", countries, countryFromLanguages(withVisitorRegion(navigator.languages), lang));
        const picked = read.optionalChoice("year", yearsOf(country));
        const problem = read.problem();
        if (problem) return problem;
        const today = localDay();
        const year = shownYear(country, picked, yearOf(today));
        const entries = yearEntries(country, year, lang);
        const next = nextHoliday(country, today, lang);
        return {
          country,
          year,
          holidays: entries.filter((entry) => entry.kind === "holiday").map(listed),
          optionalDaysOff: entries.filter((entry) => entry.kind === "optional").map(listed),
          next: next && { date: next.date, names: next.names, daysLeft: next.day - today },
          source: sourceOf(country),
        };
      },
    },
  ];
}
