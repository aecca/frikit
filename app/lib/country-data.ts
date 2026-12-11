import { type Lang, langs } from "./paths.ts";

type Parser<T> = (input: unknown, at: string) => T;

type Source = string | string[];

export type Entry<T> = {
  value: T;
  source: Source;
  checked: string | null;
  from?: string;
  until?: string;
  year?: number;
  note?: string;
};

function fail(at: string, problem: string): never {
  throw new Error(`${at}: ${problem}`);
}

function isRecord(input: unknown): input is Record<string, unknown> {
  return typeof input === "object" && input !== null && !Array.isArray(input);
}

const number: Parser<number> = (input, at) => (typeof input === "number" && Number.isFinite(input) ? input : fail(at, "expected a number"));

const integer: Parser<number> = (input, at) => (Number.isInteger(input) ? (input as number) : fail(at, "expected a whole number"));

const text: Parser<string> = (input, at) => (typeof input === "string" && input.trim() !== "" ? input : fail(at, "expected text"));

const flag: Parser<boolean> = (input, at) => (typeof input === "boolean" ? input : fail(at, "expected true or false"));

function oneOf<const T extends string>(options: readonly T[]): Parser<T> {
  return (input, at) => (options.includes(input as T) ? (input as T) : fail(at, `expected one of ${options.join(", ")}`));
}

function list<T>(item: Parser<T>, size: { min?: number; length?: number } = {}): Parser<T[]> {
  return (input, at) => {
    if (!Array.isArray(input)) fail(at, "expected a list");
    if (size.length !== undefined && input.length !== size.length) fail(at, `expected ${size.length} items`);
    if (input.length < (size.min ?? 0)) fail(at, `expected at least ${size.min} items`);
    return input.map((value, index) => item(value, `${at}[${index}]`));
  };
}

function nullable<T>(parser: Parser<T>): Parser<T | null> {
  return (input, at) => (input === null ? null : parser(input, at));
}

type Shape = Record<string, Parser<unknown>>;

type Parsed<S extends Shape> = { [K in keyof S]: S[K] extends Parser<infer T> ? T : never };

function object<R extends Shape, O extends Shape = Record<never, never>>(required: R, optional?: O): Parser<Parsed<R> & Partial<Parsed<O>>> {
  return (input, at) => {
    if (!isRecord(input)) fail(at, "expected an object");
    const parsed: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      const parse = Object.hasOwn(required, key) ? required[key] : optional && Object.hasOwn(optional, key) ? optional[key] : fail(`${at}.${key}`, "unknown field");
      parsed[key] = parse(value, `${at}.${key}`);
    }
    for (const key of Object.keys(required)) if (!Object.hasOwn(input, key)) fail(`${at}.${key}`, "missing");
    return parsed as Parsed<R> & Partial<Parsed<O>>;
  };
}

function record<T>(key: RegExp, item: Parser<T>): Parser<Record<string, T>> {
  return (input, at) => {
    if (!isRecord(input)) fail(at, "expected an object");
    return Object.fromEntries(Object.entries(input).map(([name, value]) => [key.test(name) ? name : fail(`${at}.${name}`, "unknown field"), item(value, `${at}.${name}`)]));
  };
}

function refined<T>(parser: Parser<T>, check: (value: T, at: string) => void): Parser<T> {
  return (input, at) => {
    const value = parser(input, at);
    check(value, at);
    return value;
  };
}

function realDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const day: Parser<string> = (input, at) => {
  const value = text(input, at);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match && realDate(Number(match[1]), Number(match[2]), Number(match[3])) ? value : fail(at, "expected a real date like 2026-12-31");
};

const monthDay: Parser<string> = (input, at) => {
  const value = text(input, at);
  const match = /^(\d{2})-(\d{2})$/.exec(value);
  return match && realDate(2000, Number(match[1]), Number(match[2])) ? value : fail(at, "expected a day of the year like 12-31");
};

const calendarDay: Parser<string> = (input, at) => (typeof input === "string" && input.length === 5 ? monthDay(input, at) : day(input, at));

function isHttps(value: string) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

const url: Parser<string> = (input, at) => {
  const value = text(input, at);
  return isHttps(value) ? value : fail(at, "expected an https link");
};

const source: Parser<Source> = (input, at) => (Array.isArray(input) ? list(url, { min: 1 })(input, at) : url(input, at));

const names = object(Object.fromEntries(langs.map((lang) => [lang, text])) as Record<Lang, Parser<string>>);

export function startOf(entry: Entry<unknown>) {
  return entry.from ?? (entry.year === undefined ? "" : `${entry.year}-01-01`);
}

function entries<T>(value: Parser<T>): Parser<Entry<T>[]> {
  const entry = object({ value, source, checked: nullable(day) }, { from: day, until: day, year: integer, note: text });
  return (input, at) =>
    list(entry, { min: 1 })(input, at).map((item, index) => {
      const here = `${at}[${index}]`;
      if (item.year !== undefined && (item.from !== undefined || item.until !== undefined)) fail(here, "use year or from and until, not both");
      if (item.from !== undefined && item.until !== undefined && item.from > item.until) fail(here, "from is after until");
      return item;
    });
}

function history<T>(value: Parser<T>): Parser<Entry<T>[]> {
  return refined(entries(value), (items, at) => {
    items.forEach((item, index) => {
      if (index > 0 && startOf(item) <= startOf(items[index - 1])) fail(`${at}[${index}]`, "entries must go from oldest to newest");
    });
  });
}

function hasYear<T>(item: Entry<T>): item is Entry<T> & { year: number } {
  return item.year !== undefined;
}

function yearly<T>(value: Parser<T>): Parser<(Entry<T> & { year: number })[]> {
  return (input, at) => {
    const items = history(value)(input, at);
    if (!items.every(hasYear)) fail(at, "every entry needs a year");
    return items;
  };
}

const weekdayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;

type Weekday = (typeof weekdayNames)[number];

const weekday = oneOf(weekdayNames);

const shifts = object({}, Object.fromEntries(weekdayNames.map((name) => [name, integer])) as Record<Weekday, Parser<number>>);

const dateKinds = ["date", "easter", "nthWeekday", "juneSolstice"] as const;

const holidayRule = refined(
  object(
    { name: names },
    {
      date: calendarDay,
      easter: integer,
      nthWeekday: object({ nth: integer, weekday, month: integer }),
      juneSolstice: object({ utcOffset: number }),
      onlyOn: list(weekday, { min: 1 }),
      every: integer,
      move: shifts,
      keepIfTaken: flag,
    },
  ),
  (rule, at) => {
    if (dateKinds.filter((kind) => rule[kind] !== undefined).length !== 1) fail(at, `use exactly one of ${dateKinds.join(", ")}`);
    if (rule.nthWeekday && (rule.nthWeekday.month < 1 || rule.nthWeekday.month > 12 || rule.nthWeekday.nth < 1 || rule.nthWeekday.nth > 4)) {
      fail(`${at}.nthWeekday`, "month goes from 1 to 12 and nth from 1 to 4");
    }
    if (rule.every !== undefined && rule.every < 2) fail(`${at}.every`, "expected 2 or more years");
    if (rule.keepIfTaken !== undefined && rule.move === undefined) fail(`${at}.keepIfTaken`, "needs move");
  },
);

export type HolidayRule = ReturnType<typeof holidayRule>;

const holidaysFile = refined(
  object(
    { calendar: entries(object({ firstYear: integer, lastYear: integer })), holidays: entries(holidayRule) },
    { optional: entries(holidayRule), moved: entries(object({ date: day, to: day })) },
  ),
  (file, at) => {
    if (file.calendar.length !== 1) fail(`${at}.calendar`, "expected one entry");
    if (file.calendar[0].value.firstYear > file.calendar[0].value.lastYear) fail(`${at}.calendar`, "firstYear is after lastYear");
    for (const [key, rules] of [["holidays", file.holidays], ["optional", file.optional ?? []]] as const) {
      rules.forEach((rule, index) => {
        if (rule.value.every !== undefined && rule.from === undefined) fail(`${at}.${key}[${index}]`, "every needs from");
      });
    }
  },
);

export type HolidayFile = ReturnType<typeof holidaysFile>;

const vatFile = object({ vat: history(object({ tax: text, rate: number, inPrice: flag })) });

function growingLimits(rows: readonly { upTo: number | null }[], at: string) {
  rows.forEach((row, index) => {
    if (row.upTo === null && index < rows.length - 1) fail(`${at}[${index}].upTo`, "only the last bracket can have no upper limit");
    if (index > 0 && row.upTo !== null && row.upTo <= (rows[index - 1].upTo ?? 0)) fail(`${at}[${index}].upTo`, "brackets must grow");
  });
}

const brackets = refined(list(object({ upTo: nullable(number), rate: number }), { min: 1 }), growingLimits);

const deductionTable = refined(list(object({ upTo: nullable(number), rate: number, deduction: number }), { min: 1 }), growingLimits);

const dueDays = object({ lastDigit: list(integer, { length: 10 }), goodTaxpayers: integer });

const smallBusiness = object({ benefitsShare: number, vacationDays: integer, dismissalDaysPerYear: integer, dismissalMaxDays: integer });

const amount = object({ value: number, unit: oneOf(["KB", "MB"]) });

const pair: Parser<[number, number]> = (input, at) => {
  const [first, second] = list(integer, { length: 2 })(input, at);
  return [first, second];
};

const procedure = object(
  { formats: list(text, { min: 1 }) },
  {
    perFile: amount,
    total: amount,
    files: integer,
    single: flag,
    separate: flag,
    zip: amount,
    photo: object(
      { ratio: pair, max: amount },
      { width: integer, height: integer, shortest: integer, longest: integer, min: amount, dpi: integer, compression: number },
    ),
    plainNames: flag,
  },
);

export type ProcedureRules = ReturnType<typeof procedure>;

const baseTaxTable = refined(list(object({ over: number, baseTax: number, rate: number }), { min: 1 }), (rows, at) => {
  if (rows[0].over !== 0) fail(`${at}[0].over`, "the first bracket starts at 0");
  rows.forEach((row, index) => {
    if (index > 0 && row.over <= rows[index - 1].over) fail(`${at}[${index}].over`, "brackets must grow");
  });
});

const payPeriod = object({ periodStart: monthDay, payBy: monthDay });

const years = refined(entries(integer), (items, at) => {
  items.forEach((item, index) => {
    if (index > 0 && item.value <= items[index - 1].value) fail(`${at}[${index}]`, "years must grow");
  });
});

const proceduresFile = record(/^[a-z]{2}-[a-z0-9-]+$/, entries(procedure));

export const dataFiles = {
  "ar/holidays.json": holidaysFile,
  "ar/income-tax.json": object({
    deductions: history(object({ nonTaxable: number, spouse: number, child: number, disabledChild: number, employeeSpecial: number })),
    brackets: history(brackets),
    withholding: history(object({ sacDivisor: integer, extraDeductionDivisor: integer })),
  }),
  "ar/labor.json": object({
    sac: history(object({ share: number, firstHalfDue: monthDay, secondHalfDue: monthDay })),
    vacations: history(
      object({
        scale: refined(list(object({ upTo: nullable(integer), days: integer }), { min: 1 }), growingLimits),
        minimumWorked: number,
        workedDaysPerDay: integer,
        payDivisor: integer,
      }),
    ),
    notice: history(object({ workerDays: integer, employer: refined(list(object({ upTo: nullable(integer), months: integer }), { min: 1 }), growingLimits) })),
    severance: history(object({ fractionMonths: integer, minimumMonths: integer, capFloor: number, variableMonths: integer })),
    probationMonths: history(integer),
    contributions: history(object({ pension: number, pami: number, health: number })),
    contributionBase: history(object({ minimum: number, maximum: number })),
  }),
  "ar/procedures.json": proceduresFile,
  "ar/vat.json": vatFile,
  "bo/vat.json": vatFile,
  "br/holidays.json": holidaysFile,
  "br/income-tax.json": object({
    monthlyWithholding: history(deductionTable),
    simplifiedDiscount: history(number),
    dependentDeduction: history(number),
    reduction: history(object({ fullUpTo: number, fullMax: number, partialUpTo: number, partialAmount: number, partialRate: number })),
  }),
  "br/labor.json": object({
    inss: history(brackets),
    fgts: history(object({ deposit: number, dismissalFine: number, agreementFine: number })),
    notice: history(object({ days: integer, extraDaysPerYear: integer, maxDays: integer, agreementShare: number })),
    vacations: history(
      object({
        bonus: pair,
        minDaysInMonth: integer,
        daysByAbsences: refined(list(object({ upTo: integer, days: integer }), { min: 1 }), growingLimits),
        abono: pair,
        abonoRequestDays: integer,
        payDaysBefore: integer,
      }),
    ),
    thirteenthSalary: history(
      object({
        minDaysInMonth: integer,
        payBy: monthDay,
        advanceShare: number,
        advanceBy: monthDay,
        advanceMinDaysInMonth: integer,
        vacationAdvanceMonth: integer,
      }),
    ),
  }),
  "br/procedures.json": proceduresFile,
  "cl/holidays.json": holidaysFile,
  "cl/income-tax.json": object({ utm: history(number), monthlyBrackets: history(brackets) }),
  "cl/labor.json": object({
    pension: history(object({ afp: number, commission: number })),
    health: history(number),
    unemploymentInsurance: history(number),
    minimumWage: history(number),
    gratification: history(object({ share: number, maxMinimumWages: number })),
    severancePay: history(object({ minYears: integer, daysPerYear: integer, fractionMonths: integer, maxDays: integer, capUf: number, noMaxHiredBefore: day })),
    notice: history(object({ days: integer, months: number })),
    dismissalSurcharge: history(object({ companyNeeds: number, contractEnd: number, misconduct: number, implausible: number })),
    vacation: history(object({ days: integer, southernDays: integer, progressiveAfterYears: integer, progressiveEveryYears: integer })),
    previousMonthUf: history(number),
  }),
  "cl/procedures.json": proceduresFile,
  "cl/vat.json": vatFile,
  "co/holidays.json": holidaysFile,
  "co/income-tax.json": object({
    uvt: yearly(number),
    exemptLaborIncome: history(number),
    monthlyWithholding: history(list(object({ overUvt: number, rate: number, plusUvt: number }), { min: 1 })),
  }),
  "co/labor.json": object({
    minimumWage: history(number),
    health: history(number),
    pension: history(number),
    solidarityFund: history(object({ fromMinimumWages: number, rate: number })),
    benefits: history(object({ servicePremiumMonths: number, severanceMonths: number, severanceInterest: number })),
    transportAllowance: history(object({ amount: number, upToMinimumWages: number })),
    vacationDays: history(integer),
    payDates: history(object({ firstPremiumBy: monthDay, secondPremiumBy: monthDay, severanceDepositBy: monthDay })),
    dismissal: history(object({ highFromMinimumWages: number, days: pair, highDays: pair })),
    earlierDismissal: history(object({ servedYears: integer, on: day, firstYearDays: integer, laterDays: list(pair, { min: 1 }) })),
    probationMonths: history(integer),
  }),
  "co/procedures.json": proceduresFile,
  "co/vat.json": vatFile,
  "cr/vat.json": vatFile,
  "do/vat.json": vatFile,
  "ec/holidays.json": holidaysFile,
  "ec/income-tax.json": object({
    brackets: yearly(baseTaxTable),
    personalExpenses: history(object({ rebate: number, basketsByDependents: list(integer, { min: 1 }), disabilityBaskets: integer })),
    basicBasket: yearly(number),
    withholding: history(object({ months: integer, firstMonth: integer })),
  }),
  "ec/labor.json": object({
    basicWage: history(number),
    thirteenthPay: history(payPeriod),
    fourteenthPay: history(object({ sierra: payPeriod, costa: payPeriod })),
    vacations: history(object({ days: integer, extraAfterYears: integer, maxExtraDays: integer, earningsShare: integer })),
    trialDays: history(integer),
    noticeDays: history(integer),
    desahucioBonus: history(number),
    dismissal: history(object({ minMonths: integer, minUpToYears: integer, maxMonths: integer, pensionFromYears: integer, pensionUntilYears: integer })),
    noNoticeDays: history(integer),
    reserveFund: history(object({ rate: number, afterMonths: integer })),
    iessPersonal: history(number),
  }),
  "ec/vat.json": vatFile,
  "es/vat.json": vatFile,
  "gb/credit-cards.json": object({ minimumPayment: history(object({ balanceShare: number, floor: number })) }),
  "gt/vat.json": vatFile,
  "hn/vat.json": vatFile,
  "mx/credit-cards.json": object({ minimumPayment: history(object({ balanceShare: number, limitShare: number })) }),
  "mx/holidays.json": holidaysFile,
  "mx/income-tax.json": object({
    vacationBonusExemption: history(number),
    monthlyWithholding: history(list(object({ lowerLimit: number, fixedFee: number, rate: number }), { min: 1 })),
    yearEndBonusExemption: history(integer),
  }),
  "mx/labor.json": object({
    minimumWage: history(object({ general: number, border: number })),
    vacations: history(object({ firstYear: integer, yearlyIncrease: integer, upTo: integer, laterIncrease: integer, every: integer })),
    vacationBonus: history(number),
    yearEndBonus: history(integer),
    yearEndBonusPayBefore: history(monthDay),
    dailyWageDivisor: history(integer),
    seniorityPremium: history(object({ daysPerYear: integer, maxMinimumWages: number, resignationYears: integer })),
    dismissal: history(object({ months: integer, daysPerYear: integer })),
    imss: history(object({ workerRate: number, aboveThresholdRate: number, thresholdUma: number, capUma: number })),
    uma: history(object({ daily: number, monthly: number })),
  }),
  "mx/procedures.json": proceduresFile,
  "mx/vat.json": vatFile,
  "ni/vat.json": vatFile,
  "pa/vat.json": vatFile,
  "pe/credit-cards.json": object({ minimumPayment: history(object({ floor: number, comparisonFactor: number, yearDays: integer })) }),
  "pe/holidays.json": holidaysFile,
  "pe/income-tax.json": object({
    uit: yearly(number),
    employmentDeduction: history(number),
    employmentBrackets: history(brackets),
    feeWithholding: history(object({ rate: number, above: number })),
    feeSuspensionLimit: yearly(number),
  }),
  "pe/labor.json": object({
    minimumWage: history(number),
    familyAllowance: history(number),
    gratification: history(object({ julyPayBy: monthDay, decemberPayBy: monthDay })),
    gratificationBonus: history(object({ essalud: number, eps: number })),
    cts: history(object({ mayDepositBy: monthDay, novemberDepositBy: monthDay })),
    vacationDays: history(integer),
    probationMonths: history(integer),
    dismissal: history(object({ paysPerYear: number, maxPays: number })),
    smallCompany: history(smallBusiness),
    microCompany: history(smallBusiness),
    pension: history(object({ onp: number, afp: number })),
    afpInsurancePremium: history(number),
  }),
  "pe/procedures.json": proceduresFile,
  "pe/tax-calendar.json": object({ declaration: history(dueDays), registers: history(dueDays), published: years }),
  "pe/vat.json": vatFile,
  "pt/vat.json": vatFile,
  "py/vat.json": vatFile,
  "sv/vat.json": vatFile,
  "us/credit-cards.json": object({ minimumPayment: history(object({ balanceShare: number, floor: number })) }),
  "us/procedures.json": proceduresFile,
  "uy/holidays.json": holidaysFile,
  "uy/income-tax.json": object({
    bpc: yearly(number),
    monthlyBrackets: history(brackets),
    increase: history(object({ limitBpc: number, rate: number })),
    deductionRate: history(object({ limitBpc: number, upTo: number, above: number })),
    childDeduction: history(object({ child: number, disabledChild: number })),
  }),
  "uy/labor.json": object({
    aguinaldo: history(object({ divisor: integer, juneFrom: monthDay, decemberFrom: monthDay })),
    aguinaldoPayBy: yearly(object({ june: monthDay, december: monthDay })),
    leave: history(object({ days: integer, extraFromYears: integer, extraEveryYears: integer, monthDays: integer })),
    dayWorker: history(object({ leaveYearDays: integer, weeksPerMonth: number })),
    vacationPay: history(number),
    dismissal: history(object({ monthsPerYear: integer, maxMonths: integer, averageMonths: integer })),
    dayWorkerDismissal: history(object({ fullYearDays: integer, monthDays: integer, partialDays: integer, partialPer: integer, minDays: integer })),
    domesticDismissal: history(integer),
    illnessDismissal: history(number),
    accidentDismissal: history(number),
    pregnancyDismissal: history(number),
    harassmentDismissal: history(number),
    pension: history(number),
    pensionCap: history(number),
    fonasa: history(object({ limitBpc: number, upTo: number, above: number, aboveWithChildren: number, spouse: number })),
    frl: history(number),
  }),
  "uy/vat.json": vatFile,
  "ve/vat.json": vatFile,
} satisfies Record<string, Parser<unknown>>;

export type DataPath = keyof typeof dataFiles;

type DataOf<P extends DataPath> = ReturnType<(typeof dataFiles)[P]>;

export function isDataPath(path: string): path is DataPath {
  return Object.hasOwn(dataFiles, path);
}

export function readData<P extends DataPath>(path: P, json: unknown): DataOf<P> {
  return dataFiles[path](json, `data/${path}`) as DataOf<P>;
}

export function inForce<E extends Entry<unknown>>(items: readonly E[], date: string): E {
  return items.reduce((found, item) => (startOf(item) <= date ? item : found), items[0]);
}

export function today() {
  return new Date().toISOString().slice(0, 10);
}

export function currentValue<T>(items: readonly Entry<T>[]) {
  return inForce(items, today()).value;
}

export function sourcesOf(entry: Entry<unknown>): string[] {
  return typeof entry.source === "string" ? [entry.source] : entry.source;
}

export function decimal(value: number) {
  return Number(value.toPrecision(15));
}

export function fraction(percent: number) {
  return decimal(percent / 100);
}
