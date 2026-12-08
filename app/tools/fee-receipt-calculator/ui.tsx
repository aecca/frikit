import { useId, useState } from "react";
import { NumberField } from "~/components/number-field";
import { Breakdown, ResultCard, readAmount, usePayFormats } from "~/components/pay-result";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import { useLinkState } from "~/lib/link-state";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { directions, linkFields } from "./link";
import { calculateFee, type Direction, retentionFrom, retentionRate, suspensionLimit } from "./logic";

export type Texts = {
  direction: string;
  directions: Record<Direction, string>;
  amount: Record<Direction, string>;
  invalid: string;
  suspended: string;
  suspendedHint: (year: number, yearly: string) => string;
  result: Record<Direction, string>;
  gross: string;
  retention: (rate: string) => string;
  net: string;
  rule: (rate: string, from: string) => string;
};

export default function FeeReceiptCalculator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["fee-receipt-calculator"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const format = usePayFormats(lang, locale, "S/ ");
  const [direction, setDirection] = useState<Direction>("gross");
  const [amountText, setAmountText] = useState<string | null>(null);
  const [suspended, setSuspended] = useState(false);

  const amountShown = amountText ?? format.typed(2500);
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: { direction, amount: amountShown, suspended },
    defaults: { direction: "gross", amount: format.typed(2500), suspended: false },
    apply: (found) => {
      setDirection(found.direction ?? "gross");
      setAmountText(found.amount ?? null);
      setSuspended(found.suspended ?? false);
    },
  });
  const amount = readAmount(amountShown, locale);
  const fee = amount.value === null ? null : calculateFee(amount.value, direction, suspended);
  const main = fee === null ? null : direction === "gross" ? fee.net : fee.gross;
  const rate = `${format.number(retentionRate * 100)} %`;

  return (
    <div className="grid gap-10 md:grid-cols-2 md:gap-12">
      <div className="grid content-start gap-6">
        <SegmentedControl
          aria-label={t.direction}
          value={direction}
          onValueChange={setDirection}
          options={directions.map((value) => ({ value, label: t.directions[value] }))}
        />
        <div className="grid gap-2">
          <Label htmlFor={`${id}-amount`}>{t.amount[direction]}</Label>
          <NumberField
            id={`${id}-amount`}
            value={amountShown}
            onChange={setAmountText}
            aria-invalid={amount.invalid || undefined}
            aria-describedby={amount.invalid ? `${id}-problem` : undefined}
            className="w-full text-left"
          />
        </div>
        <div className="grid gap-1">
          <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
            <Checkbox
              className="mt-0.5"
              checked={suspended}
              onCheckedChange={(checked) => setSuspended(checked === true)}
              aria-describedby={`${id}-suspended`}
            />
            {t.suspended}
          </Label>
          <p id={`${id}-suspended`} className="pl-6 text-sm text-pretty text-muted-foreground">
            {t.suspendedHint(suspensionLimit.year, format.plain(suspensionLimit.yearly))}
          </p>
        </div>
      </div>
      <ResultCard
        label={t.result[direction]}
        value={main}
        shown={main === null ? "" : format.money(main)}
        inputs={`${id}-amount`}
        problem={amount.invalid ? t.invalid : null}
        problemId={`${id}-problem`}
        link={link}
      >
        {fee && (
          <>
            <Breakdown
              money={format.money}
              rows={[
                { label: t.gross, value: fee.gross },
                { label: t.retention(rate), value: fee.retention },
                { label: t.net, value: fee.net, strong: true },
              ]}
            />
            <p className="text-sm text-pretty text-muted-foreground">{t.rule(rate, format.plain(retentionFrom))}</p>
          </>
        )}
      </ResultCard>
    </div>
  );
}
