import { cn } from "cn";
import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { ExternalLink } from "~/components/external-link";
import { DownloadIcon } from "~/components/icons";
import { LinkButton } from "~/components/link-button";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { useMessages } from "~/i18n/context";
import { builtDay, useBrowserValue } from "~/lib/browser";
import { saveBlob } from "~/lib/download";
import { calendarFile, calendarFileName } from "~/lib/ics";
import { useLinkState } from "~/lib/link-state";
import type { Lang } from "~/lib/paths";
import { dataFileUrl } from "~/lib/project";
import { dayOf, isoDate, utcDate, yearOf } from "../business-days/calendar";
import { digits, linkFields } from "./link";
import { type Due, dueDates, isOfficial, nextDue, periodYears, shownYear, sourceOf, type Taxpayer } from "./logic";

export type Texts = {
  digit: string;
  good: string;
  year: string;
  next: string;
  when: (days: number) => string;
  period: (period: string) => string;
  registersOn: (date: string) => string;
  schedule: (year: number) => string;
  columns: { period: string; declaration: string; registers: string };
  download: string;
  calendarName: (year: number, who: string) => string;
  endsIn: (digit: number) => string;
  goodName: string;
  declarationEvent: (period: string) => string;
  registersEvent: (period: string) => string;
  official: string;
  computed: string;
  emergency: string;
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
      month: new Intl.DateTimeFormat(lang, { month: "long", timeZone: "UTC" }),
      period: new Intl.DateTimeFormat(lang, { month: "long", year: "numeric", timeZone: "UTC" }),
    }),
    [lang],
  );
}

function capitalized(text: string, lang: Lang) {
  return text.charAt(0).toLocaleUpperCase(lang) + text.slice(1);
}

export default function SunatDueDates({ lang }: { lang: Lang }) {
  const t = useMessages().tools["sunat-due-dates"].ui;
  const id = useId();
  const format = useFormats(lang);
  const today = useBrowserValue<number | null>(localDay, null);
  const [digit, setDigit] = useState<number | null>(null);
  const [good, setGood] = useState(false);
  const [pickedYear, setPickedYear] = useState<number | null>(null);

  const taxpayer: Taxpayer | null = good ? { good: true } : digit === null ? null : { digit, good: false };
  const years = periodYears();
  const next = taxpayer && today !== null ? nextDue(today, taxpayer) : null;
  const year = shownYear(pickedYear, next, today ?? builtDay());
  const dues = taxpayer ? dueDates(year, taxpayer) : [];
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: {
      digit: !good && digit !== null ? String(digit) : undefined,
      good,
      year: taxpayer && years.length > 1 ? String(year) : undefined,
    },
    defaults: { good: false },
    apply: (found) => {
      setDigit(found.digit === undefined ? null : Number(found.digit));
      setGood(found.good ?? false);
      setPickedYear(found.year === undefined ? null : Number(found.year));
    },
  });
  const periodOf = (due: Due) => format.period.format(utcDate(dayOf(due.year, due.month, 1)));
  const dateOf = (day: number) => {
    const text = format.long.format(utcDate(day));
    return today !== null && yearOf(day) !== yearOf(today) ? `${text} ${yearOf(day)}` : text;
  };

  const plainList = dues
    .map(
      (due) =>
        `${capitalized(periodOf(due), lang)}: ${t.columns.declaration} ${format.full.format(utcDate(due.declaration))} · ${t.columns.registers} ${format.full.format(utcDate(due.registers))}`,
    )
    .join("\n");

  function download() {
    if (!taxpayer) return;
    const name = t.calendarName(year, taxpayer.good ? t.goodName : t.endsIn(taxpayer.digit));
    const who = taxpayer.good ? "good" : String(taxpayer.digit);
    const events = dues.flatMap((due) => {
      const key = `sunat-${due.year}-${String(due.month).padStart(2, "0")}-${who}`;
      return [
        { uid: `${key}-registers`, day: due.registers, summary: t.registersEvent(periodOf(due)) },
        { uid: `${key}-declaration`, day: due.declaration, summary: t.declarationEvent(periodOf(due)) },
      ];
    });
    const ics = calendarFile("sunat-due-dates", name, events, new Date());
    saveBlob(new Blob([ics], { type: "text/calendar;charset=utf-8" }), calendarFileName(name));
  }

  return (
    <div className="grid gap-10">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
        <div className="grid w-full gap-2 sm:w-auto">
          <span id={`${id}-digit`} className="text-sm font-medium">
            {t.digit}
          </span>
          <ToggleGroup
            aria-labelledby={`${id}-digit`}
            variant="outline"
            size="lg"
            spacing={1}
            deselectable={false}
            disabled={good}
            value={digit === null ? [] : [String(digit)]}
            onValueChange={(value) => value.length > 0 && setDigit(Number(value[0]))}
            className="grid w-full grid-cols-10 sm:flex sm:w-fit"
          >
            {digits.map((value) => (
              <ToggleGroupItem
                key={value}
                value={value}
                className="min-w-0 px-0 tabular-nums aria-pressed:border-foreground/80 aria-pressed:bg-card aria-pressed:font-semibold sm:w-10"
              >
                {value}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <Label className="flex h-10 w-fit items-center gap-2 font-normal">
          <Checkbox checked={good} onCheckedChange={(checked) => setGood(checked === true)} />
          {t.good}
        </Label>
        {taxpayer && years.length > 1 && (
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
        )}
      </div>

      {next && today !== null && (
        <div className="grid gap-1 self-start rounded-xl border bg-card p-5 sm:p-6">
          <span className="text-sm text-muted-foreground">{t.next}</span>
          <p className="text-2xl font-semibold tracking-tight text-balance first-letter:uppercase">{dateOf(next.declaration)}</p>
          <p className="text-muted-foreground">
            {t.period(periodOf(next))} · {t.when(next.declaration - today)}
          </p>
          {next.registers >= today && (
            <p className="text-sm text-pretty text-muted-foreground">
              {t.registersOn(dateOf(next.registers))} · {t.when(next.registers - today)}
            </p>
          )}
        </div>
      )}

      {taxpayer && (
        <>
          <section className="grid gap-3">
            <h2 id={`${id}-schedule`} className="text-lg font-semibold tracking-tight">
              {t.schedule(year)}
            </h2>
            <table aria-labelledby={`${id}-schedule`} className="w-full border-t text-left text-[15px]">
              <thead>
                <tr className="border-b text-sm text-muted-foreground">
                  <th scope="col" className="py-2 pr-4 align-bottom font-normal">
                    {t.columns.period}
                  </th>
                  <th scope="col" className="py-2 pr-4 align-bottom font-normal">
                    {t.columns.declaration}
                  </th>
                  <th scope="col" className="py-2 align-bottom font-normal">
                    {t.columns.registers}
                  </th>
                </tr>
              </thead>
              <tbody>
                {dues.map((due) => (
                  <tr key={due.month} className={cn("border-b", today !== null && due.declaration < today && "text-muted-foreground")}>
                    <th scope="row" className="py-3 pr-4 font-normal first-letter:uppercase">
                      {format.month.format(utcDate(dayOf(due.year, due.month, 1)))}
                    </th>
                    <td className="py-3 pr-4 tabular-nums first-letter:uppercase">
                      <time dateTime={isoDate(due.declaration)}>{format.row.format(utcDate(due.declaration))}</time>
                    </td>
                    <td className="py-3 tabular-nums first-letter:uppercase">
                      <time dateTime={isoDate(due.registers)}>{format.row.format(utcDate(due.registers))}</time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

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
              {isOfficial(year) ? t.official : t.computed} {t.emergency}{" "}
              <span className="whitespace-nowrap">
                <ExternalLink href={sourceOf(year)}>{t.source}</ExternalLink> ·
              </span>{" "}
              <ExternalLink href={dataFileUrl("pe/tax-calendar.json")}>{t.data}</ExternalLink>
            </p>
          </div>
        </>
      )}
    </div>
  );
}
