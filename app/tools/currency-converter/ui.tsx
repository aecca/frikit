import { cn } from "cn";
import { useEffect, useId, useState } from "react";
import { Chart, GridY, gutter, TicksX, tickCount } from "~/components/chart";
import { CopyButton } from "~/components/copy-button";
import { ArrowLeftRightIcon, ChevronRightIcon, DownloadIcon, FileSpreadsheetIcon, LoaderCircleIcon } from "~/components/icons";
import { LinkButton } from "~/components/link-button";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { niceScale, tickFormat } from "~/lib/chart";
import { saveBlob } from "~/lib/download";
import { type ArsKind, arsKinds, type FxBoard, type FxQuote, loadFxBoard, savedBoard, savedFx } from "~/lib/fx-client";
import { useLinkState } from "~/lib/link-state";
import { parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Days, linkFields, ranges } from "./link";
import {
  computeSeriesStats,
  convert,
  currencies,
  type FxHistory,
  formatRate,
  type HistoryKey,
  type HistoryPoint,
  historyKeyFor,
  historyKeys,
  historyToCsv,
  historyToXlsx,
  minorUnits,
  type QuoteMode,
  readHistory,
  references,
} from "./logic";

type Texts = Messages["tools"]["currency-converter"]["ui"];

const currencyItems = currencies.map((currency) => ({ value: currency.code, label: `${currency.code} · ${currency.symbol}` }));

function dateFormat(locale: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" });
  return (date: string) => format.format(new Date(`${date}T00:00:00Z`));
}

function CurrencySelect({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (code: string) => void }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select items={currencyItems} value={value} onValueChange={(next) => next && onChange(next)}>
        <SelectTrigger id={id} className="w-full [contain:inline-size]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {currencyItems.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function quoteDetail(quote: FxQuote, t: Texts, locale: string) {
  const day = dateFormat(locale)(quote.date);
  const prices = quote.buy !== undefined && quote.sell !== undefined ? ` (${t.buySell(formatRate(quote.buy, locale), formatRate(quote.sell, locale))})` : "";
  return `${t.sources[quote.source]}${prices}, ${day}`;
}

function HistoryChart({
  points,
  label,
  locale,
  wide,
  hover,
  onHover,
}: {
  points: HistoryPoint[];
  label: string;
  locale: string;
  wide: boolean;
  hover: number | null;
  onHover: (index: number | null) => void;
}) {
  const height = 240;
  const top = 10;
  const bottom = height - 24;
  const tickDate = dateFormat(locale, wide ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" });
  return (
    <Chart label={label} height={height}>
      {(width) => {
        const values = points.map((point) => point.rate);
        const scale = niceScale(Math.min(...values), Math.max(...values), 4);
        const format = tickFormat(scale.ticks, locale);
        const left = gutter(scale.ticks.map(format));
        const right = width - 12;
        const last = Math.max(1, points.length - 1);
        const sx = (index: number) => (points.length === 1 ? (left + right) / 2 : left + (index / last) * (right - left));
        const sy = (value: number) => bottom - ((value - scale.min) / (scale.max - scale.min)) * (bottom - top);
        const count = Math.min(points.length, tickCount(right - left, 110));
        const ticks = count < 2 ? [points.length - 1] : Array.from({ length: count }, (_, index) => Math.round((index * last) / (count - 1)));
        const path = points.map((point, index) => `${index === 0 ? "M" : "L"}${sx(index).toFixed(1)},${sy(point.rate).toFixed(1)}`).join(" ");
        const active = hover === null ? undefined : points[hover];
        return (
          <g>
            <GridY ticks={scale.ticks} y={sy} left={left} right={right} format={format} />
            <TicksX ticks={ticks} x={sx} y={bottom + 6} format={(index) => tickDate(points[index].date)} />
            <path d={path} fill="none" stroke="var(--brand)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {active && hover !== null && (
              <g>
                <line x1={sx(hover)} x2={sx(hover)} y1={top} y2={bottom} stroke="currentColor" strokeOpacity="0.25" strokeDasharray="3 3" />
                <circle cx={sx(hover)} cy={sy(active.rate)} r="4.5" fill="var(--brand)" stroke="var(--card)" strokeWidth="2" />
              </g>
            )}
            <rect
              x={left}
              y={top}
              width={Math.max(0, right - left)}
              height={bottom - top}
              fill="transparent"
              onPointerMove={(event) => {
                const box = event.currentTarget.getBoundingClientRect();
                const ratio = (event.clientX - box.left) / Math.max(1, box.width);
                onHover(Math.min(points.length - 1, Math.max(0, Math.round(ratio * last))));
              }}
              onPointerLeave={() => onHover(null)}
            />
          </g>
        );
      }}
    </Chart>
  );
}

function History({
  historyKey,
  onKeyChange,
  days,
  onDaysChange,
  t,
  locale,
}: {
  historyKey: HistoryKey;
  onKeyChange: (key: HistoryKey) => void;
  days: Days;
  onDaysChange: (days: Days) => void;
  t: Texts;
  locale: string;
}) {
  const id = useId();
  const request = `${historyKey}:${days}`;
  const [loaded, setLoaded] = useState<{ request: string; data: FxHistory | null } | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setHover(null);
    fetch(`/api/fx?mode=history&currency=${historyKey}&days=${days}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: unknown) => readHistory(historyKey, payload))
      .catch(() => null)
      .then((data) => {
        if (active) setLoaded({ request: `${historyKey}:${days}`, data });
      });
    return () => {
      active = false;
    };
  }, [historyKey, days]);

  const loading = !loaded || loaded.request !== request;
  const data = loaded && loaded.request === request ? loaded.data : null;
  const stats = data ? computeSeriesStats(data.points) : null;
  const active = data ? (data.points[hover ?? data.points.length - 1] ?? data.points[data.points.length - 1]) : null;
  const code = historyKey.slice(0, 3);
  const day = dateFormat(locale);
  const change = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2, signDisplay: "exceptZero" });
  const twoSided = data?.points.some((point) => point.buy !== undefined) ?? false;
  const seriesItems = historyKeys.map((key) => ({ value: key, label: t.series[key] }));
  const fileName = `USD-${historyKey}-${days}d`;

  function exportCsv() {
    if (!data) return;
    saveBlob(new Blob([`﻿${historyToCsv(data.points, t.columns)}`], { type: "text/csv;charset=utf-8" }), `${fileName}.csv`);
  }

  function exportXlsx() {
    if (!data) return;
    const bytes = historyToXlsx(historyKey, data.points, t.columns);
    saveBlob(new Blob([bytes.slice()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${fileName}.xlsx`);
  }

  return (
    <section aria-labelledby={`${id}-history`} className="grid gap-4">
      <h2 id={`${id}-history`} className="sr-only">
        {t.historyTitle}
      </h2>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Select items={seriesItems} value={historyKey} onValueChange={(next) => next && onKeyChange(next)}>
            <SelectTrigger aria-label={t.seriesLabel} className="w-60">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {seriesItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <SegmentedControl
            aria-label={t.rangeLabel}
            value={days}
            onValueChange={onDaysChange}
            options={ranges.map((value) => ({ value, label: t.ranges[value] }))}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={!data} onClick={exportXlsx}>
            <FileSpreadsheetIcon />
            {t.downloadXlsx}
          </Button>
          <Button variant="outline" size="sm" disabled={!data} onClick={exportCsv}>
            <DownloadIcon />
            CSV
          </Button>
        </div>
      </div>

      <div className="grid min-h-80 gap-4 rounded-xl border bg-card p-5">
        {loading ? (
          <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <LoaderCircleIcon className="size-4 animate-spin motion-reduce:animate-none" />
            {t.historyLoading}
          </p>
        ) : !data || !active || !stats ? (
          <p className="flex items-center justify-center text-sm text-muted-foreground">{t.noHistory}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-2 tabular-nums">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="text-2xl font-semibold tracking-tight">
                  1 USD = {formatRate(active.rate, locale)} {code}
                </span>
                <span className={cn("text-sm font-medium", active.rate >= stats.first ? "text-success" : "text-destructive")}>
                  {change.format(active.rate / stats.first - 1)}
                </span>
                {active.buy !== undefined && active.sell !== undefined && (
                  <span className="text-xs text-muted-foreground">
                    {t.buy} {formatRate(active.buy, locale)} · {t.sell} {formatRate(active.sell, locale)}
                  </span>
                )}
              </div>
              <span className="text-xs text-muted-foreground">{day(active.date)}</span>
            </div>
            <HistoryChart points={data.points} label={t.historyTitle} locale={locale} wide={days === "365"} hover={hover} onHover={setHover} />
            <div className="grid gap-2 border-t pt-3 text-xs text-muted-foreground">
              <div className="flex flex-wrap gap-x-6 gap-y-1 tabular-nums">
                <span>
                  {t.minLabel}: <strong className="font-medium text-foreground">{formatRate(stats.min, locale)}</strong> ({day(stats.minDate)})
                </span>
                <span>
                  {t.avgLabel}: <strong className="font-medium text-foreground">{formatRate(stats.avg, locale)}</strong>
                </span>
                <span>
                  {t.maxLabel}: <strong className="font-medium text-foreground">{formatRate(stats.max, locale)}</strong> ({day(stats.maxDate)})
                </span>
              </div>
              <p className="text-pretty">{t.historySource(t.sources[data.source], day(data.points[data.points.length - 1].date))}</p>
            </div>
          </>
        )}
      </div>

      {data && (
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-muted-foreground select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
            <ChevronRightIcon aria-hidden className="size-4 transition-transform duration-150 group-open:rotate-90" />
            <span>
              {t.historyTitle} ({data.points.length} {t.daysUnit})
            </span>
          </summary>
          <div tabIndex={0} role="region" aria-label={t.historyTitle} className="mt-3 max-h-72 overflow-auto rounded-xl border bg-card">
            <table className="w-full text-sm tabular-nums">
              <thead className="sticky top-0 bg-card text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5 text-left font-medium">
                    {t.columns.date}
                  </th>
                  {twoSided && (
                    <>
                      <th scope="col" className="px-3.5 py-2.5 text-right font-medium">
                        {t.columns.buy}
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 text-right font-medium">
                        {t.columns.sell}
                      </th>
                    </>
                  )}
                  <th scope="col" className="px-3.5 py-2.5 text-right font-medium">
                    {twoSided ? t.columns.mid : t.columns.rate}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {[...data.points].reverse().map((point) => (
                  <tr key={point.date} className="hover:bg-muted/35">
                    <td className="px-3.5 py-2 text-muted-foreground">{day(point.date)}</td>
                    {twoSided && (
                      <>
                        <td className="px-3.5 py-2 text-right">{point.buy !== undefined ? formatRate(point.buy, locale) : "—"}</td>
                        <td className="px-3.5 py-2 text-right">{point.sell !== undefined ? formatRate(point.sell, locale) : "—"}</td>
                      </>
                    )}
                    <td className="px-3.5 py-2 text-right font-medium">{!twoSided || point.buy !== undefined ? formatRate(point.rate, locale) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}

export default function CurrencyConverter({ lang }: { lang: Lang }) {
  const t = useMessages().tools["currency-converter"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const start = lang === "pt" ? "BRL" : lang === "en" ? "EUR" : "PEN";

  const [board, setBoard] = useState<FxBoard | null>(null);
  const [fromCode, setFromCode] = useState("USD");
  const [toCode, setToCode] = useState<string>(start);
  const [amountText, setAmountText] = useState("100");
  const [mode, setMode] = useState<QuoteMode>("mid");
  const [arsKind, setArsKind] = useState<ArsKind>("oficial");
  const [historyKey, setHistoryKey] = useState<HistoryKey>(start);
  const [days, setDays] = useState<Days>("90");
  const usesArs = fromCode === "ARS" || toCode === "ARS";
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: { amount: amountText, from: fromCode, to: toCode, quote: mode, ars: usesArs ? arsKind : undefined, chart: historyKey, days },
    defaults: { amount: "100", from: "USD", to: start, quote: "mid", chart: start, days: "90" },
    apply: (found) => {
      const to = found.to ?? start;
      const ars = found.ars ?? "oficial";
      setAmountText(found.amount ?? "100");
      setFromCode(found.from ?? "USD");
      setToCode(to);
      setMode(found.quote ?? "mid");
      setArsKind(ars);
      setHistoryKey(found.chart ?? historyKeyFor(to, ars) ?? start);
      setDays(found.days ?? "90");
    },
  });

  useEffect(() => {
    let active = true;
    void loadFxBoard().then((next) => {
      if (active) setBoard(next ?? savedBoard());
    });
    return () => {
      active = false;
    };
  }, []);

  const amount = parseNumber(amountText, locale) ?? 0;
  const conversion = board ? convert(board, amount, fromCode, toCode, mode, arsKind) : null;
  const kinds = board ? arsKinds.filter((kind) => board.ars[kind]) : [];
  const kindItems = kinds.map((kind) => ({ value: kind, label: t.argentinaKinds[kind] }));
  const twoSided = conversion?.legs.some((leg) => leg.quote.buy !== undefined) ?? false;
  const shortcuts = board?.live ? references(board) : [];
  const digits = minorUnits(toCode);
  const money = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const shownAmount = new Intl.NumberFormat(locale, { maximumFractionDigits: Math.max(2, minorUnits(fromCode)) }).format(amount);
  const result = conversion?.result ?? null;
  const day = dateFormat(locale);
  const currencyName = (code: string) => (code === "ARS" && kinds.length > 0 ? `ARS ${t.argentinaKinds[arsKind]}` : code);

  function follow(code: string, kind: ArsKind) {
    const key = historyKeyFor(code, kind);
    if (key) setHistoryKey(key);
  }

  function swap() {
    setFromCode(toCode);
    setToCode(fromCode);
    follow(fromCode, arsKind);
  }

  return (
    <div className="grid gap-10">
      <div className="grid gap-10 md:grid-cols-2 md:gap-12">
        <div className="grid content-start gap-5">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-amount`}>{t.amountLabel}</Label>
            <NumberField id={`${id}-amount`} value={amountText} onChange={setAmountText} className="w-full text-left" />
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
            <CurrencySelect id={`${id}-from`} label={t.fromLabel} value={fromCode} onChange={setFromCode} />
            <Button variant="outline" size="icon" aria-label={t.swap} onClick={swap}>
              <ArrowLeftRightIcon className="size-4" />
            </Button>
            <CurrencySelect
              id={`${id}-to`}
              label={t.toLabel}
              value={toCode}
              onChange={(next) => {
                setToCode(next);
                follow(next, arsKind);
              }}
            />
          </div>

          {usesArs && kindItems.length > 0 && (
            <div className="grid gap-2">
              <Label htmlFor={`${id}-ars`}>{t.argentinaLabel}</Label>
              <Select
                items={kindItems}
                value={arsKind}
                onValueChange={(next) => {
                  if (!next) return;
                  setArsKind(next);
                  follow("ARS", next);
                }}
              >
                <SelectTrigger id={`${id}-ars`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {kindItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {twoSided && (
            <div className="grid gap-2">
              <Label>{t.quoteModeLabel}</Label>
              <SegmentedControl
                aria-label={t.quoteModeLabel}
                value={mode}
                onValueChange={setMode}
                options={[
                  { value: "buy", label: t.buy },
                  { value: "mid", label: t.mid },
                  { value: "sell", label: t.sell },
                ]}
              />
            </div>
          )}

          {shortcuts.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {shortcuts.map((shortcut) => {
                const selected = fromCode === "USD" && toCode === shortcut.code && (!shortcut.kind || shortcut.kind === arsKind);
                const { buy, sell, rate } = shortcut.quote;
                return (
                  <button
                    key={`${shortcut.code}-${shortcut.kind ?? ""}`}
                    type="button"
                    title={quoteDetail(shortcut.quote, t, locale)}
                    aria-pressed={selected}
                    onClick={() => {
                      const kind = shortcut.kind ?? arsKind;
                      setFromCode("USD");
                      setToCode(shortcut.code);
                      setArsKind(kind);
                      follow(shortcut.code, kind);
                    }}
                    className={cn(
                      "inline-flex items-baseline gap-1.5 rounded-md border px-2.5 py-1 text-xs tabular-nums transition-colors",
                      selected
                        ? "border-foreground/30 bg-card font-medium text-foreground"
                        : "border-transparent bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <span>
                      {shortcut.code} {shortcut.kind ? t.argentinaKinds[shortcut.kind] : shortcut.name}
                    </span>
                    <span className="font-medium text-foreground">
                      {buy !== undefined && sell !== undefined ? `${formatRate(buy, locale)} / ${formatRate(sell, locale)}` : formatRate(rate, locale)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
            <div className="grid min-w-0 gap-1">
              <span className="text-sm text-muted-foreground tabular-nums">
                {shownAmount} {fromCode} =
              </span>
              <output htmlFor={`${id}-amount`} className="text-4xl font-semibold tracking-tight break-all tabular-nums">
                {result === null ? "—" : money.format(result)} <span className="text-2xl font-normal text-muted-foreground">{toCode}</span>
              </output>
            </div>
            <div className="flex flex-wrap gap-2">
              <CopyButton value={result === null ? "" : money.format(result)} />
              <LinkButton link={link} />
            </div>
          </div>

          {conversion && conversion.result !== null && (
            <dl className="grid gap-2 border-t pt-4 text-sm tabular-nums">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted-foreground">1 {fromCode}</dt>
                <dd className="font-medium">
                  {formatRate(conversion.unit, locale)} {toCode}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted-foreground">1 {toCode}</dt>
                <dd className="font-medium">
                  {formatRate(conversion.inverse, locale)} {fromCode}
                </dd>
              </div>
            </dl>
          )}

          {!board ? (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <LoaderCircleIcon className="size-3.5 animate-spin motion-reduce:animate-none" />
              {t.loading}
            </p>
          ) : conversion && conversion.result === null ? (
            <p className="text-sm text-pretty">{t.missingRate(conversion.missing.map(currencyName).join(", "))}</p>
          ) : !board.live ? (
            <p className="text-xs text-pretty text-muted-foreground">{t.savedNote(day(savedFx.date))}</p>
          ) : (
            conversion &&
            conversion.legs.length > 0 && (
              <ul className="grid gap-1 text-xs text-pretty text-muted-foreground">
                {conversion.legs.map((leg) => (
                  <li key={leg.code}>
                    {currencyName(leg.code)}: {quoteDetail(leg.quote, t, locale)}
                  </li>
                ))}
              </ul>
            )
          )}
        </div>
      </div>

      <History historyKey={historyKey} onKeyChange={setHistoryKey} days={days} onDaysChange={setDays} t={t} locale={locale} />
    </div>
  );
}
