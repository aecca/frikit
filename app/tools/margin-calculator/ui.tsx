import { cn } from "cn";
import { useId, useMemo, useState } from "react";
import { Chart, GridY, gutter, LegendItem, TicksX, tickCount } from "~/components/chart";
import { CopyButton } from "~/components/copy-button";
import { LinkButton } from "~/components/link-button";
import { NumberField } from "~/components/number-field";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { niceScale, tickFormat } from "~/lib/chart";
import { useLinkState } from "~/lib/link-state";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Goal, linkFields, linkValues, start, type Tab, valuesFrom } from "./link";
import { type Breakeven, breakeven, priceForMargin, type Sale, saleAt } from "./logic";

type Texts = Messages["tools"]["margin-calculator"]["ui"];

function Field({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="grid content-end gap-2">
      <Label htmlFor={id}>{label}</Label>
      <NumberField id={id} value={value} onChange={onChange} className="w-full text-left" />
    </div>
  );
}

function Breakdown({ sale, t, locale }: { sale: Sale; t: Texts; locale: string }) {
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
  const total = sale.priceWithTax;
  const parts = [
    { label: t.productCostLabel, value: sale.productCost, color: "var(--chart-1)" },
    { label: t.feesLabel, value: sale.fees, color: "var(--chart-4)" },
    { label: t.taxLabel, value: sale.tax, color: "var(--muted-foreground)" },
    { label: t.profitLabel, value: sale.profit, color: "var(--brand)" },
  ];
  let offset = 0;
  return (
    <div className="grid gap-2">
      <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
        {parts.map((part) => {
          const width = (part.value / total) * 100;
          const x = offset;
          offset += width;
          return <rect key={part.label} x={x} y="0" width={width} height="4" fill={part.color} />;
        })}
      </svg>
      <div className="grid gap-1 text-xs text-muted-foreground tabular-nums">
        <span>{t.breakdownTitle}</span>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {parts.map((part) => (
            <LegendItem key={part.label} color={part.color} mark="dot">
              {part.label} {percent.format(part.value / total)}
            </LegendItem>
          ))}
        </div>
      </div>
    </div>
  );
}

function BreakevenChart({ point, fixedCosts, price, variable, t, locale }: { point: Breakeven; fixedCosts: number; price: number; variable: number; t: Texts; locale: string }) {
  const height = 260;
  const bottom = height - 24;
  return (
    <Chart label={t.beChartTitle} height={height}>
      {(width) => {
        const units = niceScale(0, Math.max(1, point.exactUnits * 2), tickCount(width - 80));
        const xMax = units.max;
        const yScale = niceScale(0, Math.max(price * xMax, fixedCosts + variable * xMax, 1), 5);
        const yFormat = tickFormat(yScale.ticks, locale);
        const left = gutter(yScale.ticks.map(yFormat));
        const right = width - 12;
        const xFormat = tickFormat(units.ticks, locale);
        const sx = (value: number) => left + (value / xMax) * (right - left);
        const sy = (value: number) => bottom - (value / yScale.max) * (bottom - 10);
        return (
          <g>
            <GridY ticks={yScale.ticks} y={sy} left={left} right={right} format={yFormat} />
            <TicksX ticks={units.ticks} x={sx} y={bottom + 6} format={xFormat} />
            <line x1={sx(0)} y1={sy(fixedCosts)} x2={sx(xMax)} y2={sy(fixedCosts)} stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="4 4" />
            <line x1={sx(0)} y1={sy(fixedCosts)} x2={sx(xMax)} y2={sy(fixedCosts + variable * xMax)} stroke="var(--brand)" strokeWidth="2.2" />
            <line x1={sx(0)} y1={sy(0)} x2={sx(xMax)} y2={sy(price * xMax)} stroke="var(--chart-1)" strokeWidth="2.2" />
            <circle cx={sx(point.exactUnits)} cy={sy(point.revenue)} r="5" fill="var(--foreground)" stroke="var(--card)" strokeWidth="2">
              <title>{`${formatNumber(point.exactUnits, locale, 2)} · ${formatNumber(point.revenue, locale, 2)}`}</title>
            </circle>
          </g>
        );
      }}
    </Chart>
  );
}

export default function MarginCalculator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["margin-calculator"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [tab, setTab] = useState<Tab>(start.tab);
  const [goal, setGoal] = useState<Goal>(start.goal);

  const [costText, setCostText] = useState(start.cost);
  const [packText, setPackText] = useState(start.pack);
  const [commText, setCommText] = useState(start.commission);
  const [fixedFeeText, setFixedFeeText] = useState(start.fee);
  const [taxText, setTaxText] = useState(start.tax);
  const [marginText, setMarginText] = useState(start.margin);
  const [priceText, setPriceText] = useState(start.price);

  const [fixedCostsText, setFixedCostsText] = useState(start.fixed);
  const [bePriceText, setBePriceText] = useState(start.unitprice);
  const [beVarText, setBeVarText] = useState(start.unitcost);
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues({
      tab,
      cost: costText,
      pack: packText,
      commission: commText,
      fee: fixedFeeText,
      tax: taxText,
      goal,
      margin: marginText,
      price: priceText,
      fixed: fixedCostsText,
      unitprice: bePriceText,
      unitcost: beVarText,
    }),
    defaults: linkValues(start),
    apply: (found) => {
      const next = valuesFrom(found);
      setTab(next.tab);
      setGoal(next.goal);
      setCostText(next.cost);
      setPackText(next.pack);
      setCommText(next.commission);
      setFixedFeeText(next.fee);
      setTaxText(next.tax);
      setMarginText(next.margin);
      setPriceText(next.price);
      setFixedCostsText(next.fixed);
      setBePriceText(next.unitprice);
      setBeVarText(next.unitcost);
    },
  });

  const read = (s: string, fallback = 0) => parseNumber(s, locale) ?? fallback;
  const costs = {
    unitCost: read(costText),
    shippingAndPack: read(packText),
    commissionPct: read(commText),
    fixedFee: read(fixedFeeText),
    taxPct: read(taxText),
  };
  const sale = useMemo(
    () => (goal === "price" ? priceForMargin(costs, read(marginText)) : saleAt(costs, read(priceText))),
    [goal, costText, packText, commText, fixedFeeText, taxText, marginText, priceText, locale],
  );

  const fixedCosts = read(fixedCostsText);
  const bePrice = read(bePriceText);
  const beVariable = read(beVarText);
  const point = useMemo(() => breakeven(fixedCosts, bePrice, beVariable), [fixedCosts, bePrice, beVariable]);

  const amount = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (value: number) => amount.format(value);
  const percentFormat = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
  const percent = (value: number | null) => (value === null ? "—" : percentFormat.format(value / 100));
  const loss = sale !== null && sale.profit < 0;

  return (
    <div className="grid gap-8">
      <div>
        <SegmentedControl
          aria-label={t.modeLabel}
          value={tab}
          onValueChange={setTab}
          options={[
            { value: "pricing", label: t.modes.pricing },
            { value: "breakeven", label: t.modes.breakeven },
          ]}
        />
      </div>

      {tab === "pricing" ? (
        <div className="grid gap-10 md:grid-cols-2 md:gap-12">
          <div className="grid content-start gap-5">
            <div className="grid grid-cols-2 gap-4">
              <Field id={`${id}-cost`} label={t.unitCostLabel} value={costText} onChange={setCostText} />
              <Field id={`${id}-pack`} label={t.packLabel} value={packText} onChange={setPackText} />
            </div>
            <div className="grid gap-2">
              <div className="grid grid-cols-2 gap-4">
                <Field id={`${id}-comm`} label={t.commPctLabel} value={commText} onChange={setCommText} />
                <Field id={`${id}-fee`} label={t.fixedFeeLabel} value={fixedFeeText} onChange={setFixedFeeText} />
              </div>
              <p className="text-xs text-pretty text-muted-foreground">{t.feesHint}</p>
            </div>
            <Field id={`${id}-tax`} label={t.taxPctLabel} value={taxText} onChange={setTaxText} />

            <div className="grid gap-3 border-t pt-5">
              <SegmentedControl
                aria-label={t.goalLabel}
                value={goal}
                onValueChange={(next) => {
                  if (next === "margin" && sale && goal === "price") setPriceText(sale.priceWithTax.toFixed(2));
                  setGoal(next);
                }}
                options={[
                  { value: "price", label: t.goals.price },
                  { value: "margin", label: t.goals.margin },
                ]}
              />
              {goal === "price" ? (
                <Field id={`${id}-margin`} label={t.targetMarginLabel} value={marginText} onChange={setMarginText} />
              ) : (
                <Field id={`${id}-price`} label={t.salePriceLabel} value={priceText} onChange={setPriceText} />
              )}
            </div>
          </div>

          <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
            {sale === null ? (
              <p className="text-sm text-pretty text-destructive">{t.impossibleMargin}</p>
            ) : (
              <>
                {goal === "price" ? (
                  <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
                    <div className="grid min-w-0 gap-1">
                      <span className="text-sm text-muted-foreground">{t.suggestedPrice}</span>
                      <output aria-live="polite" className="text-4xl font-semibold tracking-tight break-all tabular-nums">
                        {money(sale.priceWithTax)}
                      </output>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <CopyButton value={sale.priceWithTax.toFixed(2)} />
                      <LinkButton link={link} />
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
                    <div className="grid min-w-0 gap-1">
                      <span className="text-sm text-muted-foreground">{t.marginLabel}</span>
                      <output aria-live="polite" className={cn("text-4xl font-semibold tracking-tight tabular-nums", loss && "text-destructive")}>
                        {percent(sale.marginPct)}
                      </output>
                    </div>
                    <LinkButton link={link} />
                  </div>
                )}

                {loss ? <p className="text-sm text-pretty text-destructive">{t.lossNote}</p> : sale.priceWithTax > 0 && <Breakdown sale={sale} t={t} locale={locale} />}

                <dl className="grid gap-2.5 border-t pt-4 text-sm tabular-nums">
                  {[
                    { label: t.beforeTax, value: money(sale.priceBeforeTax) },
                    { label: t.productCostLabel, value: money(sale.productCost) },
                    { label: t.feesLabel, value: money(sale.fees) },
                    { label: t.taxLabel, value: money(sale.tax) },
                  ].map((row) => (
                    <div key={row.label} className="flex items-baseline justify-between gap-4">
                      <dt className="text-muted-foreground">{row.label}</dt>
                      <dd className="font-medium">{row.value}</dd>
                    </div>
                  ))}
                  <div className="flex items-baseline justify-between gap-4 border-t pt-2.5 font-semibold">
                    <dt>{loss ? t.lossLabel : t.profitLabel}</dt>
                    <dd className={loss ? "text-destructive" : "text-success"}>{money(sale.profit)}</dd>
                  </div>
                  {goal === "price" && (
                    <div className="flex items-baseline justify-between gap-4">
                      <dt className="text-muted-foreground">{t.marginLabel}</dt>
                      <dd className="font-medium">{percent(sale.marginPct)}</dd>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-muted-foreground">{t.markupLabel}</dt>
                    <dd className="font-medium">{percent(sale.markupPct)}</dd>
                  </div>
                </dl>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="grid gap-10">
          <div className="grid gap-10 md:grid-cols-2 md:gap-12">
            <div className="grid content-start gap-5">
              <Field id={`${id}-fc`} label={t.fixedCostsLabel} value={fixedCostsText} onChange={setFixedCostsText} />
              <Field id={`${id}-bp`} label={t.unitPriceLabel} value={bePriceText} onChange={setBePriceText} />
              <Field id={`${id}-bv`} label={t.unitVarLabel} value={beVarText} onChange={setBeVarText} />
            </div>

            <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
              {point ? (
                <>
                  <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
                    <div className="grid min-w-0 gap-1">
                      <span className="text-sm text-muted-foreground">{t.beUnits}</span>
                      <output aria-live="polite" className="text-4xl font-semibold tracking-tight tabular-nums">
                        {formatNumber(point.units, locale, 0)}
                      </output>
                      {point.units !== point.exactUnits && <p className="text-sm text-muted-foreground tabular-nums">{t.beExact(formatNumber(point.exactUnits, locale, 2))}</p>}
                    </div>
                    <LinkButton link={link} />
                  </div>
                  <dl className="grid gap-2.5 border-t pt-4 text-sm tabular-nums">
                    <div className="flex items-baseline justify-between gap-4">
                      <dt className="text-muted-foreground">{t.beRevenue}</dt>
                      <dd className="font-medium">{money(point.revenue)}</dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-4">
                      <dt className="text-muted-foreground">{t.contributionLabel}</dt>
                      <dd className="text-right font-medium">
                        {money(point.contribution)} ({percent(point.contributionPct)})
                      </dd>
                    </div>
                  </dl>
                </>
              ) : (
                <p className="text-sm text-pretty text-destructive">{t.impossibleBreakeven}</p>
              )}
            </div>
          </div>

          {point && (
            <section className="grid gap-3 rounded-xl border bg-card p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-medium text-muted-foreground">{t.beChartTitle}</h2>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <LegendItem color="var(--chart-1)">{t.revenueLine}</LegendItem>
                  <LegendItem color="var(--brand)">{t.totalCostLine}</LegendItem>
                  <LegendItem color="currentColor" mark="dash">
                    {t.fixedCostLine}
                  </LegendItem>
                </div>
              </div>
              <BreakevenChart
                point={point}
                fixedCosts={point.exactUnits * point.contribution}
                price={bePrice}
                variable={bePrice - point.contribution}
                t={t}
                locale={locale}
              />
              <p className="text-center text-xs text-muted-foreground">{t.unitsAxis}</p>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
