import { useId, useMemo, useState } from "react";
import { ExternalLink } from "~/components/external-link";
import { LinkButton } from "~/components/link-button";
import { NumberField } from "~/components/number-field";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { useMessages } from "~/i18n/context";
import { useBrowserValue, useLanguagesValue } from "~/lib/browser";
import { withVisitorRegion } from "~/lib/country";
import { useLinkState } from "~/lib/link-state";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { dataFileUrl } from "~/lib/project";
import { addMonths, dayOf, isoDate, parseIsoDate, utcDate, yearOf } from "./calendar";
import { directions, linkFields, linkValues, type Mode, modes, starting } from "./link";
import {
  addBusinessDays,
  calendars,
  type Country,
  countBetween,
  countries,
  countryFromLanguages,
  type Direction,
  fallbackCountry,
  hasOptionalDays,
  isVerified,
  maxCount,
  type Options,
  readCount,
  readDate,
  type Skipped,
  verifiedYears,
  yearRange,
} from "./logic";

type Field = "from" | "to" | "start" | "count";

type Problem = "dates" | "date" | "years" | "count" | "wholeCount";

const errors = new Set<Problem>(["years", "wholeCount"]);

const listLimit = 100;

type Counted = { total: number; weekend: number; skipped: Skipped[] };

type Outcome =
  | { kind: "waiting" }
  | { kind: "problem"; problem: Problem; fields: Field[] }
  | (Counted & { kind: "between"; from: number; to: number; businessDays: number })
  | (Counted & { kind: "add"; start: number; count: number; day: number });

type Tally = { total: number; business: number; weekend: number; holidays: number; optional: number };

type OptionalCopy = { label: string; hint: string };

export type Texts = {
  country: string;
  nationalOnly: (country: Country, name: string) => string;
  mode: string;
  modes: Record<Mode, string>;
  from: string;
  to: string;
  start: string;
  count: string;
  direction: string;
  directions: Record<Direction, string>;
  saturdays: string;
  optional: Partial<Record<Country, OptionalCopy>>;
  unit: (n: number) => string;
  range: (from: string, to: string) => string;
  sameDay: (day: string) => string;
  added: (count: string, n: number, direction: Direction, start: string) => string;
  tally: {
    total: (total: string, parts: string) => string;
    all: (total: string) => string;
    business: (n: number, shown: string) => string;
    weekend: (n: number, shown: string) => string;
    sundays: (n: number, shown: string) => string;
    holidays: (n: number, shown: string) => string;
    optional: (n: number, shown: string) => string;
  };
  single: { weekend: string; sunday: string; holiday: string; optional: string };
  skipped: (withOptional: boolean) => string;
  moved: (from: string) => string;
  more: (count: string) => string;
  problems: Record<Exclude<Problem, "years" | "wholeCount">, string> & {
    years: (min: number, max: number) => string;
    wholeCount: (max: string) => string;
  };
  verified: (years: string) => string;
  unverified: (years: string) => string;
  source: string;
  data: string;
};

function localToday() {
  const now = new Date();
  return isoDate(dayOf(now.getFullYear(), now.getMonth() + 1, now.getDate()));
}

type Settings = {
  ready: boolean;
  mode: Mode;
  country: Country;
  from: string;
  to: string;
  start: string;
  count: string;
  direction: Direction;
  options: Options;
  locale: string;
};

function calculate(input: Settings): Outcome {
  if (!input.ready) return { kind: "waiting" };
  if (input.mode === "between") {
    const from = readDate(input.from);
    const to = readDate(input.to);
    if (from === "invalid" || to === "invalid") {
      const fields: Field[] = [];
      if (from === "invalid") fields.push("from");
      if (to === "invalid") fields.push("to");
      return { kind: "problem", problem: "years", fields };
    }
    if (from === "empty" || to === "empty") return { kind: "problem", problem: "dates", fields: [] };
    return { kind: "between", ...countBetween(input.country, from, to, input.options) };
  }
  const start = readDate(input.start);
  if (start === "invalid") return { kind: "problem", problem: "years", fields: ["start"] };
  if (start === "empty") return { kind: "problem", problem: "date", fields: [] };
  const count = readCount(input.count, input.locale);
  if (count === "invalid") return { kind: "problem", problem: "wholeCount", fields: ["count"] };
  if (count === "empty") return { kind: "problem", problem: "count", fields: [] };
  return { kind: "add", start, count, ...addBusinessDays(input.country, start, count, input.direction, input.options) };
}

function tallyOf(outcome: Extract<Outcome, { kind: "between" | "add" }>): Tally {
  const holidays = outcome.skipped.filter((entry) => entry.kind === "holiday").length;
  return {
    total: outcome.total,
    business: outcome.kind === "between" ? outcome.businessDays : outcome.count,
    weekend: outcome.weekend,
    holidays,
    optional: outcome.skipped.length - holidays,
  };
}

function describeTally(t: Texts, tally: Tally, saturdays: boolean, show: (value: number) => string, list: Intl.ListFormat) {
  if (tally.total === 1) {
    if (tally.weekend) return saturdays ? t.single.sunday : t.single.weekend;
    if (tally.holidays) return t.single.holiday;
    if (tally.optional) return t.single.optional;
    return null;
  }
  if (tally.business === tally.total) return t.tally.all(show(tally.total));
  const parts: string[] = [];
  if (tally.business) parts.push(t.tally.business(tally.business, show(tally.business)));
  if (tally.weekend) {
    const describe = saturdays ? t.tally.sundays : t.tally.weekend;
    parts.push(describe(tally.weekend, show(tally.weekend)));
  }
  if (tally.holidays) parts.push(t.tally.holidays(tally.holidays, show(tally.holidays)));
  if (tally.optional) parts.push(t.tally.optional(tally.optional, show(tally.optional)));
  return t.tally.total(show(tally.total), list.format(parts));
}

function tallyText(t: Texts, outcome: Outcome, saturdays: boolean, show: (value: number) => string, list: Intl.ListFormat) {
  if (outcome.kind !== "between" && outcome.kind !== "add") return null;
  return describeTally(t, tallyOf(outcome), saturdays, show, list);
}

function spanOf(outcome: Outcome): [number, number] | null {
  if (outcome.kind === "between") return [outcome.from, outcome.to];
  if (outcome.kind === "add") return [Math.min(outcome.start, outcome.day), Math.max(outcome.start, outcome.day)];
  return null;
}

function defaultDates(today: string | null) {
  const day = today === null ? null : parseIsoDate(today);
  return { from: today ?? "", to: day === null ? "" : isoDate(addMonths(day, 1)), start: today ?? "" };
}

function formatsFor(locale: string) {
  const dates = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options });
  return {
    full: dates({ weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    date: dates({ day: "numeric", month: "long", year: "numeric" }),
    dayMonth: dates({ day: "numeric", month: "long" }),
    short: dates({ weekday: "short", day: "numeric", month: "short" }),
    shortWithYear: dates({ weekday: "short", day: "numeric", month: "short", year: "numeric" }),
    list: new Intl.ListFormat(locale, { type: "conjunction" }),
  };
}

type Formats = ReturnType<typeof formatsFor>;

function DateField({
  id,
  label,
  value,
  invalid,
  describedBy,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  invalid: boolean;
  describedBy: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid min-w-0 gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="date"
        min={`${yearRange.min}-01-01`}
        max={`${yearRange.max}-12-31`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? describedBy : undefined}
        className="tabular-nums"
      />
    </div>
  );
}

function Summary({
  id,
  mode,
  outcome,
  direction,
  saturdays,
  locale,
  format,
}: {
  id: string;
  mode: Mode;
  outcome: Outcome;
  direction: Direction;
  saturdays: boolean;
  locale: string;
  format: Formats;
}) {
  const t = useMessages().tools["business-days"].ui;
  const show = (value: number) => formatNumber(value, locale);
  const dateText = (day: number) => format.date.format(utcDate(day));
  const problemId = `${id}-problem`;
  const tally = tallyText(t, outcome, saturdays, show, format.list);

  function problemText(problem: Problem) {
    if (problem === "years") return t.problems.years(yearRange.min, yearRange.max);
    if (problem === "wholeCount") return t.problems.wholeCount(show(maxCount));
    return t.problems[problem];
  }

  function capitalized(text: string) {
    return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
  }

  return (
    <output
      htmlFor={mode === "between" ? `${id}-from ${id}-to` : `${id}-start ${id}-count`}
      aria-live="polite"
      className="grid gap-2"
    >
      {outcome.kind === "between" ? (
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-4xl font-semibold tracking-tight tabular-nums">{show(outcome.businessDays)}</span>
          <span className="text-lg font-medium">{t.unit(outcome.businessDays)}</span>
        </span>
      ) : outcome.kind === "add" ? (
        <span className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          {capitalized(format.full.format(utcDate(outcome.day)))}
        </span>
      ) : (
        <span className="text-4xl font-semibold tracking-tight text-muted-foreground/60">—</span>
      )}
      {outcome.kind === "between" && (
        <span className="text-pretty">
          {outcome.from === outcome.to
            ? t.sameDay(dateText(outcome.from))
            : t.range(dateText(outcome.from), dateText(outcome.to))}
        </span>
      )}
      {outcome.kind === "add" && (
        <span className="text-pretty">
          {t.added(show(outcome.count), outcome.count, direction, dateText(outcome.start))}
        </span>
      )}
      {tally && <span className="text-pretty text-muted-foreground">{tally}</span>}
      {outcome.kind === "problem" && (
        <span
          id={problemId}
          className={errors.has(outcome.problem) ? "text-pretty text-destructive" : "text-pretty text-muted-foreground"}
        >
          {problemText(outcome.problem)}
        </span>
      )}
    </output>
  );
}

function SkippedDays({
  id,
  outcome,
  lang,
  locale,
  format,
}: {
  id: string;
  outcome: Outcome;
  lang: Lang;
  locale: string;
  format: Formats;
}) {
  const t = useMessages().tools["business-days"].ui;
  const skipped = outcome.kind === "between" || outcome.kind === "add" ? outcome.skipped : [];
  const listed = skipped.slice(0, listLimit);
  if (listed.length === 0) return null;
  const hidden = skipped.length - listed.length;
  const span = spanOf(outcome);
  const spansYears = span !== null && yearOf(span[0]) !== yearOf(span[1]);
  const listedDate = (day: number) => (spansYears ? format.shortWithYear : format.short).format(utcDate(day));

  return (
    <div className="mt-6 border-t pt-5">
      <h2 id={`${id}-skipped`} className="text-sm font-medium">
        {t.skipped(listed.some((entry) => entry.kind === "optional"))}
      </h2>
      <ul aria-labelledby={`${id}-skipped`} className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm">
        {listed.map((entry) => (
          <li key={entry.day} className="col-span-full grid grid-cols-subgrid">
            <span className="text-muted-foreground tabular-nums">{listedDate(entry.day)}</span>
            <span className="grid gap-1">
              {entry.holidays.map((holiday) => (
                <span key={holiday.name[lang]}>
                  {holiday.name[lang]}
                  {holiday.movedFrom !== undefined && (
                    <span className="block text-muted-foreground">
                      {t.moved(format.dayMonth.format(utcDate(holiday.movedFrom)))}
                    </span>
                  )}
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
      {hidden > 0 && <p className="mt-3 text-sm text-muted-foreground">{t.more(formatNumber(hidden, locale))}</p>}
    </div>
  );
}

function Notes({ country, outcome, format }: { country: Country; outcome: Outcome; format: Formats }) {
  const { ui: t, countries: names } = useMessages().tools["business-days"];
  const span = spanOf(outcome);
  const verified = span === null || isVerified(country, span[0], span[1]);
  const years = format.list.format(verifiedYears(country).map(String));
  return (
    <div className="grid gap-1.5 text-sm text-pretty text-muted-foreground">
      <p>{t.nationalOnly(country, names[country])}</p>
      <p aria-live="polite" className={verified ? undefined : "text-foreground"}>
        {verified ? t.verified(years) : t.unverified(years)}
      </p>
      <p className="flex flex-wrap gap-x-4 gap-y-1">
        <ExternalLink href={calendars[country].source}>{t.source}</ExternalLink>
        <ExternalLink href={dataFileUrl(`${country}/holidays.json`)}>{t.data}</ExternalLink>
      </p>
    </div>
  );
}

export default function BusinessDaysCalculator({ lang }: { lang: Lang }) {
  const { ui: t, countries: names } = useMessages().tools["business-days"];
  const id = useId();
  const locale = useNumberLocale(lang);
  const today = useBrowserValue<string | null>(localToday, null);
  const detected = useLanguagesValue((languages) => countryFromLanguages(withVisitorRegion(languages), lang), fallbackCountry(lang));
  const [chosen, setChosen] = useState<Country | null>(null);
  const [mode, setMode] = useState<Mode>(starting.mode);
  const [fromText, setFromText] = useState<string | null>(null);
  const [toText, setToText] = useState<string | null>(null);
  const [startText, setStartText] = useState<string | null>(null);
  const [countText, setCountText] = useState(starting.count);
  const [direction, setDirection] = useState<Direction>(starting.direction);
  const [saturdays, setSaturdays] = useState(starting.saturdays);
  const [optional, setOptional] = useState(starting.optional);

  const country = chosen ?? detected;
  const optionalCopy = hasOptionalDays(country) ? t.optional[country] : undefined;
  const skipOptional = optional && optionalCopy !== undefined;
  const initial = defaultDates(today);
  const from = fromText ?? initial.from;
  const to = toText ?? initial.to;
  const start = startText ?? initial.start;
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues({ country, mode, from, to, start, count: countText, direction, saturdays, optional }),
    defaults: linkValues({ ...starting, ...initial, country: detected }),
    apply: (found) => {
      setChosen(found.country ?? null);
      setMode(found.mode ?? starting.mode);
      setFromText(found.from ?? null);
      setToText(found.to ?? null);
      setStartText(found.start ?? null);
      setCountText(found.count ?? starting.count);
      setDirection(found.direction ?? starting.direction);
      setSaturdays(found.saturdays ?? starting.saturdays);
      setOptional(found.optional ?? starting.optional);
    },
  });

  const outcome = useMemo(
    () =>
      calculate({
        ready: today !== null,
        mode,
        country,
        from,
        to,
        start,
        count: countText,
        direction,
        options: { saturdays, optional: skipOptional },
        locale,
      }),
    [today, mode, country, from, to, start, countText, direction, saturdays, skipOptional, locale],
  );

  const format = useMemo(() => formatsFor(locale), [locale]);

  const countryItems = useMemo(
    () =>
      countries
        .map((value) => ({ value, label: names[value] }))
        .sort((a, b) => a.label.localeCompare(b.label, lang)),
    [lang, names],
  );

  const problemId = `${id}-problem`;
  const invalid = (field: Field) => outcome.kind === "problem" && outcome.fields.includes(field);

  function chooseCountry(next: Country) {
    setChosen(next);
    setOptional(false);
  }

  return (
    <div className="grid gap-10 md:grid-cols-2 md:gap-12">
      <div className="grid content-start gap-8">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-country`}>{t.country}</Label>
          <Select items={countryItems} value={country} onValueChange={(next) => next && chooseCountry(next)}>
            <SelectTrigger id={`${id}-country`} className="w-full sm:w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {countryItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Tabs value={mode} onValueChange={(value) => setMode(modes.find((option) => option === value) ?? "between")}>
          <TabsList variant="line" aria-label={t.mode} className="-ml-1.5">
            {modes.map((value) => (
              <TabsTrigger key={value} value={value} className="px-2 text-[15px]">
                {t.modes[value]}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="between" className="pt-5">
            <div className="grid grid-cols-2 gap-4">
              <DateField
                id={`${id}-from`}
                label={t.from}
                value={from}
                invalid={invalid("from")}
                describedBy={problemId}
                onChange={setFromText}
              />
              <DateField
                id={`${id}-to`}
                label={t.to}
                value={to}
                invalid={invalid("to")}
                describedBy={problemId}
                onChange={setToText}
              />
            </div>
          </TabsContent>
          <TabsContent value="add" className="grid gap-5 pt-5">
            <div className="grid grid-cols-2 gap-4">
              <DateField
                id={`${id}-start`}
                label={t.start}
                value={start}
                invalid={invalid("start")}
                describedBy={problemId}
                onChange={setStartText}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`${id}-count`}>{t.count}</Label>
              <div className="flex flex-wrap items-center gap-3">
                <NumberField
                  id={`${id}-count`}
                  inputMode="numeric"
                  value={countText}
                  onChange={setCountText}
                  aria-invalid={invalid("count") || undefined}
                  aria-describedby={invalid("count") ? problemId : undefined}
                  className="w-24"
                />
                <SegmentedControl
                  aria-label={t.direction}
                  value={direction}
                  onValueChange={setDirection}
                  options={directions.map((value) => ({ value, label: t.directions[value] }))}
                />
              </div>
            </div>
          </TabsContent>
        </Tabs>
        <div className="grid gap-4">
          <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
            <Checkbox
              className="mt-0.5"
              checked={saturdays}
              onCheckedChange={(checked) => setSaturdays(checked === true)}
            />
            {t.saturdays}
          </Label>
          {optionalCopy && (
            <div className="grid gap-1">
              <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
                <Checkbox
                  className="mt-0.5"
                  checked={optional}
                  onCheckedChange={(checked) => setOptional(checked === true)}
                  aria-describedby={`${id}-optional`}
                />
                {optionalCopy.label}
              </Label>
              <p id={`${id}-optional`} className="pl-6 text-sm text-pretty text-muted-foreground">
                {optionalCopy.hint}
              </p>
            </div>
          )}
        </div>
      </div>
      <div className="grid content-start gap-4">
        <div className="rounded-xl border bg-card p-5 sm:p-6">
          <Summary
            id={id}
            mode={mode}
            outcome={outcome}
            direction={direction}
            saturdays={saturdays}
            locale={locale}
            format={format}
          />
          <div className="mt-5 flex flex-wrap gap-2">
            <LinkButton link={link} />
          </div>
          <SkippedDays id={id} outcome={outcome} lang={lang} locale={locale} format={format} />
        </div>
        <Notes country={country} outcome={outcome} format={format} />
      </div>
    </div>
  );
}
