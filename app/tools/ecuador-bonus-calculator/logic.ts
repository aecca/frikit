import { type Bonus, basicWageOn, basicWageSegments, bonusPeriod, cents, type PayPeriod, type Region, upcomingYear } from "~/lib/ecuador-labor";
import { calendarTime, type Span } from "../settlement-calculator/logic";

export type Mode = "accumulated" | "monthly";

export const modes: readonly Mode[] = ["accumulated", "monthly"];

export type BonusInput = {
  bonus: Bonus;
  region: Region;
  year: number;
  mode: Mode;
  start: string | null;
  end: string | null;
  pay: number;
};

export function portion(perYear: number, span: Span) {
  return cents((perYear / 12) * span.months + (perYear / 360) * span.days);
}

export function paymentOptions(bonus: Bonus, region: Region, today: string): PayPeriod[] {
  const year = upcomingYear(bonus, region, today);
  return [bonusPeriod(bonus, region, year - 1), bonusPeriod(bonus, region, year)];
}

export function calculateBonus(input: BonusInput) {
  const period = bonusPeriod(input.bonus, input.region, input.year);
  const from = input.start !== null && input.start > period.from ? input.start : period.from;
  const to = input.end !== null && input.end < period.to ? input.end : period.to;
  const worked = from <= to;
  const time: Span = worked ? calendarTime(from, to) : { months: 0, days: 0 };
  const leaves = worked && input.end !== null && input.end < period.to;
  const paidOn = leaves ? to : period.payBy;
  const wage = input.bonus === "fourteenth" ? basicWageOn(paidOn) : null;
  const perYear = wage ?? input.pay;
  const amount = worked ? portion(perYear, time) : 0;
  const segments = !worked ? [] : input.bonus === "fourteenth" ? basicWageSegments(from, to) : [{ from, to, wage: perYear }];
  const parts = segments.map((segment) => {
    const span = calendarTime(segment.from, segment.to);
    return { from: segment.from, to: segment.to, time: span, perMonth: cents(segment.wage / 12), amount: portion(segment.wage, span) };
  });
  const monthlyTotal = cents(parts.reduce((sum, part) => sum + part.amount, 0));
  return {
    period,
    from,
    to,
    worked,
    time,
    leaves,
    paidOn,
    wage,
    accumulated: amount,
    parts,
    total: input.mode === "monthly" ? monthlyTotal : amount,
  };
}
