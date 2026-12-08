import { cn } from "cn";
import { type CSSProperties, useEffect, useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { ChevronRightIcon, DownloadIcon, XIcon } from "~/components/icons";
import { LinkButton } from "~/components/link-button";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { saveBlob } from "~/lib/download";
import { useLinkState } from "~/lib/link-state";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Duration, durations, linkFields, type Pick } from "./link";
import {
  canonicalZone,
  cityName,
  columnAt,
  countryOf,
  defaultZones,
  flagOf,
  hourColumns,
  invitation,
  meetingIcs,
  rowCells,
  searchZones,
  sharedHours,
  utcLabel,
  type ZoneMatch,
  wallTime,
  zonedInstant,
  zoneKey,
  zoneOptions,
} from "./logic";

type Texts = Messages["tools"]["world-clock"]["ui"];

const minuteSteps = ["0", "15", "30", "45"] as const;

const pad = (value: number) => String(value).padStart(2, "0");

function ZoneSearch({ lang, locale, t, onPick }: { lang: Lang; locale: string; t: Texts; onPick: (pick: Pick) => void }) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const options = useMemo(() => zoneOptions(lang, locale), [lang, locale]);
  const results = useMemo(() => searchZones(options, query), [options, query]);
  const now = Date.now();
  const showing = open && query.trim() !== "";
  const listing = showing && results.length > 0;

  function choose(match: ZoneMatch) {
    onPick({ zone: match.option.zone, alias: match.alias });
    setQuery("");
    setActive(0);
    setOpen(false);
  }

  return (
    <div className="relative w-full sm:w-72">
      <Input
        type="search"
        role="combobox"
        aria-label={t.searchLabel}
        aria-autocomplete="list"
        aria-expanded={listing}
        aria-controls={listing ? `${id}-list` : undefined}
        aria-activedescendant={showing && results[active] ? `${id}-${active}` : undefined}
        placeholder={t.searchLabel}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            setActive((index) => Math.min(results.length - 1, index + 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((index) => Math.max(0, index - 1));
          } else if (event.key === "Enter" && showing && results[active]) {
            event.preventDefault();
            choose(results[active]);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {showing && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10">
          {results.length === 0 ? (
            <p role="status" className="px-3 py-2 text-sm text-muted-foreground">
              {t.noMatches}
            </p>
          ) : (
            <ul id={`${id}-list`} role="listbox" aria-label={t.searchLabel} className="max-h-72 overflow-y-auto p-1">
              {results.map((match, index) => {
                const { option } = match;
                const flag = flagOf(option.country);
                return (
                  <li
                    key={option.zone}
                    id={`${id}-${index}`}
                    role="option"
                    aria-selected={index === active}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => choose(match)}
                    className={cn(
                      "flex cursor-default items-baseline justify-between gap-3 rounded-md px-2 py-1.5 text-[15px]",
                      index === active && "bg-accent text-accent-foreground",
                    )}
                  >
                    <span className="min-w-0 truncate">
                      {flag && <span aria-hidden>{flag} </span>}
                      {match.alias ? `${match.alias} (${option.city})` : option.city}
                      {option.countryName && <span className="text-muted-foreground"> · {option.countryName}</span>}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{utcLabel(wallTime(now, option.zone).offset)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default function WorldClockTool({ lang }: { lang: Lang }) {
  const t = useMessages().tools["world-clock"].ui;
  const locale = useNumberLocale(lang);
  const [picks, setPicks] = useState<Pick[] | null>(null);
  const [instant, setInstant] = useState<number | null>(null);
  const [duration, setDuration] = useState<Duration>("60");
  const [start, setStart] = useState<{ picks: Pick[]; instant: number } | null>(null);

  useEffect(() => {
    const own = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const zones = [own, ...defaultZones].filter((zone) => zone && canonicalZone(zone));
    const unique = zones.filter((zone, index) => zones.findIndex((other) => zoneKey(other) === zoneKey(zone)) === index);
    const first = { picks: unique.slice(0, 5).map((zone) => ({ zone, alias: null })), instant: Math.floor(Date.now() / 900000) * 900000 };
    setStart(first);
    setPicks(first.picks);
    setInstant(first.instant);
  }, []);

  const link = useLinkState({
    lang,
    fields: linkFields,
    values: picks && instant !== null ? { zones: picks, at: instant, duration } : {},
    defaults: start ? { zones: start.picks, at: start.instant, duration: "60" } : {},
    apply: (found) => {
      setPicks((current) => found.zones ?? start?.picks ?? current);
      setInstant((current) => found.at ?? start?.instant ?? current);
      setDuration(found.duration ?? "60");
    },
  });

  const view = useMemo(() => {
    if (!picks || picks.length === 0 || instant === null) return null;
    const reference = picks[0].zone;
    const now = wallTime(instant, reference);
    const columns = hourColumns(now.date, reference);
    const rows = picks.map((pick) => ({
      pick,
      label: pick.alias ?? cityName(pick.zone, lang),
      country: countryOf(pick.zone),
      wall: wallTime(instant, pick.zone),
      cells: rowCells(columns, pick.zone, now.date),
    }));
    const overlap = sharedHours(rows.map((row) => row.cells));
    return { now, columns, rows, overlap, active: columnAt(columns, instant) };
  }, [picks, instant, lang]);

  if (!picks || instant === null || !view) return <div aria-busy="true" className="min-h-[28rem]" />;

  const { now, columns, rows, overlap, active } = view;
  const minutes = Number(duration);
  const places = rows.map((row) => ({ zone: row.pick.zone, label: row.label, country: row.country }));
  const summary = invitation(places, instant, minutes, locale);
  const durationItems = durations.map((value) => ({ value, label: t.durations[value] }));

  function choose(index: number) {
    setInstant(columns[index] + now.minute * 60000);
  }

  function add(pick: Pick) {
    setPicks((current) => (current && !current.some((item) => zoneKey(item.zone) === zoneKey(pick.zone)) ? [...current, pick] : current));
  }

  function downloadIcs() {
    if (instant === null) return;
    const body = meetingIcs({
      start: instant,
      minutes,
      title: t.eventTitle,
      description: summary,
      uid: `${crypto.randomUUID()}@frikit.app`,
      stamp: Date.now(),
    });
    saveBlob(new Blob([body], { type: "text/calendar;charset=utf-8" }), `${t.icsFileName}-${now.date}.ics`);
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center gap-2.5">
        <Input
          type="date"
          aria-label={t.dateLabel(rows[0].label)}
          value={now.date}
          onChange={(event) => {
            const next = event.target.value;
            if (/^\d{4}-\d{2}-\d{2}$/.test(next)) setInstant(zonedInstant(next, now.hour, now.minute, rows[0].pick.zone));
          }}
          className="w-40"
        />
        <SegmentedControl
          aria-label={t.minuteLabel}
          value={String(now.minute)}
          onValueChange={(value) => active >= 0 && setInstant(columns[active] + Number(value) * 60000)}
          options={minuteSteps.map((value) => ({ value, label: `:${pad(Number(value))}` }))}
        />
        <Select items={durationItems} value={duration} onValueChange={(next) => next && setDuration(next)}>
          <SelectTrigger aria-label={t.durationLabel} className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {durationItems.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <ZoneSearch lang={lang} locale={locale} t={t} onPick={add} />
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <CopyButton value={summary} label={t.copySummary} size="sm" />
          <LinkButton link={link} size="sm" />
          <Button variant="outline" size="sm" onClick={downloadIcs}>
            <DownloadIcon />
            {t.downloadIcs}
          </Button>
        </div>
      </div>

      <div className="divide-y overflow-hidden rounded-xl border bg-card">
        {rows.map((row, rowIndex) => {
          const flag = flagOf(row.country);
          const dayLabel = new Intl.DateTimeFormat(locale, { timeZone: row.pick.zone, weekday: "short", day: "numeric", month: "short" });
          const cellLabel = new Intl.DateTimeFormat(locale, {
            timeZone: row.pick.zone,
            weekday: "short",
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
          });
          return (
            <div key={row.pick.zone} className="grid gap-2.5 p-4">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="text-sm font-semibold">
                    {flag && <span aria-hidden>{flag} </span>}
                    {row.label}
                  </span>
                  <span className="text-xs text-muted-foreground">{utcLabel(row.wall.offset)}</span>
                  {rowIndex === 0 ? (
                    <span className="text-xs font-medium text-brand">{t.reference}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPicks((current) => (current ? [row.pick, ...current.filter((item) => item !== row.pick)] : current))}
                      className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                    >
                      {t.makeReference}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  <span className={cn("text-xs", row.wall.date === now.date ? "text-muted-foreground" : "font-medium text-brand")}>
                    {dayLabel.format(instant)}
                  </span>
                  <span className="font-mono text-base font-semibold">
                    {pad(row.wall.hour)}:{pad(row.wall.minute)}
                  </span>
                  {rows.length > 1 && (
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`${t.removeCity}: ${row.label}`}
                      onClick={() => setPicks((current) => (current ? current.filter((item) => item !== row.pick) : current))}
                    >
                      <XIcon className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              <div
                className="grid grid-cols-12 gap-0.5 sm:grid-cols-(--hours)"
                style={{ "--hours": `repeat(${columns.length}, minmax(0, 1fr))` } as CSSProperties}
              >
                {row.cells.map((cell, index) => (
                  <button
                    key={cell.instant}
                    type="button"
                    onClick={() => choose(index)}
                    aria-pressed={index === active}
                    aria-label={`${row.label}, ${cellLabel.format(cell.instant)}`}
                    title={cellLabel.format(cell.instant)}
                    className={cn(
                      "h-7 rounded font-mono text-[11px] tabular-nums transition-colors",
                      index === active
                        ? "bg-foreground font-semibold text-background"
                        : overlap[index]
                          ? "bg-success/15 font-medium text-foreground hover:bg-success/25"
                          : cell.work
                            ? "bg-muted/75 text-foreground/85 hover:bg-accent"
                            : "bg-muted/25 text-muted-foreground/75 hover:bg-muted/60",
                      cell.shift !== 0 && index !== active && "shadow-[inset_0_2px_0_var(--brand)]",
                    )}
                  >
                    {cell.hour}
                    {cell.minute > 0 && <span className="text-[8px] align-super">{pad(cell.minute)}</span>}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>{t.clickHint}</span>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-success/25" />
            {t.workHoursLegend}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-muted/75 shadow-[inset_0_2px_0_var(--brand)]" />
            {t.otherDayLegend}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-foreground" />
            {t.selectedLegend}
          </span>
        </div>
      </div>

      <details className="group border-t pt-4">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-muted-foreground select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
          <ChevronRightIcon aria-hidden className="size-4 transition-transform duration-150 group-open:rotate-90" />
          <span>{t.summaryTitle}</span>
        </summary>
        <pre className="mt-3 overflow-auto rounded-xl border bg-card p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">{summary}</pre>
      </details>
    </div>
  );
}
