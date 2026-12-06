import type { AgentTool } from "~/lib/agent";
import { numberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { dayFirstIn, describeTime, isTimeZone, localTimeZone, readTime, type Unit, units } from "./logic";

function isUnit(value: unknown): value is Unit {
  return units.some((unit) => unit === value);
}

export function agentTools(lang: Lang): AgentTool[] {
  return [
    {
      name: "convert_timestamp",
      description:
        "Converts a Unix timestamp to a date, or a date to a Unix timestamp. A number is read as seconds (up to 11 digits), milliseconds (up to 14), microseconds (up to 17) or nanoseconds, unless unit says otherwise. A date can be ISO 8601 (2026-12-05T10:30:00Z), RFC 2822 (Sat, 05 Dec 2026 10:30:00 -0500) or YYYY-MM-DD HH:MM; a date without a zone is read in timeZone. Returns readAs, seconds, milliseconds, iso (UTC), rfc2822 (in timeZone), local and utc (written in the page's language), offset, relative (like '3 days ago', in the page's language) and the timeZone used.",
      input: {
        type: "object",
        properties: {
          value: {
            type: ["string", "number"],
            description: "A Unix timestamp like 1765000000, or a date like 2026-12-05 10:30 or 2026-12-05T10:30:00-05:00.",
          },
          unit: { type: "string", enum: [...units], description: "Read a number in this unit instead of guessing it from its digits." },
          timeZone: {
            type: "string",
            description: "An IANA time zone like America/Bogota, for local, rfc2822 and dates without a zone. Leave it out to use the browser's.",
          },
        },
        required: ["value"],
      },
      readOnly: true,
      run: (input) => {
        const value = typeof input.value === "number" && Number.isFinite(input.value) ? String(input.value) : input.value;
        if (typeof value !== "string" || !value.trim()) {
          return { error: "Send value as a Unix timestamp like 1765000000, or a date like 2026-12-05T10:30:00Z." };
        }
        if (input.unit !== undefined && !isUnit(input.unit)) {
          return { error: `Set unit to one of ${units.join(", ")}, or leave it out.` };
        }
        if (input.timeZone !== undefined && (typeof input.timeZone !== "string" || !isTimeZone(input.timeZone))) {
          return { error: "timeZone isn't a known time zone. Use an IANA name like America/Bogota, or leave it out." };
        }
        const locale = numberLocale(lang);
        const timeZone = typeof input.timeZone === "string" ? input.timeZone : localTimeZone();
        const reading = readTime(value, { timeZone, dayFirst: dayFirstIn(locale), unit: input.unit });
        if (reading.kind === "range") {
          return { error: "value is too far from 1970: a date can only go about 275,000 years either way. Check the unit or the digits." };
        }
        if (reading.kind !== "timestamp" && reading.kind !== "date") {
          return {
            error: "value isn't a timestamp or a date that can be read. Send digits like 1765000000, or a date like 2026-12-05 10:30 or 2026-12-05T10:30:00Z.",
          };
        }
        return {
          readAs: reading.kind === "timestamp" ? reading.unit : "date",
          ...describeTime(reading.ms, { timeZone, locale, now: Date.now() }),
          timeZone,
        };
      },
    },
  ];
}
