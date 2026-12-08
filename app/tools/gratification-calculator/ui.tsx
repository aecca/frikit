import { useId, useState } from "react";
import { Breakdown, ResultCard, usePayFormats, useToday } from "~/components/pay-result";
import { type Pay, PayFields, payFrom, readPay, startingPay } from "~/components/peru-pay";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import { useLinkState } from "~/lib/link-state";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { familyAllowanceOn, type Health, healthBonus } from "~/lib/peru-labor";
import { healths, linkFields } from "./link";
import { calculateGratification, fullMonths, previousSemester, upcomingSemester } from "./logic";

export type Texts = {
  payment: string;
  health: string;
  healths: Record<Health, string>;
  result: string;
  computable: string;
  gratification: (months: number) => string;
  bonus: (rate: string) => string;
  total: string;
  payBy: (date: string) => string;
  micro: string;
  noMonths: string;
};

export default function GratificationCalculator({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const t = messages.tools["gratification-calculator"].ui;
  const invalid = messages.components.peruPay.invalid;
  const id = useId();
  const locale = useNumberLocale(lang);
  const format = usePayFormats(lang, locale, "S/ ");
  const today = useToday();
  const [picked, setPicked] = useState<string | null>(null);
  const [pay, setPay] = useState<Pay>(startingPay);
  const [health, setHealth] = useState<Health>("essalud");

  const upcoming = upcomingSemester(today);
  const options = [previousSemester(upcoming), upcoming];
  const semester = options.find((option) => option.payBy === picked) ?? upcoming;
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: { period: semester.payBy, ...pay, health },
    defaults: { period: upcoming.payBy, ...startingPay, health: "essalud" },
    apply: (found) => {
      setPicked(found.period ?? null);
      setPay(payFrom(found));
      setHealth(found.health ?? "essalud");
    },
  });
  const reading = readPay(pay, locale);
  const months = fullMonths(reading.start, semester);
  const result =
    reading.salary === null
      ? null
      : calculateGratification({ semester, salary: reading.salary, family: pay.family, variable: reading.variable, months, regime: pay.regime, health });
  const problem = reading.invalid.salary || reading.invalid.variable ? invalid : null;
  const note = pay.regime === "micro" ? t.micro : months === 0 ? t.noMonths : null;

  return (
    <div className="grid gap-10 md:grid-cols-2 md:gap-12">
      <div className="grid content-start gap-6">
        <div className="grid gap-2">
          <span id={`${id}-payment`} className="text-sm font-medium">
            {t.payment}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-payment`}
            value={semester.payBy}
            onValueChange={setPicked}
            options={options.map((option) => ({ value: option.payBy, label: format.month(option.payBy) }))}
          />
        </div>
        <PayFields
          id={id}
          pay={pay}
          reading={reading}
          allowance={format.plain(familyAllowanceOn(semester.payBy))}
          from={format.dayMonth(semester.from)}
          latest={semester.to}
          onChange={setPay}
        />
        <div className="grid gap-2">
          <span id={`${id}-health`} className="text-sm font-medium">
            {t.health}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-health`}
            value={health}
            onValueChange={setHealth}
            options={healths.map((value) => ({ value, label: t.healths[value] }))}
          />
        </div>
      </div>
      <ResultCard
        label={t.result}
        value={result?.total ?? null}
        shown={result ? format.money(result.total) : ""}
        inputs={`${id}-salary ${id}-variable ${id}-start ${id}-regime`}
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
                { label: t.gratification(result.months), value: result.gratification },
                { label: t.bonus(`${format.number(healthBonus[health] * 100)} %`), value: result.bonus },
                { label: t.total, value: result.total, strong: true },
              ]}
            />
            <p className="text-sm text-pretty text-muted-foreground">{t.payBy(format.dayMonth(semester.payBy))}</p>
          </>
        )}
      </ResultCard>
    </div>
  );
}
