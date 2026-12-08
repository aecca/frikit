import { useId, useState } from "react";
import { NumberField } from "~/components/number-field";
import { Breakdown, ResultCard, readAmount, usePayFormats, useToday } from "~/components/pay-result";
import { type Pay, PayFields, payFrom, readPay, startingPay } from "~/components/peru-pay";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import { useLinkState } from "~/lib/link-state";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { familyAllowanceOn } from "~/lib/peru-labor";
import { calculateGratification, fullMonths, semesterOf } from "../gratification-calculator/logic";
import { linkFields } from "./link";
import { calculateCts, previousPeriod, timeWorked, upcomingPeriod } from "./logic";

export type Texts = {
  deposit: string;
  gratification: (when: string) => string;
  gratificationHint: string;
  result: string;
  computable: string;
  sixth: string;
  months: (months: number) => string;
  days: (days: number) => string;
  total: string;
  payBy: (date: string) => string;
  micro: string;
  early: string;
};

export default function CtsCalculator({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const t = messages.tools["cts-calculator"].ui;
  const invalid = messages.components.peruPay.invalid;
  const id = useId();
  const locale = useNumberLocale(lang);
  const format = usePayFormats(lang, locale, "S/ ");
  const today = useToday();
  const [picked, setPicked] = useState<string | null>(null);
  const [pay, setPay] = useState<Pay>(startingPay);
  const [gratificationText, setGratificationText] = useState<string | null>(null);

  const upcoming = upcomingPeriod(today);
  const options = [previousPeriod(upcoming), upcoming];
  const period = options.find((option) => option.payBy === picked) ?? upcoming;
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: { period: period.payBy, ...pay, gratification: gratificationText ?? undefined },
    defaults: { period: upcoming.payBy, ...startingPay },
    apply: (found) => {
      setPicked(found.period ?? null);
      setPay(payFrom(found));
      setGratificationText(found.gratification ?? null);
    },
  });
  const semester = semesterOf(period.gratification, period.gratificationYear);
  const reading = readPay(pay, locale);
  const expected =
    reading.salary === null
      ? null
      : calculateGratification({
          semester,
          salary: reading.salary,
          family: pay.family,
          variable: reading.variable,
          months: fullMonths(reading.start, semester),
          regime: pay.regime,
          health: "essalud",
        }).gratification;
  const gratificationShown = gratificationText ?? (expected === null ? "" : format.typed(expected));
  const gratification = readAmount(gratificationShown, locale);
  const worked = timeWorked(reading.start, period);
  const result =
    reading.salary === null
      ? null
      : calculateCts({
          period,
          salary: reading.salary,
          family: pay.family,
          variable: reading.variable,
          gratification: gratification.value ?? 0,
          months: worked.months,
          days: worked.days,
          regime: pay.regime,
        });
  const problem = reading.invalid.salary || reading.invalid.variable || gratification.invalid ? invalid : null;
  const note = pay.regime === "micro" ? t.micro : result && !result.owed ? t.early : null;

  function choose(payBy: string) {
    setPicked(payBy);
    setGratificationText(null);
  }

  return (
    <div className="grid gap-10 md:grid-cols-2 md:gap-12">
      <div className="grid content-start gap-6">
        <div className="grid gap-2">
          <span id={`${id}-deposit`} className="text-sm font-medium">
            {t.deposit}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-deposit`}
            value={period.payBy}
            onValueChange={choose}
            options={options.map((option) => ({ value: option.payBy, label: format.month(option.payBy) }))}
          />
        </div>
        <PayFields
          id={id}
          pay={pay}
          reading={reading}
          allowance={format.plain(familyAllowanceOn(period.to))}
          from={format.dayMonth(period.from)}
          latest={period.to}
          onChange={setPay}
        />
        <div className="grid gap-2">
          <Label htmlFor={`${id}-gratification`}>{t.gratification(format.monthYear(semester.payBy))}</Label>
          <NumberField
            id={`${id}-gratification`}
            value={gratificationShown}
            onChange={setGratificationText}
            aria-invalid={gratification.invalid || undefined}
            aria-describedby={gratification.invalid ? `${id}-problem ${id}-gratification-hint` : `${id}-gratification-hint`}
            className="w-full text-left"
          />
          <p id={`${id}-gratification-hint`} className="text-sm text-pretty text-muted-foreground">
            {t.gratificationHint}
          </p>
        </div>
      </div>
      <ResultCard
        label={t.result}
        value={result?.total ?? null}
        shown={result ? format.money(result.total) : ""}
        inputs={`${id}-salary ${id}-variable ${id}-start ${id}-regime ${id}-gratification`}
        problem={problem}
        problemId={`${id}-problem`}
        link={link}
      >
        {result && note && <p className="border-t pt-5 text-pretty text-muted-foreground">{note}</p>}
        {result && !note && (
          <>
            <Breakdown
              money={format.money}
              rows={[
                { label: t.computable, value: result.computable },
                { label: t.sixth, value: result.sixth },
                { label: t.months(result.months), value: result.byMonths },
                ...(result.days > 0 ? [{ label: t.days(result.days), value: result.byDays }] : []),
                { label: t.total, value: result.total, strong: true },
              ]}
            />
            <p className="text-sm text-pretty text-muted-foreground">{t.payBy(format.dayMonth(period.payBy))}</p>
          </>
        )}
      </ResultCard>
    </div>
  );
}
