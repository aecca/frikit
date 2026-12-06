import { useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, Panel, PanelGroup, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { calculateBreakeven, calculatePricing, channelPresets } from "./logic";

export default function MarginCalculator({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["margin-calculator"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const [tab, setTab] = useState<"pricing" | "breakeven">("pricing");

  // Pricing
  const [costText, setCostText] = useState("45");
  const [packText, setPackText] = useState("5");
  const [commText, setCommText] = useState("3.9");
  const [fixedFeeText, setFixedFeeText] = useState("0.30");
  const [taxText, setTaxText] = useState("18");
  const [marginText, setMarginText] = useState("30");

  // Break-even
  const [fixedCostsText, setFixedCostsText] = useState("12000");
  const [bePriceText, setBePriceText] = useState("120");
  const [beVarText, setBeVarText] = useState("65");

  const read = (s: string, fallback = 0) => parseNumber(s, locale) ?? fallback;
  const pricing = useMemo(
    () =>
      calculatePricing({
        unitCost: read(costText, 0),
        shippingAndPack: read(packText, 0),
        commissionPct: read(commText, 0),
        fixedFee: read(fixedFeeText, 0),
        taxPct: read(taxText, 0),
        targetMarginPct: read(marginText, 30),
      }),
    [costText, packText, commText, fixedFeeText, taxText, marginText, locale],
  );

  const be = useMemo(
    () => calculateBreakeven(read(fixedCostsText, 0), read(bePriceText, 0), read(beVarText, 0)),
    [fixedCostsText, bePriceText, beVarText, locale],
  );

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-4">
        <SegmentedControl
          aria-label={t.modeLabel}
          value={tab}
          onValueChange={setTab}
          options={[
            { value: "pricing", label: t.modes.pricing },
            { value: "breakeven", label: t.modes.breakeven },
          ]}
        />

        {tab === "pricing" ? (
          pricing.valid ? (
            <>
              <div className="grid gap-3 sm:grid-cols-3 tabular-nums">
                <div className="rounded-xl border border-brand/30 bg-brand/5 p-4">
                  <span className="text-xs font-medium text-brand">{t.suggestedPrice}</span>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <output className="text-3xl font-semibold tracking-tight">
                      {formatNumber(pricing.sellingPriceWithTax, locale, 2)}
                    </output>
                    <CopyButton value={pricing.sellingPriceWithTax.toFixed(2)} size="sm" />
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t.beforeTax}: {formatNumber(pricing.priceBeforeTax, locale, 2)}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
                  <span className="text-xs text-emerald-700 dark:text-emerald-400">{t.netProfit}</span>
                  <p className="mt-1 text-3xl font-semibold tracking-tight text-emerald-700 dark:text-emerald-400">
                    +{formatNumber(pricing.netProfit, locale, 2)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t.marginLabel}: {formatNumber(pricing.netMarginPct, locale, 1)}%
                  </p>
                </div>

                <div className="rounded-xl border bg-card p-4">
                  <span className="text-xs text-muted-foreground">{t.markupLabel}</span>
                  <p className="mt-1 text-3xl font-semibold tracking-tight">{formatNumber(pricing.markupPct, locale, 1)}%</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t.commissionLabel}: {formatNumber(pricing.commissionAmount, locale, 2)}
                  </p>
                </div>
              </div>

              {/* Price Composition SVG Bar */}
              <section className="grid gap-3 rounded-xl border bg-card p-4">
                <h2 className="text-xs font-semibold">{t.breakdownTitle}</h2>
                {(() => {
                  const total = Math.max(0.01, pricing.sellingPriceWithTax);
                  const costW = ((read(costText, 0) + read(packText, 0) + read(fixedFeeText, 0)) / total) * 100;
                  const commW = (pricing.commissionAmount / total) * 100;
                  const taxW = (pricing.taxAmount / total) * 100;
                  const profW = Math.max(0, 100 - costW - commW - taxW);
                  return (
                    <>
                      <svg viewBox="0 0 100 5" preserveAspectRatio="none" className="h-3 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
                        <rect x="0" y="0" width={costW} height="5" fill="var(--chart-1)" />
                        <rect x={costW} y="0" width={commW} height="5" fill="var(--chart-3)" />
                        <rect x={costW + commW} y="0" width={taxW} height="5" fill="var(--chart-4)" />
                        <rect x={costW + commW + taxW} y="0" width={profW} height="5" fill="var(--brand)" />
                      </svg>
                      <dl className="grid gap-2 text-xs sm:grid-cols-2 tabular-nums">
                        <div className="flex justify-between border-b pb-1">
                          <dt className="text-muted-foreground">{t.costLabel}</dt>
                          <dd className="font-medium">{formatNumber(read(costText, 0) + read(packText, 0) + read(fixedFeeText, 0), locale, 2)} ({costW.toFixed(1)}%)</dd>
                        </div>
                        <div className="flex justify-between border-b pb-1">
                          <dt className="text-muted-foreground">{t.commissionLabel}</dt>
                          <dd className="font-medium">{formatNumber(pricing.commissionAmount, locale, 2)} ({commW.toFixed(1)}%)</dd>
                        </div>
                        <div className="flex justify-between border-b pb-1 sm:border-b-0">
                          <dt className="text-muted-foreground">{t.taxLabel}</dt>
                          <dd className="font-medium">{formatNumber(pricing.taxAmount, locale, 2)} ({taxW.toFixed(1)}%)</dd>
                        </div>
                        <div className="flex justify-between font-semibold text-emerald-700 dark:text-emerald-400">
                          <dt>{t.netProfit}</dt>
                          <dd>+{formatNumber(pricing.netProfit, locale, 2)} ({profW.toFixed(1)}%)</dd>
                        </div>
                      </dl>
                    </>
                  );
                })()}
              </section>
            </>
          ) : (
            <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{t.impossibleMargin}</p>
          )
        ) : be.valid ? (
          <>
            <dl className="grid gap-3 sm:grid-cols-3 tabular-nums">
              <div className="rounded-xl border border-brand/30 bg-brand/5 p-4">
                <dt className="text-xs font-medium text-brand">{t.beUnits}</dt>
                <dd className="mt-1 text-3xl font-semibold">{formatNumber(be.breakevenUnits, locale, 0)}</dd>
              </div>
              <div className="rounded-xl border bg-card p-4">
                <dt className="text-xs text-muted-foreground">{t.beRevenue}</dt>
                <dd className="mt-1 text-3xl font-semibold">{formatNumber(be.breakevenRevenue, locale, 2)}</dd>
              </div>
              <div className="rounded-xl border bg-card p-4">
                <dt className="text-xs text-muted-foreground">{t.contributionLabel}</dt>
                <dd className="mt-1 text-3xl font-semibold">{formatNumber(be.contributionMargin, locale, 2)}</dd>
                <dd className="text-xs text-muted-foreground">{formatNumber(be.contributionRatioPct, locale, 1)}%</dd>
              </div>
            </dl>

            {/* Break-even Chart SVG */}
            <section className="grid gap-2 rounded-xl border bg-card p-4">
              <h2 className="text-xs font-semibold">{t.beChartTitle}</h2>
              <svg viewBox="0 0 680 250" role="img" aria-label={t.beChartTitle} className="h-56 w-full">
                {(() => {
                  const maxU = Math.max(10, be.breakevenUnits * 1.8);
                  const fc = read(fixedCostsText, 0);
                  const price = read(bePriceText, 0);
                  const vc = read(beVarText, 0);
                  const maxY = Math.max(1, maxU * price);
                  const sx = (u: number) => 48 + (u / maxU) * 610;
                  const sy = (v: number) => 220 - (v / maxY) * 196;
                  return (
                    <g>
                      <line x1={48} y1={220} x2={658} y2={220} stroke="currentColor" strokeOpacity="0.25" />
                      <line x1={48} y1={24} x2={48} y2={220} stroke="currentColor" strokeOpacity="0.25" />
                      {/* Fixed cost baseline */}
                      <line x1={sx(0)} y1={sy(fc)} x2={sx(maxU)} y2={sy(fc)} stroke="currentColor" strokeOpacity="0.3" strokeDasharray="4 4" />
                      {/* Total cost line */}
                      <line x1={sx(0)} y1={sy(fc)} x2={sx(maxU)} y2={sy(fc + maxU * vc)} stroke="var(--chart-3)" strokeWidth="2.5" />
                      {/* Revenue line */}
                      <line x1={sx(0)} y1={sy(0)} x2={sx(maxU)} y2={sy(maxU * price)} stroke="var(--chart-1)" strokeWidth="2.5" />
                      {/* Break-even intersection dot */}
                      <circle cx={sx(be.breakevenUnits)} cy={sy(be.breakevenRevenue)} r="6" fill="var(--brand)" stroke="#fff" strokeWidth="2" />
                      <text x={sx(be.breakevenUnits) + 10} y={sy(be.breakevenRevenue) - 8} fontSize="11.5" fontWeight="600" fill="currentColor">
                        {formatNumber(be.breakevenUnits, locale, 0)} u.
                      </text>
                    </g>
                  );
                })()}
              </svg>
            </section>
          </>
        ) : (
          <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{t.impossibleBreakeven}</p>
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        {tab === "pricing" ? (
          <>
            <PanelGroup label={t.channelLabel}>
              <div className="flex flex-wrap gap-1.5">
                {channelPresets.map((p) => (
                  <Button
                    key={p.id}
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCommText(String(p.commissionPct));
                      setFixedFeeText(String(p.fixedFee));
                    }}
                  >
                    {p.label}
                  </Button>
                ))}
              </div>
            </PanelGroup>
            <PanelGroup label={t.paramsLabel}>
              <div className="grid gap-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div className="grid gap-1">
                    <Label className="text-xs font-normal text-muted-foreground">{t.unitCostLabel}</Label>
                    <NumberField value={costText} onChange={setCostText} className="w-full text-left" />
                  </div>
                  <div className="grid gap-1">
                    <Label className="text-xs font-normal text-muted-foreground">{t.packLabel}</Label>
                    <NumberField value={packText} onChange={setPackText} className="w-full text-left" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="grid gap-1">
                    <Label className="text-xs font-normal text-muted-foreground">{t.commPctLabel}</Label>
                    <NumberField value={commText} onChange={setCommText} className="w-full text-left" />
                  </div>
                  <div className="grid gap-1">
                    <Label className="text-xs font-normal text-muted-foreground">{t.fixedFeeLabel}</Label>
                    <NumberField value={fixedFeeText} onChange={setFixedFeeText} className="w-full text-left" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="grid gap-1">
                    <Label className="text-xs font-normal text-muted-foreground">{t.taxPctLabel}</Label>
                    <NumberField value={taxText} onChange={setTaxText} className="w-full text-left" />
                  </div>
                  <div className="grid gap-1">
                    <Label className="text-xs font-normal text-muted-foreground">{t.targetMarginLabel}</Label>
                    <NumberField value={marginText} onChange={setMarginText} className="w-full text-left" />
                  </div>
                </div>
              </div>
            </PanelGroup>
          </>
        ) : (
          <PanelGroup label={t.paramsLabel}>
            <div className="grid gap-2.5">
              <div className="grid gap-1">
                <Label className="text-xs font-normal text-muted-foreground">{t.fixedCostsLabel}</Label>
                <NumberField value={fixedCostsText} onChange={setFixedCostsText} className="w-full text-left" />
              </div>
              <div className="grid gap-1">
                <Label className="text-xs font-normal text-muted-foreground">{t.unitPriceLabel}</Label>
                <NumberField value={bePriceText} onChange={setBePriceText} className="w-full text-left" />
              </div>
              <div className="grid gap-1">
                <Label className="text-xs font-normal text-muted-foreground">{t.unitVarLabel}</Label>
                <NumberField value={beVarText} onChange={setBeVarText} className="w-full text-left" />
              </div>
            </div>
          </PanelGroup>
        )}
      </Panel>
    </Workspace>
  );
}
