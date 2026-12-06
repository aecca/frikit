import { useMemo, useState } from "react";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, Panel, PanelGroup, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { computeDescriptiveStats, computeLinearRegression, parseNumberSeries, parsePairs } from "./logic";

export default function StatsCalculator({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["stats-calculator"];
  const t = texts.ui;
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
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-4">
        <SegmentedControl
          aria-label={t.modeLabel}
          value={tab}
          onValueChange={setTab}
          options={[
            { value: "descriptive", label: t.modes.descriptive },
            { value: "regression", label: t.modes.regression },
          ]}
        />

        {tab === "descriptive" ? (
          stats ? (
            <>
              <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 tabular-nums">
                {[
                  { label: t.mean, value: formatNumber(stats.mean, locale, 4) },
                  { label: t.median, value: formatNumber(stats.median, locale, 4) },
                  { label: t.stdSample, value: formatNumber(stats.stdSample, locale, 4) },
                  { label: t.count, value: String(stats.count) },
                  { label: t.min, value: formatNumber(stats.min, locale, 4) },
                  { label: "Q1 / Q3", value: `${formatNumber(stats.q1, locale, 2)} / ${formatNumber(stats.q3, locale, 2)}` },
                  { label: t.max, value: formatNumber(stats.max, locale, 4) },
                  { label: t.mode, value: stats.modes.length > 0 ? stats.modes.slice(0, 2).map((m) => formatNumber(m, locale, 2)).join(", ") : "—" },
                ].map((kpi) => (
                  <div key={kpi.label} className="rounded-xl border bg-card p-3">
                    <dt className="text-xs text-muted-foreground">{kpi.label}</dt>
                    <dd className="mt-1 font-mono text-base font-semibold">{kpi.value}</dd>
                  </div>
                ))}
              </dl>

              {/* Histogram SVG */}
              <section className="grid gap-2 rounded-xl border bg-card p-4">
                <h2 className="text-xs font-semibold">{t.histogramTitle}</h2>
                <svg viewBox="0 0 680 210" role="img" aria-label={t.histogramTitle} className="h-48 w-full">
                  {(() => {
                    const maxC = Math.max(1, ...stats.bins.map((b) => b.count));
                    const slot = 640 / stats.bins.length;
                    return stats.bins.map((bin, i) => {
                      const barW = Math.max(8, slot - 6);
                      const barH = (bin.count / maxC) * 160;
                      const x = 20 + i * slot + 3;
                      const y = 178 - barH;
                      return (
                        <g key={`bin-${i}`}>
                          <rect x={x} y={y} width={barW} height={barH} rx="4" fill="var(--chart-1)" />
                          {bin.count > 0 && (
                            <text x={x + barW / 2} y={y - 5} textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
                              {bin.count}
                            </text>
                          )}
                          <text x={x + barW / 2} y={196} textAnchor="middle" fontSize="10" fill="currentColor" fillOpacity="0.6">
                            {formatNumber(bin.start, locale, 1)}
                          </text>
                        </g>
                      );
                    });
                  })()}
                </svg>
              </section>

              {/* Box-Plot SVG */}
              <section className="grid gap-2 rounded-xl border bg-card p-4">
                <h2 className="text-xs font-semibold">{t.boxplotTitle}</h2>
                <svg viewBox="0 0 680 76" role="img" aria-label={t.boxplotTitle} className="h-18 w-full">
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
                        <line x1={xMin} y1={34} x2={xMax} y2={34} stroke="currentColor" strokeOpacity="0.45" strokeWidth="2" />
                        <line x1={xMin} y1={22} x2={xMin} y2={46} stroke="currentColor" strokeWidth="2" />
                        <line x1={xMax} y1={22} x2={xMax} y2={46} stroke="currentColor" strokeWidth="2" />
                        <rect x={xQ1} y={18} width={Math.max(4, xQ3 - xQ1)} height={32} rx="4" fill="var(--brand)" fillOpacity="0.22" stroke="var(--brand)" strokeWidth="2" />
                        <line x1={xMed} y1={18} x2={xMed} y2={50} stroke="var(--brand)" strokeWidth="3" />
                        {[
                          { x: xMin, label: stats.min },
                          { x: xMed, label: stats.median },
                          { x: xMax, label: stats.max },
                        ].map((m, idx) => (
                          <text key={`bm-${idx}`} x={m.x} y={68} textAnchor="middle" fontSize="10.5" fill="currentColor" fillOpacity="0.65">
                            {formatNumber(m.label, locale, 2)}
                          </text>
                        ))}
                      </g>
                    );
                  })()}
                </svg>
              </section>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{t.emptyData}</p>
          )
        ) : reg ? (
          <>
            <dl className="grid gap-3 sm:grid-cols-3 tabular-nums">
              <div className="rounded-xl border bg-card p-3.5">
                <dt className="text-xs text-muted-foreground">{t.equationLabel}</dt>
                <dd className="mt-1 font-mono text-sm font-semibold">
                  ŷ = {formatNumber(reg.slope, locale, 4)}x {reg.intercept >= 0 ? "+" : "−"} {formatNumber(Math.abs(reg.intercept), locale, 4)}
                </dd>
              </div>
              <div className="rounded-xl border bg-card p-3.5">
                <dt className="text-xs text-muted-foreground">R² ({t.fitLabel})</dt>
                <dd className="mt-1 font-mono text-xl font-semibold">{formatNumber(reg.r2, locale, 5)}</dd>
              </div>
              <div className="rounded-xl border bg-card p-3.5">
                <dt className="text-xs text-muted-foreground">{t.pearsonLabel} (r)</dt>
                <dd className="mt-1 font-mono text-xl font-semibold">{formatNumber(reg.r, locale, 5)}</dd>
              </div>
            </dl>

            {/* Scatter Plot + Regression Line SVG */}
            <section className="grid gap-2 rounded-xl border bg-card p-4">
              <h2 className="text-xs font-semibold">{t.scatterTitle}</h2>
              <svg viewBox="0 0 680 280" role="img" aria-label={t.scatterTitle} className="h-64 w-full">
                {(() => {
                  const xs = reg.points.map((p) => p.x);
                  const ys = reg.points.map((p) => p.y);
                  const xLo = Math.min(...xs);
                  const xHi = Math.max(...xs);
                  const yLo = Math.min(...ys, reg.slope * xLo + reg.intercept, reg.slope * xHi + reg.intercept);
                  const yHi = Math.max(...ys, reg.slope * xLo + reg.intercept, reg.slope * xHi + reg.intercept);
                  const padX = Math.max(0.5, (xHi - xLo) * 0.1);
                  const padY = Math.max(0.5, (yHi - yLo) * 0.14);
                  const sx = (x: number) => 48 + ((x - (xLo - padX)) / Math.max(1e-9, xHi - xLo + padX * 2)) * 612;
                  const sy = (y: number) => 244 - ((y - (yLo - padY)) / Math.max(1e-9, yHi - yLo + padY * 2)) * 224;
                  const x1 = xLo - padX * 0.4;
                  const x2 = xHi + padX * 0.4;
                  return (
                    <g>
                      <line x1={48} y1={244} x2={660} y2={244} stroke="currentColor" strokeOpacity="0.25" />
                      <line x1={48} y1={20} x2={48} y2={244} stroke="currentColor" strokeOpacity="0.25" />
                      <line
                        x1={sx(x1)}
                        y1={sy(reg.slope * x1 + reg.intercept)}
                        x2={sx(x2)}
                        y2={sy(reg.slope * x2 + reg.intercept)}
                        stroke="var(--brand)"
                        strokeWidth="2.5"
                      />
                      {reg.points.map((p, idx) => (
                        <circle key={`pt-${idx}`} cx={sx(p.x)} cy={sy(p.y)} r="5" fill="var(--chart-1)" stroke="#fff" strokeWidth="1.5" />
                      ))}
                    </g>
                  );
                })()}
              </svg>
            </section>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{t.emptyPairs}</p>
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        {tab === "descriptive" ? (
          <PanelGroup label={t.seriesInputLabel}>
            <Textarea rows={10} value={seriesText} onChange={(e) => setSeriesText(e.target.value)} className="font-mono text-xs" />
            <p className="text-xs text-muted-foreground">{t.seriesHint}</p>
          </PanelGroup>
        ) : (
          <>
            <PanelGroup label={t.pairsInputLabel}>
              <Textarea rows={10} value={pairsText} onChange={(e) => setPairsText(e.target.value)} className="font-mono text-xs" />
              <p className="text-xs text-muted-foreground">{t.pairsHint}</p>
            </PanelGroup>
            {reg && (
              <PanelGroup label={t.predictHeading}>
                <div className="flex items-center gap-2">
                  <Label className="font-mono text-xs">x =</Label>
                  <Input value={predictXText} onChange={(e) => setPredictXText(e.target.value)} className="h-8 font-mono text-xs" />
                </div>
                <p className="rounded-lg border bg-background px-3 py-2 font-mono text-sm font-semibold tabular-nums">
                  ŷ = {predictedY !== null ? formatNumber(predictedY, locale, 4) : "—"}
                </p>
              </PanelGroup>
            )}
          </>
        )}
      </Panel>
    </Workspace>
  );
}
