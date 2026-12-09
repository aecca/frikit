import { dayOf, isoDate, parseIsoDate } from "~/tools/business-days/calendar";

const largestAmount = 1e9;

type InputProblem = { error: string };

export function localDay() {
  const now = new Date();
  return dayOf(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function localToday() {
  return isoDate(localDay());
}

export function nextYear() {
  return new Date().getFullYear() + 1;
}

function orLeaveOut(optional: boolean) {
  return optional ? ", or leave it out" : "";
}

export function inputReader(input: Record<string, unknown>) {
  let problem: InputProblem | undefined;

  function fail<Value>(message: string, placeholder: Value) {
    problem ??= { error: message };
    return placeholder;
  }

  function isAmount(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value) && value >= 0 && value < largestAmount;
  }

  return {
    problem: () => problem,
    fail,
    amount(name: string, example: number, fallback?: number) {
      const value = input[name];
      if (value === undefined && fallback !== undefined) return fallback;
      if (isAmount(value)) return value;
      return fail(`Send ${name} as a number from 0 to under 1,000,000,000, like ${example}${orLeaveOut(fallback !== undefined)}.`, 0);
    },
    optionalAmount(name: string, example: number) {
      const value = input[name];
      if (value === undefined) return null;
      if (isAmount(value)) return value;
      return fail(`Send ${name} as a number from 0 to under 1,000,000,000, like ${example}, or leave it out.`, null);
    },
    days(name: string) {
      const value = input[name];
      if (value === undefined) return 0;
      if (isAmount(value) && Number.isInteger(value)) return value;
      return fail(`Send ${name} as a whole number of days, 0 or more, or leave it out.`, 0);
    },
    whole(name: string, min: number, max: number, fallback?: number) {
      const value = input[name];
      if (value === undefined && fallback !== undefined) return fallback;
      if (typeof value === "number" && Number.isInteger(value) && value >= min && value <= max) return value;
      return fail(`Send ${name} as a whole number from ${min} to ${max}${orLeaveOut(fallback !== undefined)}.`, min);
    },
    flag(name: string) {
      const value = input[name];
      if (value === undefined) return false;
      if (typeof value === "boolean") return value;
      return fail(`Set ${name} to true or false, or leave it out.`, false);
    },
    choice<Option extends string | number>(name: string, options: readonly Option[], fallback?: Option) {
      const value = input[name];
      if (value === undefined && fallback !== undefined) return fallback;
      const found = options.find((option) => option === value);
      if (found !== undefined) return found;
      return fail(`Set ${name} to one of ${options.join(", ")}${orLeaveOut(fallback !== undefined)}.`, options[0]);
    },
    optionalChoice<Option extends string | number>(name: string, options: readonly Option[]) {
      const value = input[name];
      if (value === undefined) return null;
      const found = options.find((option) => option === value);
      if (found !== undefined) return found;
      return fail(`Set ${name} to one of ${options.join(", ")}, or leave it out.`, null);
    },
    date(name: string, fallback?: string) {
      const value = input[name];
      if (value === undefined && fallback !== undefined) return fallback;
      if (typeof value === "string" && parseIsoDate(value) !== null) return value;
      return fail(`Send ${name} as a real date written YYYY-MM-DD, like 2026-12-31${orLeaveOut(fallback !== undefined)}.`, localToday());
    },
    optionalDate(name: string) {
      const value = input[name];
      if (value === undefined) return null;
      if (typeof value === "string" && parseIsoDate(value) !== null) return value;
      return fail(`Send ${name} as a real date written YYYY-MM-DD, like 2026-12-31, or leave it out.`, null);
    },
  };
}

export type InputReader = ReturnType<typeof inputReader>;
