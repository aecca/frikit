import { useId, useMemo, useState } from "react";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { computeDescriptiveStats, computeLinearRegression, parseNumberSeries, parsePairs } from "./logic";

export default function StatsCalculator({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["stats-calculator"];
  const t = texts.ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [tab, setTab] = useState<"descriptive" | "regression">("descriptive");

  const [seriesText, setSeriesText] = useState("14, 18, 19, 21, 21, 24, 26, 27, 29, 31, 35, 38, 42");
  const [pairsText, setPairsText] = useState("1, 2.8\n2, 4.9\n3, 7.2\n4, 8.9\n5, 11.4\n6, 13.1\n7, 15.2");
  const [predictXText, setPredictXText] = useState("10");

  const values = useMemo(() => parseNumberSeries(seriesText), [seriesText]);
  const stats = useMemo(() => computeDescriptiveStats(values), [values]);

  const pairs = useMemo(() => parsePairs(pairsText), [pairsText]);
  const reg = useMemo(() => computeLinearRegression(pairs), [pairs]);
  const predictX = Number(predictXText);
  const predictedY = reg && Number.isFinite(predictX) ? reg.slope * predictX + reg.intercept : null;

  return (
    <div className="grid gap-8">
      <div>
        <SegmentedControl
          aria-label={t.modeLabel}
          value={tab}
          onValueChange={setTab}
          options={[
            { value: "descriptive", label: t.modes.descriptive },
            { value: "regression", label: t.modes.regression },
          ]}
        />
      </div>

      {tab === "descriptive" ? (
        <div className="grid gap-10">
          <div className="grid gap-10 md:grid-cols-2 md:gap-12">
            <div className="grid content-start gap-2">
              <Label htmlFor={`${id}-series`}>{t.seriesInputLabel}</Label>
              <Textarea
                id={`${id}-series`}
                rows={7}
                value={seriesText}
                onChange={(e) => setSeriesText(e.target.value)}
                className="font-mono text-sm leading-relaxed"
              />
              <p className="text-xs text-muted-foreground">{t.seriesHint}</p>
            </div>

            <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
              {stats ? (
                <>
                  <div className="grid gap-1">
                    <span className="text-sm text-muted-foreground">{t.mean}</span>
                    <output className="text-4xl font-semibold tracking-tight tabular-nums">
                      {formatNumber(stats.mean, locale, 4)}
                    </output>
                  </div>
                  <dl className="grid gap-2 border-t pt-4 text-sm tabular-nums">
                    {[
                      { label: t.median, value: formatNumber(stats.median, locale, 4) },
                      { label: t.stdSample, value: formatNumber(stats.stdSample, locale, 4) },
                      { label: t.count, value: String(stats.count) },
                      { label: `${t.min} / ${t.max}`, value: `${formatNumber(stats.min, locale, 4)} · ${formatNumber(stats.max, locale, 4)}` },
                      { label: "Q1 / Q3", value: `${formatNumber(stats.q1, locale, 2)} · ${formatNumber(stats.q3, locale, 2)}` },
                      { label: t.mode, value: stats.modes.length > 0 ? stats.modes.slice(0, 3).map((m) => formatNumber(m, locale, 2)).join(", ") : "—" },
                    ].map((row) => (
                      <div key={row.label} className="flex items-baseline justify-between gap-4">
                        <dt className="text-muted-foreground">{row.label}</dt>
                        <dd className="font-medium">{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">{t.emptyData}</p>
              )}
            </div>
          </div>

          {stats && (
            <section className="grid gap-6 rounded-xl border bg-card p-5 sm:p-6">
              <div className="grid gap-2">
                <h2 className="text-sm font-medium text-muted-foreground">{t.histogramTitle}</h2>
                <svg viewBox="0 0 680 200" role="img" aria-label={t.histogramTitle} className="h-44 w-full">
                  {(() => {
                    const maxC = Math.max(1, ...stats.bins.map((b) => b.count));
                    const slot = 640 / stats.bins.length;
                    return stats.bins.map((bin, i) => {
                      const barW = Math.max(8, slot - 6);
                      const barH = (bin.count / maxC) * 150;
                      const x = 20 + i * slot + 3;
                      const y = 170 - barH;
                      return (
                        <g key={`bin-${i}`}>
                          <rect x={x} y={y} width={barW} height={barH} rx="3" fill="var(--chart-1)" />
                          {bin.count > 0 && (
                            <text x={x + barW / 2} y={y - 5} textAnchor="middle" fontSize="11" fontWeight="500" fill="currentColor">
                              {bin.count}
                            </text>
                          )}
                          <text x={x + barW / 2} y={188} textAnchor="middle" fontSize="10" fill="currentColor" fillOpacity="0.55">
                            {formatNumber(bin.start, locale, 1)}
                          </text>
                        </g>
                      );
                    });
                  })()}
                </svg>
              </div>

              <div className="grid gap-2 border-t pt-5">
                <h2 className="text-sm font-medium text-muted-foreground">{t.boxplotTitle}</h2>
                <svg viewBox="0 0 680 72" role="img" aria-label={t.boxplotTitle} className="h-16 w-full">
                  {(() => {
                    const span = Math.max(1e-9, stats.max - stats.min);
                    const px = (v: number) => 36 + ((v - stats.min) / span) * 608;
                    const xMin = px(stats.min);
                    const xQ1 = px(stats.q1);
                    const xMed = px(stats.median);
                    const xQ3 = px(stats.q3);
                    const xMax = px(stats.max);
                    return (
                      <g>
                        <line x1={xMin} y1={32} x2={xMax} y2={32} stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.75" />
                        <line x1={xMin} y1={20} x2={xMin} y2={44} stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.75" />
                        <line x1={xMax} y1={20} x2={xMax} y2={44} stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.75" />
                        <rect x={xQ1} y={17} width={Math.max(4, xQ3 - xQ1)} height={30} rx="4" fill="var(--brand)" fillOpacity="0.18" stroke="var(--brand)" strokeWidth="1.75" />
                        <line x1={xMed} y1={17} x2={xMed} y2={47} stroke="var(--brand)" strokeWidth="2.5" />
                        {[
                          { x: xMin, label: stats.min },
                          { x: xMed, label: stats.median },
                          { x: xMax, label: stats.max },
                        ].map((m, idx) => (
                          <text key={`bm-${idx}`} x={m.x} y={64} textAnchor="middle" fontSize="10.5" fill="currentColor" fillOpacity="0.6">
                            {formatNumber(m.label, locale, 2)}
                          </text>
                        ))}
                      </g>
                    );
                  })()}
                </svg>
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="grid gap-10">
          <div className="grid gap-10 md:grid-cols-2 md:gap-12">
            <div className="grid content-start gap-5">
              <div className="grid gap-2">
                <Label htmlFor={`${id}-pairs`}>{t.pairsInputLabel}</Label>
                <Textarea
                  id={`${id}-pairs`}
                  rows={7}
                  value={pairsText}
                  onChange={(e) => setPairsText(e.target.value)}
                  className="font-mono text-sm leading-relaxed"
                />
                <p className="text-xs text-muted-foreground">{t.pairsHint}</p>
              </div>

              {reg && (
                <div className="flex items-center gap-3 border-t pt-4">
                  <Label htmlFor={`${id}-px`} className="shrink-0 text-sm font-normal text-muted-foreground">
                    {t.predictHeading} (x)
                  </Label>
                  <Input id={`${id}-px`} value={predictXText} onChange={(e) => setPredictXText(e.target.value)} className="w-28 font-mono" />
                  <span className="ml-auto font-mono text-sm font-semibold tabular-nums">
                    ŷ = {predictedY !== null ? formatNumber(predictedY, locale, 4) : "—"}
                  </span>
                </div>
              )}
            </div>

            <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
              {reg ? (
                <>
                  <div className="grid gap-1">
                    <span className="text-sm text-muted-foreground">{t.equationLabel}</span>
                    <output className="font-mono text-2xl font-semibold tracking-tight tabular-nums">
                      ŷ = {formatNumber(reg.slope, locale, 4)}x {reg.intercept >= 0 ? "+" : "−"} {formatNumber(Math.abs(reg.intercept), locale, 4)}
                    </output>
                  </div>
                  <dl className="grid gap-2.5 border-t pt-4 text-sm tabular-nums">
                    <div className="flex items-baseline justify-between gap-4">
                      <dt className="text-muted-foreground">R² ({t.fitLabel})</dt>
                      <dd className="font-mono font-medium">{formatNumber(reg.r2, locale, 5)}</dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-4">
                      <dt className="text-muted-foreground">{t.pearsonLabel} (r)</dt>
                      <dd className="font-mono font-medium">{formatNumber(reg.r, locale, 5)}</dd>
                    </div>
                  </dl>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">{t.emptyPairs}</p>
              )}
            </div>
          </div>

          {reg && (
            <section className="grid gap-3 rounded-xl border bg-card p-5 sm:p-6">
              <h2 className="text-sm font-medium text-muted-foreground">{t.scatterTitle}</h2>
              <svg viewBox="0 0 680 260" role="img" aria-label={t.scatterTitle} className="h-60 w-full">
                {(() => {
                  const xs = reg.points.map((p) => p.x);
                  const ys = reg.points.map((p) => p.y);
                  const xLo = Math.min(...xs);
                  const xHi = Math.max(...xs);
                  const yLo = Math.min(...ys, reg.slope * xLo + reg.intercept, reg.slope * xHi + reg.intercept);
                  const yHi = Math.max(...ys, reg.slope * xLo + reg.intercept, reg.slope * xHi + reg.intercept);
                  const padX = Math.max(0.5, (xHi - xLo) * 0.1);
                  const padY = Math.max(0.5, (yHi - yLo) * 0.14);
                  const sx = (x: number) => 40 + ((x - (xLo - padX)) / Math.max(1e-9, xHi - xLo + padX * 2)) * 612;
                  const sy = (y: number) => 230 - ((y - (yLo - padY)) / Math.max(1e-9, yHi - yLo + padY * 2)) * 208;
                  const x1 = xLo - padX * 0.4;
                  const x2 = xHi + padX * 0.4;
                  return (
                    <g>
                      <line x1={40} y1={230} x2={652} y2={230} stroke="currentColor" strokeOpacity="0.18" />
                      <line x1={40} y1={22} x2={40} y2={230} stroke="currentColor" strokeOpacity="0.18" />
                      <line
                        x1={sx(x1)}
                        y1={sy(reg.slope * x1 + reg.intercept)}
                        x2={sx(x2)}
                        y2={sy(reg.slope * x2 + reg.intercept)}
                        stroke="var(--brand)"
                        strokeWidth="2.2"
                      />
                      {reg.points.map((p, idx) => (
                        <circle key={`pt-${idx}`} cx={sx(p.x)} cy={sy(p.y)} r="4.5" fill="var(--chart-1)" stroke="var(--card)" strokeWidth="1.5" />
                      ))}
                    </g>
                  );
                })()}
              </svg>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
