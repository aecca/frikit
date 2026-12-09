import { cn } from "cn";
import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { ExternalLink } from "~/components/external-link";
import { DownloadIcon } from "~/components/icons";
import { LinkButton } from "~/components/link-button";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import { builtDay, useBrowserValue, useLanguagesValue } from "~/lib/browser";
import { withVisitorRegion } from "~/lib/country";
import { saveBlob } from "~/lib/download";
import { calendarFileName } from "~/lib/ics";
import { useLinkState } from "~/lib/link-state";
import type { Lang } from "~/lib/paths";
import { dataFileUrl } from "~/lib/project";
import { dayOf, utcDate, yearOf } from "../business-days/calendar";
import { countryFromLanguages, fallbackCountry } from "../business-days/logic";
import { linkFields, shownYear } from "./link";
import { countries, type Country, type Entry, nextHoliday, sourceOf, toIcs, yearEntries, yearsOf } from "./logic";

export type Texts = {
  country: string;
  year: string;
  next: string;
  when: (days: number) => string;
  holidays: (year: number) => string;
  optional: string;
  optionalHint: Partial<Record<Country, string>>;
  rest: (days: number) => string;
  moved: (from: string) => string;
  download: string;
  calendarName: (country: string, year: number) => string;
  nationalOnly: string;
  source: string;
  data: string;
};

function localDay() {
  const now = new Date();
  return dayOf(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function useFormats(lang: Lang) {
  return useMemo(
    () => ({
      row: new Intl.DateTimeFormat(lang, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }),
      long: new Intl.DateTimeFormat(lang, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }),
      full: new Intl.DateTimeFormat(lang, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }),
      dayMonth: new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", timeZone: "UTC" }),
      regions: new Intl.DisplayNames([lang], { type: "region" }),
    }),
    [lang],
  );
}

function List({ id, entries, today, lang }: { id: string; entries: Entry[]; today: number | null; lang: Lang }) {
  const t = useMessages().tools["public-holidays"].ui;
  const format = useFormats(lang);
  return (
    <ol aria-labelledby={id} className="grid border-t text-[15px]">
      {entries.map((entry) => {
        const past = today !== null && entry.day < today;
        return (
          <li
            key={`${entry.kind}-${entry.day}`}
            className={cn(
              "grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-4 gap-y-1 border-b py-3 sm:grid-cols-[7.5rem_minmax(0,1fr)_auto] sm:items-baseline",
              past && "text-muted-foreground",
            )}
          >
            <time dateTime={entry.date} className="text-muted-foreground tabular-nums first-letter:uppercase">
              {format.row.format(utcDate(entry.day))}
            </time>
            <span className="min-w-0">
              {entry.names.join(" · ")}
              {entry.movedFrom !== undefined && (
                <span className="block text-sm text-muted-foreground">{t.moved(format.dayMonth.format(utcDate(entry.movedFrom)))}</span>
              )}
            </span>
            {entry.rest >= 3 && (
              <span className="col-start-2 text-sm text-muted-foreground sm:col-start-auto">{t.rest(entry.rest)}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export default function PublicHolidays({ lang }: { lang: Lang }) {
  const t = useMessages().tools["public-holidays"].ui;
  const id = useId();
  const format = useFormats(lang);
  const today = useBrowserValue<number | null>(localDay, null);
  const detected = useLanguagesValue((languages) => countryFromLanguages(withVisitorRegion(languages), lang), fallbackCountry(lang));
  const [chosen, setChosen] = useState<Country | null>(null);
  const [pickedYear, setPickedYear] = useState<number | null>(null);

  const country = chosen ?? detected;
  const years = yearsOf(country);
  const thisYear = yearOf(today ?? builtDay());
  const year = shownYear(country, pickedYear, thisYear);
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: { country, year: String(year) },
    defaults: { country: detected, year: String(shownYear(detected, null, thisYear)) },
    apply: (found) => {
      setChosen(found.country ?? null);
      setPickedYear(found.year === undefined ? null : Number(found.year));
    },
  });
  const name = format.regions.of(country.toUpperCase()) ?? country.toUpperCase();
  const entries = useMemo(() => yearEntries(country, year, lang), [country, year, lang]);
  const holidays = entries.filter((entry) => entry.kind === "holiday");
  const optional = entries.filter((entry) => entry.kind === "optional");
  const next = today === null ? null : nextHoliday(country, today, lang);

  const items = useMemo(
    () => countries.map((code) => ({ value: code, label: format.regions.of(code.toUpperCase()) ?? code })).sort((a, b) => a.label.localeCompare(b.label, lang)),
    [format, lang],
  );

  const label = (entry: Entry) => (entry.kind === "holiday" ? entry.names.join(", ") : `${entry.names.join(", ")} (${t.optional})`);
  const plainList = entries.map((entry) => `${format.full.format(utcDate(entry.day))}: ${label(entry)}`).join("\n");

  function download() {
    const ics = toIcs(entries, t.calendarName(name, year), country, new Date(), label);
    saveBlob(new Blob([ics], { type: "text/calendar;charset=utf-8" }), calendarFileName(t.calendarName(name, year)));
  }

  return (
    <div className="grid gap-10">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <div className="grid w-full max-w-64 gap-2">
          <Label htmlFor={`${id}-country`}>{t.country}</Label>
          <Select items={items} value={country} onValueChange={(value) => value && setChosen(value as Country)}>
            <SelectTrigger id={`${id}-country`} className="w-full [contain:inline-size]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {items.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">
          <span id={`${id}-year`} className="text-sm font-medium">
            {t.year}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-year`}
            value={String(year)}
            onValueChange={(value) => setPickedYear(Number(value))}
            options={years.map((option) => ({ value: String(option), label: String(option) }))}
          />
        </div>
      </div>

      {next && (
        <div className="grid gap-1 self-start rounded-xl border bg-card p-5 sm:p-6">
          <span className="text-sm text-muted-foreground">{t.next}</span>
          <p className="text-2xl font-semibold tracking-tight text-balance">{next.names.join(" · ")}</p>
          <p className="text-muted-foreground first-letter:uppercase">
            {format.long.format(utcDate(next.day))}
            {yearOf(next.day) !== thisYear && ` ${yearOf(next.day)}`} · {t.when(today === null ? 0 : next.day - today)}
          </p>
        </div>
      )}

      <section className="grid gap-3">
        <h2 id={`${id}-holidays`} className="text-lg font-semibold tracking-tight">
          {t.holidays(year)}
        </h2>
        <List id={`${id}-holidays`} entries={holidays} today={today} lang={lang} />
      </section>

      {optional.length > 0 && (
        <section className="grid gap-3">
          <div className="grid gap-1">
            <h2 id={`${id}-optional`} className="text-lg font-semibold tracking-tight">
              {t.optional}
            </h2>
            {t.optionalHint[country] && <p className="text-sm text-pretty text-muted-foreground">{t.optionalHint[country]}</p>}
          </div>
          <List id={`${id}-optional`} entries={optional} today={today} lang={lang} />
        </section>
      )}

      <div className="grid gap-4">
        <div className="flex flex-wrap gap-2">
          <Button onClick={download}>
            <DownloadIcon />
            {t.download}
          </Button>
          <CopyButton value={plainList} />
          <LinkButton link={link} />
        </div>
        <p className="text-sm text-pretty text-muted-foreground">
          {t.nationalOnly}{" "}
          <span className="whitespace-nowrap">
            <ExternalLink href={sourceOf(country)}>{t.source}</ExternalLink> ·
          </span>{" "}
          <ExternalLink href={dataFileUrl(`${country}/holidays.json`)}>{t.data}</ExternalLink>
        </p>
      </div>
    </div>
  );
}
