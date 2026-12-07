import { cn } from "cn";
import { useEffect, useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { ArrowLeftRightIcon, ChevronRightIcon, DownloadIcon, FileSpreadsheetIcon, RefreshCwIcon } from "~/components/icons";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import {
  buildFallbackHistory,
  computeSeriesStats,
  convertAmount,
  fallbackLatest,
  featuredCurrencies,
  type FxHistoryData,
  type FxLatestData,
  type HistoryKey,
  historyOptions,
  historyToCsv,
  historyToXlsx,
} from "./logic";

const CHART_W = 760;
const CHART_H = 240;
const PAD_L = 56;
const PAD_R = 16;
const PAD_T = 16;
const PAD_B = 30;

export default function CurrencyConverter({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["currency-converter"];
  const t = texts.ui;
  const id = useId();
  const locale = useNumberLocale(lang);

  const [latest, setLatest] = useState<FxLatestData>(fallbackLatest);
  const [loadingLatest, setLoadingLatest] = useState(true);
  const [fromCode, setFromCode] = useState("USD");
  const [toCode, setToCode] = useState(lang === "pt" ? "BRL" : lang === "en" ? "EUR" : "PEN");
  const [amountText, setAmountText] = useState("100");
  const [quoteMode, setQuoteMode] = useState<"mid" | "buy" | "sell">("mid");

  const [histKey, setHistKey] = useState<HistoryKey>(lang === "pt" ? "BRL" : lang === "en" ? "EUR" : "PEN");
  const [days, setDays] = useState<"7" | "30" | "90" | "365">("90");
  const [history, setHistory] = useState<FxHistoryData>(() => buildFallbackHistory(lang === "pt" ? "BRL" : lang === "en" ? "EUR" : "PEN", 90));
  const [loadingHist, setLoadingHist] = useState(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingLatest(true);
    fetch("/api/fx?mode=latest")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("offline"))))
      .then((data: FxLatestData) => {
        if (active && data?.rates && Object.keys(data.rates).length > 3) {
          setLatest({ ...data, offline: false });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingLatest(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingHist(true);
    setHoverIdx(null);
    const numDays = Number(days);
    fetch(`/api/fx?mode=history&currency=${encodeURIComponent(histKey)}&days=${numDays}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("offline"))))
      .then((data: FxHistoryData) => {
        if (active && Array.isArray(data?.points) && data.points.length > 0) {
          setHistory({ ...data, offline: false });
        } else if (active) {
          setHistory(buildFallbackHistory(histKey, numDays));
        }
      })
      .catch(() => {
        if (active) setHistory(buildFallbackHistory(histKey, numDays));
      })
      .finally(() => {
        if (active) setLoadingHist(false);
      });
    return () => {
      active = false;
    };
  }, [histKey, days]);

  const effectiveRates = useMemo(() => {
    const next = { ...latest.rates };
    if (latest.official.pen) {
      next.PEN =
        quoteMode === "buy"
          ? latest.official.pen.buy
          : quoteMode === "sell"
            ? latest.official.pen.sell
            : (latest.official.pen.buy + latest.official.pen.sell) / 2;
    }
    if (latest.official.brl) {
      next.BRL =
        quoteMode === "buy"
          ? latest.official.brl.buy
          : quoteMode === "sell"
            ? latest.official.brl.sell
            : (latest.official.brl.buy + latest.official.brl.sell) / 2;
    }
    return next;
  }, [latest, quoteMode]);

  const parsedAmount = parseNumber(amountText, locale) ?? 0;
  const converted = useMemo(() => convertAmount(parsedAmount, fromCode, toCode, effectiveRates), [parsedAmount, fromCode, toCode, effectiveRates]);
  const unitRate = useMemo(() => convertAmount(1, fromCode, toCode, effectiveRates), [fromCode, toCode, effectiveRates]);
  const inverseRate = useMemo(() => convertAmount(1, toCode, fromCode, effectiveRates), [fromCode, toCode, effectiveRates]);

  const stats = useMemo(() => computeSeriesStats(history.points), [history.points]);
  const toMeta = featuredCurrencies.find((c) => c.code === toCode);
  const histDecimals = histKey === "COP" || histKey === "CLP" || histKey.startsWith("ARS") ? 2 : 3;

  const currencyItems = useMemo(
    () => featuredCurrencies.map((c) => ({ value: c.code, label: `${c.code} · ${c.symbol}` })),
    [],
  );
  const seriesItems = useMemo(
    () => historyOptions.map((o) => ({ value: o.key, label: `USD → ${o.label}` })),
    [],
  );

  const chart = useMemo(() => {
    const pts = history.points;
    if (pts.length === 0 || !stats) return null;
    const minVal = stats.min;
    const maxVal = stats.max;
    const padY = Math.max((maxVal - minVal) * 0.14, maxVal * 0.004 || 0.01);
    const yLo = minVal - padY;
    const yHi = maxVal + padY;
    const innerW = CHART_W - PAD_L - PAD_R;
    const innerH = CHART_H - PAD_T - PAD_B;
    const coords = pts.map((p, i) => {
      const x = PAD_L + (pts.length === 1 ? innerW / 2 : (i / (pts.length - 1)) * innerW);
      const y = PAD_T + innerH - ((p.rate - yLo) / Math.max(1e-9, yHi - yLo)) * innerH;
      return { x, y, point: p };
    });
    const lineD = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
    const areaD = `${lineD} L${coords[coords.length - 1].x.toFixed(1)},${(PAD_T + innerH).toFixed(1)} L${coords[0].x.toFixed(1)},${(PAD_T + innerH).toFixed(1)} Z`;
    const yTicks = [0, 0.33, 0.66, 1].map((f) => ({
      y: PAD_T + innerH * (1 - f),
      val: yLo + (yHi - yLo) * f,
    }));
    const xTicks =
      pts.length >= 3
        ? [0, Math.floor((pts.length - 1) / 2), pts.length - 1].map((idx) => ({
            x: coords[idx].x,
            label: pts[idx].date,
          }))
        : coords.map((c) => ({ x: c.x, label: c.point.date }));
    return { coords, lineD, areaD, yTicks, xTicks, innerH };
  }, [history.points, stats]);

  const activePoint = hoverIdx !== null ? history.points[hoverIdx] : history.points.at(-1);
  const up = (stats?.changePct ?? 0) >= 0;

  function swap() {
    setFromCode(toCode);
    setToCode(fromCode);
  }

  function exportCsv() {
    const csv = historyToCsv(history, t.columns);
    saveBlob(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }), `tipo-cambio-USD-${histKey}-${days}d.csv`);
  }

  function exportXlsx() {
    const bytes = historyToXlsx(history, t.columns);
    saveBlob(
      new Blob([bytes.slice()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      `tipo-cambio-USD-${histKey}-${days}d.xlsx`,
    );
  }

  const officialRefs = [
    latest.official.pen && {
      key: "PEN" as HistoryKey,
      code: "PEN",
      label: "PE BCRP",
      value: `${formatNumber(latest.official.pen.buy, locale, 3)} / ${formatNumber(latest.official.pen.sell, locale, 3)}`,
    },
    latest.official.brl && {
      key: "BRL" as HistoryKey,
      code: "BRL",
      label: "BR PTAX",
      value: formatNumber(latest.official.brl.sell, locale, 3),
    },
    latest.official.cop && {
      key: "COP" as HistoryKey,
      code: "COP",
      label: "CO TRM",
      value: formatNumber(latest.official.cop.rate, locale, 2),
    },
    latest.official.clp && {
      key: "CLP" as HistoryKey,
      code: "CLP",
      label: "CL Obs.",
      value: formatNumber(latest.official.clp.rate, locale, 2),
    },
    ...(latest.official.ars ?? []).slice(0, 3).map((q) => ({
      key: (q.casa === "blue" ? "ARS_BLUE" : q.casa === "bolsa" ? "ARS_MEP" : "ARS") as HistoryKey,
      code: "ARS",
      label: `AR ${q.nombre}`,
      value: formatNumber(q.sell, locale, 0),
    })),
  ].filter((item): item is NonNullable<typeof item> => Boolean(item));

  const formattedConverted = `${toMeta?.symbol ?? ""} ${formatNumber(converted, locale, toMeta?.decimals ?? 2)}`.trim();

  return (
    <div className="grid gap-10">
      {/* Top 2-Column Converter (Frikit Native Rhythm) */}
      <div className="grid gap-10 md:grid-cols-2 md:gap-12">
        <div className="grid content-start gap-5">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-amount`}>{t.amountLabel}</Label>
            <NumberField
              id={`${id}-amount`}
              value={amountText}
              onChange={setAmountText}
              className="w-full text-left"
            />
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
            <div className="grid gap-2">
              <Label htmlFor={`${id}-from`}>{t.fromLabel}</Label>
              <Select items={currencyItems} value={fromCode} onValueChange={(v) => v && setFromCode(v)}>
                <SelectTrigger id={`${id}-from`} className="w-full [contain:inline-size]">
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
            <Button variant="outline" size="icon" aria-label={t.swap} onClick={swap}>
              <ArrowLeftRightIcon className="size-4" />
            </Button>
            <div className="grid gap-2">
              <Label htmlFor={`${id}-to`}>{t.toLabel}</Label>
              <Select
                items={currencyItems}
                value={toCode}
                onValueChange={(next) => {
                  if (!next) return;
                  setToCode(next);
                  if (historyOptions.some((o) => o.key === next)) setHistKey(next as HistoryKey);
                }}
              >
                <SelectTrigger id={`${id}-to`} className="w-full [contain:inline-size]">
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
          </div>

          {(fromCode === "PEN" || toCode === "PEN" || fromCode === "BRL" || toCode === "BRL") && (
            <div className="grid gap-2">
              <Label>{t.quoteModeLabel}</Label>
              <SegmentedControl
                aria-label={t.quoteModeLabel}
                value={quoteMode}
                onValueChange={setQuoteMode}
                options={[
                  { value: "buy", label: t.buy },
                  { value: "mid", label: t.mid },
                  { value: "sell", label: t.sell },
                ]}
              />
            </div>
          )}

          {officialRefs.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {officialRefs.map((ref) => (
                <button
                  key={`${ref.key}-${ref.label}`}
                  type="button"
                  onClick={() => {
                    setFromCode("USD");
                    setToCode(ref.code);
                    setHistKey(ref.key);
                  }}
                  className={cn(
                    "inline-flex items-baseline gap-1.5 rounded-md border px-2.5 py-1 text-xs tabular-nums transition-colors",
                    histKey === ref.key
                      ? "border-foreground/30 bg-card font-medium text-foreground"
                      : "border-transparent bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <span>{ref.label}</span>
                  <span className="font-medium text-foreground">{ref.value}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Calm Summary Card */}
        <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
            <div className="grid min-w-0 gap-1">
              <span className="text-sm text-muted-foreground tabular-nums">
                {formatNumber(parsedAmount, locale, 2)} {fromCode} =
              </span>
              <output className="text-4xl font-semibold tracking-tight break-all tabular-nums">
                {formattedConverted} <span className="text-2xl font-normal text-muted-foreground">{toCode}</span>
              </output>
            </div>
            <CopyButton value={formatNumber(converted, locale, toMeta?.decimals ?? 2)} />
          </div>

          <dl className="grid gap-2 border-t pt-4 text-sm tabular-nums">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted-foreground">1 {fromCode}</dt>
              <dd className="font-medium">{formatNumber(unitRate, locale, 4)} {toCode}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted-foreground">1 {toCode}</dt>
              <dd className="font-medium">{formatNumber(inverseRate, locale, 4)} {fromCode}</dd>
            </div>
          </dl>

          <p className="text-xs text-pretty text-muted-foreground">
            {latest.offline ? t.offlineNote : t.liveNote(latest.updatedAt.slice(0, 10))}
          </p>
        </div>
      </div>

      {/* Historical Chart Section */}
      <section aria-labelledby={`${id}-history`} className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id={`${id}-history`} className="sr-only">{t.historyTitle}</h2>
            <Select items={seriesItems} value={histKey} onValueChange={(v) => v && setHistKey(v as HistoryKey)}>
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
              onValueChange={setDays}
              options={[
                { value: "7", label: "7D" },
                { value: "30", label: "1M" },
                { value: "90", label: "3M" },
                { value: "365", label: "1A" },
              ]}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={exportXlsx}>
              <FileSpreadsheetIcon />
              {t.downloadXlsx}
            </Button>
            <Button variant="outline" size="sm" onClick={exportCsv}>
              <DownloadIcon />
              CSV
            </Button>
          </div>
        </div>

        <div className="grid gap-4 rounded-xl border bg-card p-5">
          {activePoint && (
            <div className="flex flex-wrap items-baseline justify-between gap-2 tabular-nums">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="text-2xl font-semibold tracking-tight">
                  1 USD = {formatNumber(activePoint.rate, locale, histDecimals)} {histKey.replace(/_.*$/, "")}
                </span>
                {stats && (
                  <span className={cn("text-sm font-medium", up ? "text-success" : "text-destructive")}>
                    {up ? "+" : ""}
                    {formatNumber(stats.changePct, locale, 2)}%
                  </span>
                )}
                {activePoint.buy !== undefined && activePoint.sell !== undefined && (
                  <span className="text-xs text-muted-foreground">
                    {t.buy} {formatNumber(activePoint.buy, locale, histDecimals)} · {t.sell} {formatNumber(activePoint.sell, locale, histDecimals)}
                  </span>
                )}
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                {(loadingHist || loadingLatest) && <RefreshCwIcon className="size-3 animate-spin" />}
                {activePoint.date} · {history.source}
              </span>
            </div>
          )}

          {chart && (
            <svg
              viewBox={`0 0 ${CHART_W} ${CHART_H}`}
              role="img"
              aria-label={t.historyTitle}
              className="block h-56 w-full select-none"
              onMouseLeave={() => setHoverIdx(null)}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const relX = ((e.clientX - rect.left) / rect.width) * CHART_W;
                let best = 0;
                let bestDist = Infinity;
                chart.coords.forEach((c, idx) => {
                  const dist = Math.abs(c.x - relX);
                  if (dist < bestDist) {
                    bestDist = dist;
                    best = idx;
                  }
                });
                setHoverIdx(best);
              }}
            >
              <defs>
                <linearGradient id={`${id}-fx-area`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--brand)" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="var(--brand)" stopOpacity="0" />
                </linearGradient>
              </defs>
              {chart.yTicks.map((tick, idx) => (
                <g key={`yt-${idx}`}>
                  <line
                    x1={PAD_L}
                    y1={tick.y}
                    x2={CHART_W - PAD_R}
                    y2={tick.y}
                    stroke="currentColor"
                    strokeOpacity="0.08"
                  />
                  <text x={PAD_L - 8} y={tick.y + 4} textAnchor="end" fontSize="11" fill="currentColor" fillOpacity="0.5">
                    {formatNumber(tick.val, locale, histDecimals)}
                  </text>
                </g>
              ))}
              {chart.xTicks.map((tick, idx) => (
                <text
                  key={`xt-${idx}`}
                  x={tick.x}
                  y={CHART_H - 8}
                  textAnchor={idx === 0 ? "start" : idx === chart.xTicks.length - 1 ? "end" : "middle"}
                  fontSize="11"
                  fill="currentColor"
                  fillOpacity="0.5"
                >
                  {tick.label}
                </text>
              ))}
              <path d={chart.areaD} fill={`url(#${id}-fx-area)`} />
              <path d={chart.lineD} fill="none" stroke="var(--brand)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              {hoverIdx !== null && chart.coords[hoverIdx] && (
                <g>
                  <line
                    x1={chart.coords[hoverIdx].x}
                    y1={PAD_T}
                    x2={chart.coords[hoverIdx].x}
                    y2={PAD_T + chart.innerH}
                    stroke="currentColor"
                    strokeOpacity="0.2"
                    strokeDasharray="3 3"
                  />
                  <circle cx={chart.coords[hoverIdx].x} cy={chart.coords[hoverIdx].y} r="4.5" fill="var(--brand)" stroke="var(--card)" strokeWidth="2" />
                </g>
              )}
            </svg>
          )}

          {stats && (
            <div className="flex flex-wrap gap-x-6 gap-y-1 border-t pt-3 text-xs text-muted-foreground tabular-nums">
              <span>
                {t.minLabel}: <strong className="font-medium text-foreground">{formatNumber(stats.min, locale, histDecimals)}</strong> ({stats.minDate})
              </span>
              <span>
                {t.avgLabel}: <strong className="font-medium text-foreground">{formatNumber(stats.avg, locale, histDecimals)}</strong>
              </span>
              <span>
                {t.maxLabel}: <strong className="font-medium text-foreground">{formatNumber(stats.max, locale, histDecimals)}</strong> ({stats.maxDate})
              </span>
            </div>
          )}
        </div>

        {/* Collapsible Daily History Table */}
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-muted-foreground select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
            <ChevronRightIcon aria-hidden className="size-4 transition-transform duration-150 group-open:rotate-90" />
            <span>
              {t.historyTitle} ({history.points.length} {t.daysUnit})
            </span>
          </summary>
          <div tabIndex={0} role="region" aria-label={t.historyTitle} className="mt-3 max-h-72 overflow-auto rounded-xl border bg-card">
            <table className="w-full text-sm tabular-nums">
              <thead className="sticky top-0 bg-card text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5 text-left font-medium">{t.columns.date}</th>
                  {history.points.some((p) => p.buy !== undefined) && (
                    <>
                      <th scope="col" className="px-3.5 py-2.5 text-right font-medium">{t.columns.buy}</th>
                      <th scope="col" className="px-3.5 py-2.5 text-right font-medium">{t.columns.sell}</th>
                    </>
                  )}
                  <th scope="col" className="px-3.5 py-2.5 text-right font-medium">{t.columns.rate}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {[...history.points].reverse().slice(0, 60).map((p) => (
                  <tr key={p.date} className="hover:bg-muted/35">
                    <td className="px-3.5 py-2 text-muted-foreground">{p.date}</td>
                    {history.points.some((pt) => pt.buy !== undefined) && (
                      <>
                        <td className="px-3.5 py-2 text-right">{p.buy !== undefined ? formatNumber(p.buy, locale, histDecimals) : "—"}</td>
                        <td className="px-3.5 py-2 text-right">{p.sell !== undefined ? formatNumber(p.sell, locale, histDecimals) : "—"}</td>
                      </>
                    )}
                    <td className="px-3.5 py-2 text-right font-medium">{formatNumber(p.rate, locale, histDecimals)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    </div>
  );
}
