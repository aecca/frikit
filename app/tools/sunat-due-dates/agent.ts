import type { AgentTool } from "~/lib/agent";
import { inputReader, localDay } from "~/lib/agent-input";
import type { Lang } from "~/lib/paths";
import { isoDate } from "../business-days/calendar";
import { type Due, dueDates, isOfficial, nextDue, periodYears, shownYear, sourceOf, type Taxpayer } from "./logic";

function periodOf(due: Due) {
  return `${due.year}-${String(due.month).padStart(2, "0")}`;
}

export function agentTools(_lang: Lang): AgentTool[] {
  const years = periodYears();
  return [
    {
      name: "list_sunat_due_dates",
      description: `Lists the due dates of SUNAT's monthly obligations in Peru for one taxpayer, like this page: for each monthly period of a year, the day to file and pay the monthly return, and the business day before it for the electronic sales and purchase registers. Both fall in the month after the period, on a business day set by the last digit of the RUC; Buenos Contribuyentes and UESP share their own, later day. Years ${new Intl.ListFormat("en").format(years.map(String))}: the ones SUNAT published are official, the rest are worked out with its rule (Resolución de Superintendencia 281-2022) and Peru's public holidays. If the tax address is in an area under a declared emergency, SUNAT may give more time. Returns lastDigit (null for Buenos Contribuyentes), goodTaxpayer, year, official (false when the dates were worked out), source (the official schedule or rule); next, the next return not yet due from today (period as YYYY-MM, returnDue and registersDue as YYYY-MM-DD, daysLeft and registersDaysLeft, negative once passed), or null; and dueDates, the 12 periods of the year with period, returnDue and registersDue.`,
      input: {
        type: "object",
        properties: {
          lastDigit: { type: "integer", minimum: 0, maximum: 9, description: "The last digit of the taxpayer's RUC, 0 to 9." },
          goodTaxpayer: {
            type: "boolean",
            default: false,
            description: "true for a Buen Contribuyente or a UESP (public sector executing unit): they have their own day, so lastDigit isn't needed.",
          },
          year: {
            type: "integer",
            enum: years,
            description: "The year of the periods to list. Leave it out for the year of the next return, like the page.",
          },
        },
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const good = read.flag("goodTaxpayer");
        if (!good && input.lastDigit === undefined) {
          read.fail("Send lastDigit, the last digit of the RUC from 0 to 9, or set goodTaxpayer to true.", null);
        }
        const digit = good ? null : read.whole("lastDigit", 0, 9);
        const picked = read.optionalChoice("year", years);
        const problem = read.problem();
        if (problem) return problem;
        const taxpayer: Taxpayer = digit === null ? { good: true } : { digit, good: false };
        const today = localDay();
        const next = nextDue(today, taxpayer);
        const year = shownYear(picked, next, today);
        return {
          lastDigit: digit,
          goodTaxpayer: good,
          year,
          official: isOfficial(year),
          source: sourceOf(year),
          next: next && {
            period: periodOf(next),
            returnDue: isoDate(next.declaration),
            registersDue: isoDate(next.registers),
            daysLeft: next.declaration - today,
            registersDaysLeft: next.registers - today,
          },
          dueDates: dueDates(year, taxpayer).map((due) => ({
            period: periodOf(due),
            returnDue: isoDate(due.declaration),
            registersDue: isoDate(due.registers),
          })),
        };
      },
    },
  ];
}
