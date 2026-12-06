import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { calculateBreakeven, calculatePricing, channelPresets } from "./logic";

export default function MarginCalculator({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["margin-calculator"];
  const t = texts.ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [tab, setTab] = useState<"pricing" | "breakeven">("pricing");

  const [costText, setCostText] = useState("45");
  const [packText, setPackText] = useState("5");
  const [commText, setCommText] = useState("3.9");
  const [fixedFeeText, setFixedFeeText] = useState("0.30");
  const [taxText, setTaxText] = useState("18");
  const [marginText, setMarginText] = useState("30");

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

  const totalCost = read(costText, 0) + read(packText, 0) + read(fixedFeeText, 0);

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
          {/* Left: Clean Inputs */}
          <div className="grid content-start gap-5">
            <div className="grid gap-2">
              <Label>{t.channelLabel}</Label>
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
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor={`${id}-cost`}>{t.unitCostLabel}</Label>
                <NumberField id={`${id}-cost`} value={costText} onChange={setCostText} className="w-full text-left" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`${id}-pack`}>{t.packLabel}</Label>
                <NumberField id={`${id}-pack`} value={packText} onChange={setPackText} className="w-full text-left" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor={`${id}-comm`}>{t.commPctLabel}</Label>
                <NumberField id={`${id}-comm`} value={commText} onChange={setCommText} className="w-full text-left" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`${id}-fee`}>{t.fixedFeeLabel}</Label>
                <NumberField id={`${id}-fee`} value={fixedFeeText} onChange={setFixedFeeText} className="w-full text-left" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor={`${id}-tax`}>{t.taxPctLabel}</Label>
                <NumberField id={`${id}-tax`} value={taxText} onChange={setTaxText} className="w-full text-left" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`${id}-margin`}>{t.targetMarginLabel}</Label>
                <NumberField id={`${id}-margin`} value={marginText} onChange={setMarginText} className="w-full text-left" />
              </div>
            </div>
          </div>

          {/* Right: Single Calm Summary Card */}
          <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
            {pricing.valid ? (
              <>
                <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
                  <div className="grid min-w-0 gap-1">
                    <span className="text-sm text-muted-foreground">{t.suggestedPrice}</span>
                    <output className="text-4xl font-semibold tracking-tight break-all tabular-nums">
                      {formatNumber(pricing.sellingPriceWithTax, locale, 2)}
                    </output>
                  </div>
                  <CopyButton value={pricing.sellingPriceWithTax.toFixed(2)} />
                </div>

                {(() => {
                  const total = Math.max(0.01, pricing.sellingPriceWithTax);
                  const costW = (totalCost / total) * 100;
                  const commW = (pricing.commissionAmount / total) * 100;
                  const taxW = (pricing.taxAmount / total) * 100;
                  const profW = Math.max(0, 100 - costW - commW - taxW);
                  return (
                    <div className="grid gap-1.5">
                      <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
                        <rect x="0" y="0" width={costW} height="4" fill="var(--chart-1)" />
                        <rect x={costW} y="0" width={commW} height="4" fill="var(--chart-4)" />
                        <rect x={costW + commW} y="0" width={taxW} height="4" fill="var(--muted-foreground)" fillOpacity="0.45" />
                        <rect x={costW + commW + taxW} y="0" width={profW} height="4" fill="var(--brand)" />
                      </svg>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
                        <span>{t.costLabel} {costW.toFixed(0)}%</span>
                        <span>{t.netProfit} {profW.toFixed(0)}%</span>
                      </div>
                    </div>
                  );
                })()}

                <dl className="grid gap-2.5 border-t pt-4 text-sm tabular-nums">
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-muted-foreground">{t.beforeTax}</dt>
                    <dd className="font-medium">{formatNumber(pricing.priceBeforeTax, locale, 2)}</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-muted-foreground">{t.costLabel}</dt>
                    <dd className="font-medium">{formatNumber(totalCost, locale, 2)}</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-muted-foreground">{t.commissionLabel}</dt>
                    <dd className="font-medium">{formatNumber(pricing.commissionAmount, locale, 2)}</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-muted-foreground">{t.taxLabel}</dt>
                    <dd className="font-medium">{formatNumber(pricing.taxAmount, locale, 2)}</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4 border-t pt-2.5 font-semibold">
                    <dt>{t.netProfit}</dt>
                    <dd className="text-success">+{formatNumber(pricing.netProfit, locale, 2)}</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4 text-xs text-muted-foreground">
                    <dt>{t.marginLabel} / {t.markupLabel}</dt>
                    <dd>
                      {formatNumber(pricing.netMarginPct, locale, 1)}% · {formatNumber(pricing.markupPct, locale, 1)}%
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <p className="text-sm text-destructive">{t.impossibleMargin}</p>
            )}
          </div>
        </div>
      ) : (
        <div className="grid gap-10">
          <div className="grid gap-10 md:grid-cols-2 md:gap-12">
            <div className="grid content-start gap-5">
              <div className="grid gap-2">
                <Label htmlFor={`${id}-fc`}>{t.fixedCostsLabel}</Label>
                <NumberField id={`${id}-fc`} value={fixedCostsText} onChange={setFixedCostsText} className="w-full text-left" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`${id}-bp`}>{t.unitPriceLabel}</Label>
                <NumberField id={`${id}-bp`} value={bePriceText} onChange={setBePriceText} className="w-full text-left" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`${id}-bv`}>{t.unitVarLabel}</Label>
                <NumberField id={`${id}-bv`} value={beVarText} onChange={setBeVarText} className="w-full text-left" />
              </div>
            </div>

            <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
              {be.valid ? (
                <>
                  <div className="grid gap-1">
                    <span className="text-sm text-muted-foreground">{t.beUnits}</span>
                    <output className="text-4xl font-semibold tracking-tight tabular-nums">
                      {formatNumber(be.breakevenUnits, locale, 0)}
                    </output>
                  </div>
                  <dl className="grid gap-2.5 border-t pt-4 text-sm tabular-nums">
                    <div className="flex items-baseline justify-between gap-4">
                      <dt className="text-muted-foreground">{t.beRevenue}</dt>
                      <dd className="font-medium">{formatNumber(be.breakevenRevenue, locale, 2)}</dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-4">
                      <dt className="text-muted-foreground">{t.contributionLabel}</dt>
                      <dd className="font-medium">
                        {formatNumber(be.contributionMargin, locale, 2)} ({formatNumber(be.contributionRatioPct, locale, 1)}%)
                      </dd>
                    </div>
                  </dl>
                </>
              ) : (
                <p className="text-sm text-destructive">{t.impossibleBreakeven}</p>
              )}
            </div>
          </div>

          {be.valid && (
            <section className="grid gap-3 rounded-xl border bg-card p-5">
              <h2 className="text-sm font-medium text-muted-foreground">{t.beChartTitle}</h2>
              <svg viewBox="0 0 680 230" role="img" aria-label={t.beChartTitle} className="h-52 w-full">
                {(() => {
                  const maxU = Math.max(10, be.breakevenUnits * 1.8);
                  const fc = read(fixedCostsText, 0);
                  const price = read(bePriceText, 0);
                  const vc = read(beVarText, 0);
                  const maxY = Math.max(1, maxU * price);
                  const sx = (u: number) => 40 + (u / maxU) * 610;
                  const sy = (v: number) => 204 - (v / maxY) * 182;
                  return (
                    <g>
                      <line x1={40} y1={204} x2={650} y2={204} stroke="currentColor" strokeOpacity="0.18" />
                      <line x1={40} y1={22} x2={40} y2={204} stroke="currentColor" strokeOpacity="0.18" />
                      <line x1={sx(0)} y1={sy(fc)} x2={sx(maxU)} y2={sy(fc)} stroke="currentColor" strokeOpacity="0.22" strokeDasharray="4 4" />
                      <line x1={sx(0)} y1={sy(fc)} x2={sx(maxU)} y2={sy(fc + maxU * vc)} stroke="var(--muted-foreground)" strokeWidth="2" />
                      <line x1={sx(0)} y1={sy(0)} x2={sx(maxU)} y2={sy(maxU * price)} stroke="var(--chart-1)" strokeWidth="2.2" />
                      <circle cx={sx(be.breakevenUnits)} cy={sy(be.breakevenRevenue)} r="5" fill="var(--brand)" stroke="var(--card)" strokeWidth="2" />
                      <text x={sx(be.breakevenUnits) + 10} y={sy(be.breakevenRevenue) - 8} fontSize="11.5" fontWeight="600" fill="currentColor">
                        {formatNumber(be.breakevenUnits, locale, 0)} u.
                      </text>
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
