import { agentTools as businessDaysTools } from "~/tools/business-days/agent";
import { countries } from "~/tools/business-days/logic";
import { agentTools as holidayTools } from "~/tools/public-holidays/agent";
import { agentTools as sunatTools } from "~/tools/sunat-due-dates/agent";
import { date, flag, list, nullable, object, text, whole } from "./schema";
import { fromLocalizedWebTools, fromWebTool, specFields } from "./web-tool";

const country = { enum: [...countries] };
const link = { type: "string", format: "uri" };
const month = { type: "string", pattern: "^\\d{4}-\\d{2}$" };

const skipped = {
  holidayDays: whole,
  optionalDaysOff: whole,
  holidays: list(object({ date, name: text, optional: { const: true }, movedFrom: date }, ["optional", "movedFrom"])),
  verified: flag,
  source: link,
};

const holiday = object({ date, names: list(text), movedFrom: date, daysOffInARow: whole }, ["movedFrom"]);

const businessDays = fromLocalizedWebTools(businessDaysTools);
const holidays = fromLocalizedWebTools(holidayTools);
const [sunat] = sunatTools("es");

export const calendarTools = [
  businessDays(
    "count_business_days",
    specFields(
      "business-days",
      "Count business days between two dates",
      object({ country, from: date, to: date, businessDays: whole, totalDays: whole, weekendDays: whole, ...skipped }),
    ),
  ),
  businessDays(
    "add_business_days",
    specFields(
      "business-days",
      "Find the date some business days away",
      object({ country, date, dateText: text, totalDays: whole, weekendDays: whole, ...skipped }),
    ),
  ),
  holidays(
    "list_public_holidays",
    specFields(
      "public-holidays",
      "List a country's public holidays",
      object({
        country,
        year: whole,
        holidays: list(holiday),
        optionalDaysOff: list(holiday),
        next: nullable(object({ date, names: list(text), daysLeft: whole })),
        source: link,
      }),
    ),
  ),
  fromWebTool(
    sunat,
    specFields(
      "sunat-due-dates",
      "List Peru's SUNAT monthly due dates",
      object({
        lastDigit: nullable(whole),
        goodTaxpayer: flag,
        year: whole,
        official: flag,
        source: link,
        next: nullable(object({ period: month, returnDue: date, registersDue: date, daysLeft: whole, registersDaysLeft: whole })),
        dueDates: list(object({ period: month, returnDue: date, registersDue: date })),
      }),
    ),
  ),
];
