import { useId, useMemo, useState } from "react";
import { ExternalLink } from "~/components/external-link";
import { NumberField } from "~/components/number-field";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { useBrowserValue, useLanguagesValue } from "~/lib/browser";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { addMonths, dayOf, isoDate, parseIsoDate, utcDate, yearOf } from "./calendar";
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

const modes = ["between", "add"] as const;

type Mode = (typeof modes)[number];

const directions: readonly Direction[] = ["after", "before"];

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

type Texts = {
  country: string;
  nationalOnly: (country: Country) => string;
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
};

const countryNames: Record<Lang, Record<Country, string>> = {
  es: { ar: "Argentina", br: "Brasil", cl: "Chile", co: "Colombia", ec: "Ecuador", mx: "México", pe: "Perú" },
  pt: { ar: "Argentina", br: "Brasil", cl: "Chile", co: "Colômbia", ec: "Equador", mx: "México", pe: "Peru" },
  en: { ar: "Argentina", br: "Brazil", cl: "Chile", co: "Colombia", ec: "Ecuador", mx: "Mexico", pe: "Peru" },
};

const ofCountry: Record<Country, string> = {
  ar: "da Argentina",
  br: "do Brasil",
  cl: "do Chile",
  co: "da Colômbia",
  ec: "do Equador",
  mx: "do México",
  pe: "do Peru",
};

const texts: Record<Lang, Texts> = {
  es: {
    country: "País",
    nationalOnly: (country) =>
      `Solo incluye los feriados nacionales de ${countryNames.es[country]}, no los regionales ni los locales.`,
    mode: "Qué calcular",
    modes: { between: "Entre dos fechas", add: "Sumar días hábiles" },
    from: "Desde",
    to: "Hasta",
    start: "Contar desde",
    count: "Días hábiles",
    direction: "Antes o después de la fecha",
    directions: { after: "Después", before: "Antes" },
    saturdays: "Contar los sábados como días hábiles",
    optional: {
      pe: {
        label: "Saltar también los días no laborables",
        hint: "Son días libres del sector público. En el sector privado, decide cada empleador.",
      },
      ar: {
        label: "Saltar también los días no laborables",
        hint: "Jueves Santo y los días con fines turísticos. En el sector privado, decide cada empleador.",
      },
      br: {
        label: "Saltar también Carnaval y Corpus Christi",
        hint: "Son días libres del Gobierno federal, pero no feriados nacionales.",
      },
    },
    unit: (n) => (n === 1 ? "día hábil" : "días hábiles"),
    range: (from, to) => `Del ${from} al ${to}, contando ambas fechas.`,
    sameDay: (day) => `Solo el ${day}.`,
    added: (count, n, direction, start) =>
      `${count} ${n === 1 ? "día hábil" : "días hábiles"} ${direction === "after" ? "después" : "antes"} del ${start}, sin contar ese día.`,
    tally: {
      total: (total, parts) => `${total} días en total: ${parts}.`,
      all: (total) => `${total} días en total, todos hábiles.`,
      business: (n, shown) => `${shown} ${n === 1 ? "hábil" : "hábiles"}`,
      weekend: (_, shown) => `${shown} de fin de semana`,
      sundays: (n, shown) => `${shown} ${n === 1 ? "domingo" : "domingos"}`,
      holidays: (n, shown) => `${shown} ${n === 1 ? "feriado" : "feriados"}`,
      optional: (n, shown) => `${shown} ${n === 1 ? "día no laborable" : "días no laborables"}`,
    },
    single: {
      weekend: "Ese día cae en fin de semana.",
      sunday: "Ese día es domingo.",
      holiday: "Ese día es feriado.",
      optional: "Ese día es no laborable.",
    },
    skipped: (withOptional) => (withOptional ? "Feriados y días no laborables descontados" : "Feriados descontados"),
    moved: (from) => `Trasladado del ${from}`,
    more: (count) => `Y ${count} más.`,
    problems: {
      dates: "Elige las dos fechas.",
      date: "Elige una fecha.",
      years: (min, max) => `Usa fechas entre ${min} y ${max}.`,
      count: "Escribe cuántos días hábiles quieres contar.",
      wholeCount: (max) => `Escribe un número entero entre 1 y ${max}.`,
    },
    verified: (years) => `Feriados revisados con fuentes oficiales para ${years}.`,
    unverified: (years) =>
      `Solo revisamos ${years} con fuentes oficiales. Para otros años se aplican las reglas de la ley, y puede faltar algún feriado fijado por decreto.`,
    source: "Ver la fuente oficial",
  },
  pt: {
    country: "País",
    nationalOnly: (country) => `Inclui só os feriados nacionais ${ofCountry[country]}, não os regionais nem os locais.`,
    mode: "O que calcular",
    modes: { between: "Entre duas datas", add: "Somar dias úteis" },
    from: "De",
    to: "Até",
    start: "Contar a partir de",
    count: "Dias úteis",
    direction: "Antes ou depois da data",
    directions: { after: "Depois", before: "Antes" },
    saturdays: "Contar os sábados como dias úteis",
    optional: {
      pe: {
        label: "Pular também os pontos facultativos",
        hint: "São folgas do setor público. No setor privado, cada empregador decide.",
      },
      ar: {
        label: "Pular também os pontos facultativos",
        hint: "Quinta-feira Santa e os dias com fins turísticos. No setor privado, cada empregador decide.",
      },
      br: {
        label: "Pular também o Carnaval e o Corpus Christi",
        hint: "São pontos facultativos do governo federal, não feriados nacionais.",
      },
    },
    unit: (n) => (n === 1 ? "dia útil" : "dias úteis"),
    range: (from, to) => `De ${from} a ${to}, contando as duas datas.`,
    sameDay: (day) => `Só o dia ${day}.`,
    added: (count, n, direction, start) =>
      `${count} ${n === 1 ? "dia útil" : "dias úteis"} ${direction === "after" ? "depois" : "antes"} de ${start}, sem contar esse dia.`,
    tally: {
      total: (total, parts) => `${total} dias no total: ${parts}.`,
      all: (total) => `${total} dias no total, todos úteis.`,
      business: (n, shown) => `${shown} ${n === 1 ? "útil" : "úteis"}`,
      weekend: (_, shown) => `${shown} de fim de semana`,
      sundays: (n, shown) => `${shown} ${n === 1 ? "domingo" : "domingos"}`,
      holidays: (n, shown) => `${shown} ${n === 1 ? "feriado" : "feriados"}`,
      optional: (n, shown) => `${shown} ${n === 1 ? "ponto facultativo" : "pontos facultativos"}`,
    },
    single: {
      weekend: "Esse dia cai no fim de semana.",
      sunday: "Esse dia é domingo.",
      holiday: "Esse dia é feriado.",
      optional: "Esse dia é ponto facultativo.",
    },
    skipped: (withOptional) => (withOptional ? "Feriados e pontos facultativos descontados" : "Feriados descontados"),
    moved: (from) => `Transferido de ${from}`,
    more: (count) => `E mais ${count}.`,
    problems: {
      dates: "Escolha as duas datas.",
      date: "Escolha uma data.",
      years: (min, max) => `Use datas entre ${min} e ${max}.`,
      count: "Digite quantos dias úteis você quer contar.",
      wholeCount: (max) => `Digite um número inteiro entre 1 e ${max}.`,
    },
    verified: (years) => `Feriados conferidos com fontes oficiais para ${years}.`,
    unverified: (years) =>
      `Só conferimos ${years} com fontes oficiais. Para outros anos, valem as regras da lei, e pode faltar algum feriado definido por decreto.`,
    source: "Ver a fonte oficial",
  },
  en: {
    country: "Country",
    nationalOnly: (country) =>
      `Only national holidays in ${countryNames.en[country]} are included, not regional or local ones.`,
    mode: "What to calculate",
    modes: { between: "Between two dates", add: "Add business days" },
    from: "From",
    to: "To",
    start: "Count from",
    count: "Business days",
    direction: "Before or after the date",
    directions: { after: "After", before: "Before" },
    saturdays: "Count Saturdays as business days",
    optional: {
      pe: {
        label: "Also skip optional days off",
        hint: "Days off for the public sector. Private employers decide for their staff.",
      },
      ar: {
        label: "Also skip optional days off",
        hint: "Holy Thursday and the tourism days. Private employers decide for their staff.",
      },
      br: {
        label: "Also skip Carnival and Corpus Christi",
        hint: "Days off for federal staff, not national holidays.",
      },
    },
    unit: (n) => (n === 1 ? "business day" : "business days"),
    range: (from, to) => `From ${from} to ${to}, counting both dates.`,
    sameDay: (day) => `Only ${day}.`,
    added: (count, n, direction, start) =>
      `${count} ${n === 1 ? "business day" : "business days"} ${direction === "after" ? "after" : "before"} ${start}, not counting that day.`,
    tally: {
      total: (total, parts) => `${total} days in total: ${parts}.`,
      all: (total) => `${total} days in total, all business days.`,
      business: (n, shown) => `${shown} ${n === 1 ? "business day" : "business days"}`,
      weekend: (n, shown) => `${shown} ${n === 1 ? "weekend day" : "weekend days"}`,
      sundays: (n, shown) => `${shown} ${n === 1 ? "Sunday" : "Sundays"}`,
      holidays: (n, shown) => `${shown} ${n === 1 ? "holiday" : "holidays"}`,
      optional: (n, shown) => `${shown} ${n === 1 ? "optional day off" : "optional days off"}`,
    },
    single: {
      weekend: "That day falls on a weekend.",
      sunday: "That day is a Sunday.",
      holiday: "That day is a holiday.",
      optional: "That day is an optional day off.",
    },
    skipped: (withOptional) => (withOptional ? "Skipped holidays and optional days off" : "Skipped holidays"),
    moved: (from) => `Moved from ${from}`,
    more: (count) => `And ${count} more.`,
    problems: {
      dates: "Pick both dates.",
      date: "Pick a date.",
      years: (min, max) => `Use dates between ${min} and ${max}.`,
      count: "Enter how many business days to count.",
      wholeCount: (max) => `Enter a whole number between 1 and ${max}.`,
    },
    verified: (years) => `Holidays checked against official sources for ${years}.`,
    unverified: (years) =>
      `We only checked ${years} against official sources. Other years follow the rules in the law and may miss holidays set by decree.`,
    source: "See the official source",
  },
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

export default function BusinessDaysCalculator({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const today = useBrowserValue<string | null>(localToday, null);
  const detected = useLanguagesValue((languages) => countryFromLanguages(languages, lang), fallbackCountry(lang));
  const [chosen, setChosen] = useState<Country | null>(null);
  const [mode, setMode] = useState<Mode>("between");
  const [fromText, setFromText] = useState<string | null>(null);
  const [toText, setToText] = useState<string | null>(null);
  const [startText, setStartText] = useState<string | null>(null);
  const [countText, setCountText] = useState("10");
  const [direction, setDirection] = useState<Direction>("after");
  const [saturdays, setSaturdays] = useState(false);
  const [optional, setOptional] = useState(false);

  const country = chosen ?? detected;
  const optionalCopy = hasOptionalDays(country) ? t.optional[country] : undefined;
  const skipOptional = optional && optionalCopy !== undefined;
  const todayDay = today === null ? null : parseIsoDate(today);
  const from = fromText ?? today ?? "";
  const to = toText ?? (todayDay === null ? "" : isoDate(addMonths(todayDay, 1)));
  const start = startText ?? today ?? "";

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

  const format = useMemo(() => {
    const dates = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options });
    return {
      full: dates({ weekday: "long", day: "numeric", month: "long", year: "numeric" }),
      date: dates({ day: "numeric", month: "long", year: "numeric" }),
      dayMonth: dates({ day: "numeric", month: "long" }),
      short: dates({ weekday: "short", day: "numeric", month: "short" }),
      shortWithYear: dates({ weekday: "short", day: "numeric", month: "short", year: "numeric" }),
      list: new Intl.ListFormat(locale, { type: "conjunction" }),
    };
  }, [locale]);

  const countryItems = useMemo(
    () =>
      countries
        .map((value) => ({ value, label: countryNames[lang][value] }))
        .sort((a, b) => a.label.localeCompare(b.label, lang)),
    [lang],
  );

  const show = (value: number) => formatNumber(value, locale);
  const dateText = (day: number) => format.date.format(utcDate(day));
  const problemId = `${id}-problem`;
  const invalid = (field: Field) => outcome.kind === "problem" && outcome.fields.includes(field);
  const result = outcome.kind === "between" || outcome.kind === "add" ? outcome : null;
  const first = result ? (result.kind === "between" ? result.from : Math.min(result.start, result.day)) : null;
  const last = result ? (result.kind === "between" ? result.to : Math.max(result.start, result.day)) : null;
  const verified = first === null || last === null || isVerified(country, first, last);
  const years = format.list.format(verifiedYears(country).map(String));

  function chooseCountry(next: Country) {
    setChosen(next);
    setOptional(false);
  }

  function problemText(problem: Problem) {
    if (problem === "years") return t.problems.years(yearRange.min, yearRange.max);
    if (problem === "wholeCount") return t.problems.wholeCount(show(maxCount));
    return t.problems[problem];
  }

  function capitalized(text: string) {
    return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
  }

  const tally = result ? describeTally(t, tallyOf(result), saturdays, show, format.list) : null;
  const listed = result ? result.skipped.slice(0, listLimit) : [];
  const hidden = result ? result.skipped.length - listed.length : 0;
  const spansYears = first !== null && last !== null && yearOf(first) !== yearOf(last);
  const listedDate = (day: number) => (spansYears ? format.shortWithYear : format.short).format(utcDate(day));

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
          {listed.length > 0 && (
            <div className="mt-6 border-t pt-5">
              <h2 id={`${id}-skipped`} className="text-sm font-medium">
                {t.skipped(listed.some((entry) => entry.kind === "optional"))}
              </h2>
              <ul
                aria-labelledby={`${id}-skipped`}
                className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm"
              >
                {listed.map((entry) => (
                  <li key={entry.day} className="col-span-full grid grid-cols-subgrid">
                    <span className="text-muted-foreground tabular-nums">{listedDate(entry.day)}</span>
                    <span className="grid gap-1">
                      {entry.holidays.map((holiday, index) => (
                        <span key={index}>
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
              {hidden > 0 && <p className="mt-3 text-sm text-muted-foreground">{t.more(show(hidden))}</p>}
            </div>
          )}
        </div>
        <div className="grid gap-1.5 text-sm text-pretty text-muted-foreground">
          <p>{t.nationalOnly(country)}</p>
          <p aria-live="polite" className={verified ? undefined : "text-foreground"}>
            {verified ? t.verified(years) : t.unverified(years)}
          </p>
          <p>
            <ExternalLink lang={lang} href={calendars[country].source}>
              {t.source}
            </ExternalLink>
          </p>
        </div>
      </div>
    </div>
  );
}
