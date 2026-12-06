import { cn } from "cn";
import { ArrowLeftRightIcon, DownloadIcon, FileSpreadsheetIcon, RefreshCwIcon, TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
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
const CHART_H = 260;
const PAD_L = 56;
const PAD_R = 16;
const PAD_T = 18;
const PAD_B = 34;

export default function CurrencyConverter({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["currency-converter"];
  const t = texts.ui;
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
      .catch(() => {
        // Keep bundled reference snapshot offline
      })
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

  // Apply official buy/sell override when converting PEN or BRL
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

  // Chart geometry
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
  const up = (stats?.changeAbs ?? 0) >= 0;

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

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-4">
        {/* Official LATAM Quotes Strip */}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {latest.official.pen && (
            <button
              type="button"
              onClick={() => {
                setFromCode("USD");
                setToCode("PEN");
                setHistKey("PEN");
              }}
              className={cn(
                "grid gap-0.5 rounded-xl border bg-card p-3 text-left transition-colors hover:border-foreground/30",
                histKey === "PEN" && "border-foreground/40 ring-1 ring-foreground/10",
              )}
            >
              <span className="text-xs text-muted-foreground">🇵🇪 Perú · BCRP</span>
              <span className="text-sm font-semibold tabular-nums">
                {t.buy} {formatNumber(latest.official.pen.buy, locale, 3)} · {t.sell} {formatNumber(latest.official.pen.sell, locale, 3)}
              </span>
            </button>
          )}
          {latest.official.brl && (
            <button
              type="button"
              onClick={() => {
                setFromCode("USD");
                setToCode("BRL");
                setHistKey("BRL");
              }}
              className={cn(
                "grid gap-0.5 rounded-xl border bg-card p-3 text-left transition-colors hover:border-foreground/30",
                histKey === "BRL" && "border-foreground/40 ring-1 ring-foreground/10",
              )}
            >
              <span className="text-xs text-muted-foreground">🇧🇷 Brasil · BCB PTAX</span>
              <span className="text-sm font-semibold tabular-nums">
                R$ {formatNumber(latest.official.brl.sell, locale, 3)}
              </span>
            </button>
          )}
          {latest.official.cop && (
            <button
              type="button"
              onClick={() => {
                setFromCode("USD");
                setToCode("COP");
                setHistKey("COP");
              }}
              className={cn(
                "grid gap-0.5 rounded-xl border bg-card p-3 text-left transition-colors hover:border-foreground/30",
                histKey === "COP" && "border-foreground/40 ring-1 ring-foreground/10",
              )}
            >
              <span className="text-xs text-muted-foreground">🇨🇴 Colombia · TRM</span>
              <span className="text-sm font-semibold tabular-nums">
                $ {formatNumber(latest.official.cop.rate, locale, 2)}
              </span>
            </button>
          )}
          {latest.official.clp && (
            <button
              type="button"
              onClick={() => {
                setFromCode("USD");
                setToCode("CLP");
                setHistKey("CLP");
              }}
              className={cn(
                "grid gap-0.5 rounded-xl border bg-card p-3 text-left transition-colors hover:border-foreground/30",
                histKey === "CLP" && "border-foreground/40 ring-1 ring-foreground/10",
              )}
            >
              <span className="text-xs text-muted-foreground">🇨🇱 Chile · Observado</span>
              <span className="text-sm font-semibold tabular-nums">
                $ {formatNumber(latest.official.clp.rate, locale, 2)}
              </span>
            </button>
          )}
        </div>

        {/* Argentina Quotes row if available */}
        {latest.official.ars && latest.official.ars.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card/70 px-3.5 py-2.5 text-xs">
            <span className="font-medium text-muted-foreground">🇦🇷 Argentina:</span>
            {latest.official.ars.map((q) => (
              <button
                key={q.casa}
                type="button"
                onClick={() => {
                  setFromCode("USD");
                  setToCode("ARS");
                  setHistKey(q.casa === "blue" ? "ARS_BLUE" : q.casa === "bolsa" ? "ARS_MEP" : "ARS");
                }}
                className="inline-flex items-center gap-1.5 rounded-full border bg-background px-2.5 py-1 tabular-nums transition-colors hover:border-foreground/30"
              >
                <span className="font-medium">{q.nombre}</span>
                <span className="text-muted-foreground">
                  {formatNumber(q.buy, locale, 0)} / {formatNumber(q.sell, locale, 0)}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Historical SVG Chart Card */}
        <section aria-label={t.historyTitle} className="grid gap-3 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label={t.seriesLabel}
                value={histKey}
                onChange={(e) => setHistKey(e.target.value as HistoryKey)}
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm font-medium"
              >
                {historyOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    USD → {opt.label}
                  </option>
                ))}
              </select>
              {stats && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums",
                    up ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400" : "bg-rose-500/12 text-rose-700 dark:text-rose-400",
                  )}
                >
                  {up ? <TrendingUpIcon className="size-3.5" /> : <TrendingDownIcon className="size-3.5" />}
                  {up ? "+" : ""}
                  {formatNumber(stats.changePct, locale, 2)}%
                </span>
              )}
            </div>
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

          {activePoint && (
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-baseline gap-2 tabular-nums">
                <span className="text-xl font-semibold tracking-tight">
                  1 USD = {formatNumber(activePoint.rate, locale, histDecimals)} {histKey.replace(/_.*$/, "")}
                </span>
                {activePoint.buy !== undefined && activePoint.sell !== undefined && (
                  <span className="text-muted-foreground">
                    ({t.buy} {formatNumber(activePoint.buy, locale, histDecimals)} · {t.sell} {formatNumber(activePoint.sell, locale, histDecimals)})
                  </span>
                )}
              </div>
              <span className="text-muted-foreground tabular-nums">
                {activePoint.date} · {history.source}
              </span>
            </div>
          )}

          {chart && (
            <div className="relative overflow-hidden rounded-lg border bg-background/60">
              <svg
                viewBox={`0 0 ${CHART_W} ${CHART_H}`}
                role="img"
                aria-label={t.historyTitle}
                className="block h-60 w-full select-none"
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
                  <linearGradient id="fx-area" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--brand)" stopOpacity="0.26" />
                    <stop offset="100%" stopColor="var(--brand)" stopOpacity="0.02" />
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
                      strokeOpacity="0.1"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={PAD_L - 8}
                      y={tick.y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill="currentColor"
                      fillOpacity="0.55"
                    >
                      {formatNumber(tick.val, locale, histDecimals)}
                    </text>
                  </g>
                ))}
                {chart.xTicks.map((tick, idx) => (
                  <text
                    key={`xt-${idx}`}
                    x={tick.x}
                    y={CHART_H - 10}
                    textAnchor={idx === 0 ? "start" : idx === chart.xTicks.length - 1 ? "end" : "middle"}
                    fontSize="11"
                    fill="currentColor"
                    fillOpacity="0.55"
                  >
                    {tick.label}
                  </text>
                ))}
                <path d={chart.areaD} fill="url(#fx-area)" />
                <path d={chart.lineD} fill="none" stroke="var(--brand)" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
                {hoverIdx !== null && chart.coords[hoverIdx] && (
                  <g>
                    <line
                      x1={chart.coords[hoverIdx].x}
                      y1={PAD_T}
                      x2={chart.coords[hoverIdx].x}
                      y2={PAD_T + chart.innerH}
                      stroke="var(--brand)"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                    <circle cx={chart.coords[hoverIdx].x} cy={chart.coords[hoverIdx].y} r="5" fill="var(--brand)" stroke="#fff" strokeWidth="2" />
                  </g>
                )}
              </svg>
              {(loadingHist || loadingLatest) && (
                <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-background/90 px-2 py-0.5 text-[11px] text-muted-foreground shadow-xs">
                  <RefreshCwIcon className="size-3 animate-spin" />
                  {t.updating}
                </span>
              )}
            </div>
          )}

          {stats && (
            <dl className="grid grid-cols-3 gap-2 text-xs tabular-nums">
              <div className="rounded-lg border bg-background p-2.5">
                <dt className="text-muted-foreground">{t.minLabel}</dt>
                <dd className="mt-0.5 text-sm font-semibold">{formatNumber(stats.min, locale, histDecimals)}</dd>
                <dd className="text-[11px] text-muted-foreground">{stats.minDate}</dd>
              </div>
              <div className="rounded-lg border bg-background p-2.5">
                <dt className="text-muted-foreground">{t.avgLabel}</dt>
                <dd className="mt-0.5 text-sm font-semibold">{formatNumber(stats.avg, locale, histDecimals)}</dd>
                <dd className="text-[11px] text-muted-foreground">{history.points.length} {t.daysUnit}</dd>
              </div>
              <div className="rounded-lg border bg-background p-2.5">
                <dt className="text-muted-foreground">{t.maxLabel}</dt>
                <dd className="mt-0.5 text-sm font-semibold">{formatNumber(stats.max, locale, histDecimals)}</dd>
                <dd className="text-[11px] text-muted-foreground">{stats.maxDate}</dd>
              </div>
            </dl>
          )}
        </section>

        {/* Recent History Table */}
        <div className="max-h-56 overflow-auto rounded-xl border bg-card">
          <table className="w-full border-collapse text-xs tabular-nums">
            <thead className="sticky top-0 bg-muted/95 backdrop-blur">
              <tr>
                <th className="border-b px-3 py-2 text-left font-semibold">{t.columns.date}</th>
                {history.points.some((p) => p.buy !== undefined) && (
                  <>
                    <th className="border-b px-3 py-2 text-right font-semibold">{t.columns.buy}</th>
                    <th className="border-b px-3 py-2 text-right font-semibold">{t.columns.sell}</th>
                  </>
                )}
                <th className="border-b px-3 py-2 text-right font-semibold">{t.columns.rate}</th>
              </tr>
            </thead>
            <tbody>
              {[...history.points].reverse().slice(0, 45).map((p) => (
                <tr key={p.date} className="border-b last:border-b-0 hover:bg-muted/35">
                  <td className="px-3 py-1.5 text-muted-foreground">{p.date}</td>
                  {history.points.some((pt) => pt.buy !== undefined) && (
                    <>
                      <td className="px-3 py-1.5 text-right">{p.buy !== undefined ? formatNumber(p.buy, locale, histDecimals) : "—"}</td>
                      <td className="px-3 py-1.5 text-right">{p.sell !== undefined ? formatNumber(p.sell, locale, histDecimals) : "—"}</td>
                    </>
                  )}
                  <td className="px-3 py-1.5 text-right font-medium">{formatNumber(p.rate, locale, histDecimals)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.converterHeading}>
          <div className="grid gap-2">
            <Label className="text-xs font-normal text-muted-foreground">{t.amountLabel}</Label>
            <NumberField value={amountText} onChange={setAmountText} className="w-full text-left text-base font-medium" />
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <div className="grid gap-1">
              <Label className="text-xs font-normal text-muted-foreground">{t.fromLabel}</Label>
              <select
                value={fromCode}
                onChange={(e) => setFromCode(e.target.value)}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm font-medium"
              >
                {featuredCurrencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code}
                  </option>
                ))}
              </select>
            </div>
            <Button variant="outline" size="icon-sm" aria-label={t.swap} onClick={swap} className="mb-0.5">
              <ArrowLeftRightIcon className="size-4" />
            </Button>
            <div className="grid gap-1">
              <Label className="text-xs font-normal text-muted-foreground">{t.toLabel}</Label>
              <select
                value={toCode}
                onChange={(e) => {
                  const next = e.target.value;
                  setToCode(next);
                  if (historyOptions.some((o) => o.key === next)) setHistKey(next as HistoryKey);
                }}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm font-medium"
              >
                {featuredCurrencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(fromCode === "PEN" || toCode === "PEN" || fromCode === "BRL" || toCode === "BRL") && (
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
          )}

          <div className="grid gap-1 rounded-xl border bg-background p-4">
            <span className="text-xs text-muted-foreground">
              {formatNumber(parsedAmount, locale, 2)} {fromCode} =
            </span>
            <output className="text-3xl font-semibold tracking-tight tabular-nums">
              {toMeta?.symbol ?? ""} {formatNumber(converted, locale, toMeta?.decimals ?? 2)} {toCode}
            </output>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              1 {fromCode} = {formatNumber(unitRate, locale, 4)} {toCode}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              1 {toCode} = {formatNumber(inverseRate, locale, 4)} {fromCode}
            </p>
          </div>

          <p className="text-[11.5px] text-pretty text-muted-foreground">
            {latest.offline ? t.offlineNote : t.liveNote(latest.updatedAt.slice(0, 10))}
          </p>
        </PanelGroup>

        <PanelResult>
          <Button size="lg" className="w-full" onClick={exportXlsx}>
            <FileSpreadsheetIcon />
            {t.downloadXlsx}
          </Button>
          <Button variant="outline" size="sm" className="w-full" onClick={exportCsv}>
            <DownloadIcon />
            CSV
          </Button>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
