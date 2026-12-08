import { useId, useMemo, useState } from "react";
import { Chart, GridY, gutter, LegendItem, TicksX, tickCount } from "~/components/chart";
import { LinkButton } from "~/components/link-button";
import { NumberField } from "~/components/number-field";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { niceScale, tickFormat } from "~/lib/chart";
import { useLinkState } from "~/lib/link-state";
import { parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { linkFields, linkValues, start, type Tab, valuesFrom } from "./link";
import { type Coefficient, type DescriptiveStats, type Regression, readPairs, readSeries, regress, summarize } from "./logic";

type Texts = Messages["tools"]["stats-calculator"]["ui"];
type Show = (value: number | null) => string;

function statFormat(locale: string): Show {
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 4 });
  const small = new Intl.NumberFormat(locale, { maximumSignificantDigits: 5 });
  const tiny = new Intl.NumberFormat(locale, { notation: "scientific", maximumSignificantDigits: 3 });
  return (value) => {
    if (value === null) return "—";
    const size = Math.abs(value);
    if (size === 0) return whole.format(0);
    if (size < 1e-4) return tiny.format(value);
    return size < 1 ? small.format(value) : whole.format(value);
  };
}

function shortList(items: string[], locale: string, quote = false) {
  const [open, close] = locale.startsWith("en") ? ["\u201c", "\u201d"] : ["\u00ab", "\u00bb"];
  const shown = items.slice(0, 6).map((item) => (quote ? `${open}${item}${close}` : item));
  return new Intl.ListFormat(locale, { type: "conjunction" }).format(items.length > 6 ? [...shown, "…"] : shown);
}

function Rows({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <dl className="grid gap-2 text-sm tabular-nums">
      {rows.map((row) => (
        <div key={row.label} className="flex items-baseline justify-between gap-4">
          <dt className="text-muted-foreground">{row.label}</dt>
          <dd className="text-right font-medium">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Notes({ notes }: { notes: string[] }) {
  if (notes.length === 0) return null;
  return (
    <ul className="grid gap-1.5 border-t pt-4 text-sm text-pretty text-muted-foreground">
      {notes.map((note) => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  );
}

function Histogram({ stats, locale, label }: { stats: DescriptiveStats; locale: string; label: string }) {
  const top = Math.max(1, ...stats.bins.map((bin) => bin.count));
  const y = niceScale(0, top, 4);
  const yTicks = y.ticks.filter(Number.isInteger);
  const yFormat = tickFormat(yTicks, locale);
  const left = gutter(yTicks.map(yFormat));
  const height = 220;
  const bottom = height - 24;
  const flat = stats.bins.length === 1 && stats.bins[0].start === stats.bins[0].end;
  return (
    <Chart label={label} height={height}>
      {(width) => {
        const right = width - 8;
        const room = tickCount(right - left, 56);
        const xScale = flat ? niceScale(stats.min, stats.max, room) : null;
        const edges = xScale ? xScale.ticks : [stats.bins[0].start, ...stats.bins.map((bin) => bin.end)];
        const low = edges[0];
        const high = edges[edges.length - 1];
        const sx = (value: number) => left + ((value - low) / (high - low)) * (right - left);
        const sy = (value: number) => bottom - (value / y.max) * (bottom - 12);
        const every = Math.ceil(edges.length / (room + 1));
        const xTicks = edges.filter((_, i) => i % every === 0 || i === edges.length - 1);
        const xFormat = tickFormat(edges, locale);
        const step = edges[1] - edges[0];
        const bars = flat ? [{ start: stats.min - step / 2, end: stats.min + step / 2, count: stats.count }] : stats.bins;
        return (
          <g>
            <GridY ticks={yTicks} y={sy} left={left} right={right} format={yFormat} />
            {bars.map((bin) => {
              const x = sx(bin.start) + 1;
              const barWidth = Math.max(2, sx(bin.end) - sx(bin.start) - 2);
              return (
                <g key={bin.start}>
                  <rect x={x} y={sy(bin.count)} width={barWidth} height={bottom - sy(bin.count)} rx="2" fill="var(--chart-1)">
                    <title>{`${xFormat(bin.start)} – ${xFormat(bin.end)}: ${bin.count}`}</title>
                  </rect>
                  {bin.count > 0 && barWidth >= 14 && (
                    <text x={x + barWidth / 2} y={sy(bin.count) - 5} textAnchor="middle" fontWeight="500" fill="currentColor">
                      {bin.count}
                    </text>
                  )}
                </g>
              );
            })}
            <TicksX ticks={xTicks} x={sx} y={bottom + 6} format={xFormat} />
          </g>
        );
      }}
    </Chart>
  );
}

function BoxPlot({ stats, locale, label }: { stats: DescriptiveStats; locale: string; label: string }) {
  const show = statFormat(locale);
  return (
    <Chart label={label} height={96}>
      {(width) => {
        const left = 16;
        const right = width - 16;
        const scale = niceScale(stats.min, stats.max, tickCount(right - left));
        const format = tickFormat(scale.ticks, locale);
        const sx = (value: number) => left + ((value - scale.min) / (scale.max - scale.min)) * (right - left);
        const mid = 34;
        const parts = [show(stats.min), `Q1 ${show(stats.q1)}`, show(stats.median), `Q3 ${show(stats.q3)}`, show(stats.max)];
        return (
          <g>
            <title>{parts.join(" · ")}</title>
            <TicksX ticks={scale.ticks} x={sx} y={70} format={format} grid={{ top: 8, bottom: 64 }} />
            <line x1={sx(stats.min)} x2={sx(stats.max)} y1={mid} y2={mid} stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" />
            <line x1={sx(stats.min)} x2={sx(stats.min)} y1={mid - 11} y2={mid + 11} stroke="currentColor" strokeOpacity="0.7" strokeWidth="1.5" />
            <line x1={sx(stats.max)} x2={sx(stats.max)} y1={mid - 11} y2={mid + 11} stroke="currentColor" strokeOpacity="0.7" strokeWidth="1.5" />
            <rect
              x={sx(stats.q1)}
              y={mid - 16}
              width={Math.max(2, sx(stats.q3) - sx(stats.q1))}
              height={32}
              rx="3"
              fill="var(--brand)"
              fillOpacity="0.16"
              stroke="var(--brand)"
              strokeWidth="1.5"
            />
            <line x1={sx(stats.median)} x2={sx(stats.median)} y1={mid - 16} y2={mid + 16} stroke="var(--brand)" strokeWidth="2.5" />
          </g>
        );
      }}
    </Chart>
  );
}

function Scatter({ fit, locale, label }: { fit: Regression; locale: string; label: string }) {
  const xs = fit.residuals.map((point) => point.x);
  const xLow = Math.min(...xs);
  const xHigh = Math.max(...xs);
  const line = (x: number) => fit.intercept.value + fit.slope.value * x;
  const ys = [...fit.residuals.map((point) => point.y), line(xLow), line(xHigh)];
  const y = niceScale(Math.min(...ys), Math.max(...ys), 5);
  const yFormat = tickFormat(y.ticks, locale);
  const left = gutter(y.ticks.map(yFormat));
  const height = 280;
  const bottom = height - 24;
  return (
    <Chart label={label} height={height}>
      {(width) => {
        const right = width - 12;
        const x = niceScale(xLow, xHigh, tickCount(right - left));
        const xFormat = tickFormat(x.ticks, locale);
        const sx = (value: number) => left + ((value - x.min) / (x.max - x.min)) * (right - left);
        const sy = (value: number) => bottom - ((value - y.min) / (y.max - y.min)) * (bottom - 10);
        return (
          <g>
            <GridY ticks={y.ticks} y={sy} left={left} right={right} format={yFormat} />
            <TicksX ticks={x.ticks} x={sx} y={bottom + 6} format={xFormat} grid={{ top: 10, bottom }} />
            <line x1={sx(xLow)} y1={sy(line(xLow))} x2={sx(xHigh)} y2={sy(line(xHigh))} stroke="var(--brand)" strokeWidth="2.2" />
            {fit.residuals.map((point, index) => (
              <circle key={index} cx={sx(point.x)} cy={sy(point.y)} r="4.5" fill="var(--chart-1)" stroke="var(--card)" strokeWidth="1.5">
                <title>{`(${xFormat(point.x)}; ${yFormat(point.y)})`}</title>
              </circle>
            ))}
          </g>
        );
      }}
    </Chart>
  );
}

function CoefficientTable({ fit, t, show }: { fit: Regression; t: Texts; show: Show }) {
  const columns = t.coefficientColumns;
  const rows: { label: string; value: Coefficient }[] = [
    { label: t.intercept, value: fit.intercept },
    { label: t.slope, value: fit.slope },
  ];
  return (
    <div tabIndex={0} role="region" aria-label={t.coefficientsTitle} className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm tabular-nums">
        <thead className="text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">
          <tr>
            <th scope="col" className="px-3 py-2.5 text-left font-medium sm:px-4">
              <span className="sr-only">{t.coefficientsTitle}</span>
            </th>
            {[columns.value, columns.standardError, columns.t, columns.p, columns.low, columns.high].map((name) => (
              <th key={name} scope="col" className="px-3 py-2.5 text-right font-medium whitespace-nowrap sm:px-4">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map(({ label, value }) => (
            <tr key={label}>
              <th scope="row" className="px-3 py-2 text-left font-normal whitespace-nowrap text-muted-foreground sm:px-4">
                {label}
              </th>
              {[value.value, value.standardError, value.t, value.p, value.low, value.high].map((cell, index) => (
                <td key={index} className="px-3 py-2 text-right whitespace-nowrap sm:px-4">
                  {show(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ResidualTable({ fit, t, show, labelId }: { fit: Regression; t: Texts; show: Show; labelId: string }) {
  const columns = t.residualColumns;
  return (
    <div tabIndex={0} role="region" aria-labelledby={labelId} className="max-h-[24rem] overflow-auto rounded-xl border bg-card">
      <table className="w-full text-sm tabular-nums">
        <thead className="sticky top-0 z-10 bg-card text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">
          <tr>
            {[columns.observation, "x", "y", columns.predicted, columns.residual].map((name, index) => (
              <th key={name} scope="col" className={index === 0 ? "px-3 py-2.5 text-left font-medium sm:px-4" : "px-3 py-2.5 text-right font-medium whitespace-nowrap sm:px-4"}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {fit.residuals.map((row, index) => (
            <tr key={index}>
              <td className="px-3 py-2 text-muted-foreground sm:px-4">{index + 1}</td>
              <td className="px-3 py-2 text-right sm:px-4">{show(row.x)}</td>
              <td className="px-3 py-2 text-right sm:px-4">{show(row.y)}</td>
              <td className="px-3 py-2 text-right sm:px-4">{show(row.predicted)}</td>
              <td className="px-3 py-2 text-right font-medium sm:px-4">{show(row.residual)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Descriptive({
  t,
  locale,
  show,
  text,
  setText,
  link,
}: {
  t: Texts;
  locale: string;
  show: Show;
  text: string;
  setText: (text: string) => void;
  link: string;
}) {
  const id = useId();
  const series = useMemo(() => readSeries(text, locale), [text, locale]);
  const stats = useMemo(() => summarize(series.values), [series]);

  const notes: string[] = [];
  if (stats?.count === 1) notes.push(t.oneValue);
  else if (stats && stats.min === stats.max) notes.push(t.flatData);
  else if (stats && stats.count < 4) notes.push(t.fewValues);

  const modes = stats?.modes ?? [];
  const modeText = modes.length === 0 ? t.noMode : `${modes.slice(0, 3).map(show).join(" · ")}${modes.length > 3 ? " …" : ""}`;

  return (
    <div className="grid gap-10">
      <div className="grid gap-10 md:grid-cols-2 md:gap-12">
        <div className="grid content-start gap-2">
          <Label htmlFor={`${id}-series`}>{t.seriesInputLabel}</Label>
          <Textarea
            id={`${id}-series`}
            rows={12}
            value={text}
            onChange={(event) => setText(event.target.value)}
            aria-invalid={series.invalid.length > 0 || undefined}
            aria-describedby={`${id}-hint${series.invalid.length > 0 ? ` ${id}-ignored` : ""}`}
            className="font-mono text-sm leading-relaxed"
          />
          <p id={`${id}-hint`} className="text-xs text-pretty text-muted-foreground">
            {t.seriesHint}
          </p>
          {series.invalid.length > 0 && (
            <p id={`${id}-ignored`} className="text-sm text-pretty text-destructive">
              {t.ignored(shortList(series.invalid, locale, true))}
            </p>
          )}
        </div>

        <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
          {stats ? (
            <>
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
                <div className="grid min-w-0 gap-1">
                  <span className="text-sm text-muted-foreground">{t.mean}</span>
                  <output aria-live="polite" className="text-4xl font-semibold tracking-tight tabular-nums">
                    {show(stats.mean)}
                  </output>
                </div>
                <LinkButton link={link} />
              </div>
              <div className="border-t pt-4">
                <Rows
                  rows={[
                    { label: t.median, value: show(stats.median) },
                    { label: t.mode, value: modeText },
                    { label: t.stdSample, value: show(stats.stdSample) },
                    { label: t.stdPopulation, value: show(stats.stdPopulation) },
                    { label: t.varianceSample, value: show(stats.varianceSample) },
                    { label: t.variancePopulation, value: show(stats.variancePopulation) },
                    { label: t.standardError, value: show(stats.standardError) },
                    { label: t.skewness, value: show(stats.skewness) },
                    { label: t.kurtosis, value: show(stats.kurtosis) },
                    { label: t.min, value: show(stats.min) },
                    { label: t.q1, value: show(stats.q1) },
                    { label: t.q3, value: show(stats.q3) },
                    { label: t.max, value: show(stats.max) },
                    { label: t.range, value: show(stats.range) },
                    { label: t.sum, value: show(stats.sum) },
                    { label: t.count, value: show(stats.count) },
                  ]}
                />
              </div>
              <Notes notes={notes} />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{t.emptyData}</p>
          )}
        </div>
      </div>

      {stats && (
        <section className="grid gap-6 rounded-xl border bg-card p-5 sm:p-6">
          <div className="grid gap-3">
            <h2 className="text-sm font-medium text-muted-foreground">{t.histogramTitle}</h2>
            <Histogram stats={stats} locale={locale} label={t.histogramTitle} />
          </div>
          <div className="grid gap-3 border-t pt-5">
            <h2 className="text-sm font-medium text-muted-foreground">{t.boxplotTitle}</h2>
            <BoxPlot stats={stats} locale={locale} label={t.boxplotTitle} />
          </div>
        </section>
      )}
    </div>
  );
}

function RegressionView({
  t,
  locale,
  show,
  text,
  setText,
  predictText,
  setPredictText,
  link,
}: {
  t: Texts;
  locale: string;
  show: Show;
  text: string;
  setText: (text: string) => void;
  predictText: string;
  setPredictText: (text: string) => void;
  link: string;
}) {
  const id = useId();
  const pairs = useMemo(() => readPairs(text, locale), [text, locale]);
  const result = useMemo(() => regress(pairs.points), [pairs]);
  const fit = typeof result === "string" ? null : result;
  const predictX = parseNumber(predictText, locale);
  const predicted = fit && predictX !== null ? fit.intercept.value + fit.slope.value * predictX : null;

  const notes: string[] = [];
  if (fit?.flatY) notes.push(t.flatY);
  else if (fit?.count === 2) notes.push(t.twoPoints);
  else if (fit?.exact) notes.push(t.exactFit);

  const lines = shortList(pairs.skipped.map(String), locale);
  const sign = fit && fit.intercept.value < 0 ? "−" : "+";

  return (
    <div className="grid gap-10">
      <div className="grid gap-10 md:grid-cols-2 md:gap-12">
        <div className="grid content-start gap-5">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-pairs`}>{t.pairsInputLabel}</Label>
            <Textarea
              id={`${id}-pairs`}
              rows={9}
              value={text}
              onChange={(event) => setText(event.target.value)}
              aria-invalid={pairs.skipped.length > 0 || undefined}
              aria-describedby={`${id}-hint${pairs.skipped.length > 0 ? ` ${id}-skipped` : ""}`}
              className="font-mono text-sm leading-relaxed"
            />
            <p id={`${id}-hint`} className="text-xs text-pretty text-muted-foreground">
              {t.pairsHint}
            </p>
            {pairs.skipped.length > 0 && (
              <p id={`${id}-skipped`} className="text-sm text-pretty text-destructive">
                {t.skipped(lines, pairs.skipped.length)}
              </p>
            )}
          </div>

          {fit && (
            <div className="flex flex-wrap items-center gap-3 border-t pt-4">
              <Label htmlFor={`${id}-x`} className="shrink-0 text-sm font-normal text-muted-foreground">
                {t.predictLabel}
              </Label>
              <NumberField id={`${id}-x`} value={predictText} onChange={setPredictText} />
              <output htmlFor={`${id}-x`} aria-live="polite" className="ml-auto font-mono text-sm font-semibold tabular-nums">
                ŷ = {show(predicted)}
              </output>
            </div>
          )}
        </div>

        <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
          {fit ? (
            <>
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
                <div className="grid min-w-0 gap-1">
                  <span className="text-sm text-muted-foreground">{t.equationLabel}</span>
                  <output aria-live="polite" className="font-mono text-2xl font-semibold tracking-tight break-words tabular-nums">
                    ŷ = {show(fit.slope.value)}x {sign} {show(Math.abs(fit.intercept.value))}
                  </output>
                </div>
                <LinkButton link={link} />
              </div>
              <div className="border-t pt-4">
                <Rows
                  rows={[
                    { label: t.r, value: show(fit.r) },
                    { label: t.r2, value: show(fit.r2) },
                    { label: t.adjustedR2, value: show(fit.adjustedR2) },
                    { label: t.standardErrorFit, value: show(fit.standardError) },
                    { label: t.observations, value: show(fit.count) },
                    { label: t.f, value: show(fit.f) },
                    { label: t.fP, value: show(fit.slope.p) },
                  ]}
                />
              </div>
              <Notes notes={notes} />
            </>
          ) : (
            <p className="text-sm text-pretty text-muted-foreground">{result === "flatX" ? t.flatX : t.emptyPairs}</p>
          )}
        </div>
      </div>

      {fit && (
        <>
          <section className="grid gap-3">
            <h2 className="text-sm font-medium">{t.coefficientsTitle}</h2>
            <CoefficientTable fit={fit} t={t} show={show} />
          </section>

          <section className="grid gap-3 rounded-xl border bg-card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-medium text-muted-foreground">{t.scatterTitle}</h2>
              <div className="flex gap-4 text-xs text-muted-foreground">
                <LegendItem color="var(--chart-1)" mark="dot">
                  {t.points}
                </LegendItem>
                <LegendItem color="var(--brand)">{t.equationLabel}</LegendItem>
              </div>
            </div>
            <Scatter fit={fit} locale={locale} label={t.scatterTitle} />
          </section>

          <section className="grid gap-3">
            <h2 id={`${id}-residuals`} className="text-sm font-medium">
              {t.residualsTitle}
            </h2>
            <ResidualTable fit={fit} t={t} show={show} labelId={`${id}-residuals`} />
          </section>
        </>
      )}
    </div>
  );
}

export default function StatsCalculator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["stats-calculator"].ui;
  const locale = useNumberLocale(lang);
  const show = useMemo(() => statFormat(locale), [locale]);
  const [tab, setTab] = useState<Tab>(start.tab);
  const [seriesText, setSeriesText] = useState(start.data);
  const [pairsText, setPairsText] = useState(start.pairs);
  const [predictText, setPredictText] = useState(start.x);
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues({ tab, data: seriesText, pairs: pairsText, x: predictText }),
    defaults: linkValues(start),
    apply: (found) => {
      const next = valuesFrom(found);
      setTab(next.tab);
      setSeriesText(next.data);
      setPairsText(next.pairs);
      setPredictText(next.x);
    },
  });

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
        <Descriptive t={t} locale={locale} show={show} text={seriesText} setText={setSeriesText} link={link} />
      ) : (
        <RegressionView
          t={t}
          locale={locale}
          show={show}
          text={pairsText}
          setText={setPairsText}
          predictText={predictText}
          setPredictText={setPredictText}
          link={link}
        />
      )}
    </div>
  );
}
