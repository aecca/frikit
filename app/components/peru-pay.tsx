import { NumberField } from "~/components/number-field";
import { amountField, readAmount } from "~/components/pay-result";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import { choice, day, type Fields, flag } from "~/lib/link-state";
import { type Regime, regimes } from "~/lib/peru-labor";

export type Texts = {
  salary: string;
  invalid: string;
  family: (amount: string) => string;
  variable: string;
  variableHint: string;
  start: string;
  startHint: (from: string) => string;
  regime: string;
  regimes: Record<Regime, string>;
  regimeHint: string;
};

export type Pay = { salary: string; family: boolean; variable: string; start: string; regime: Regime };

export const startingPay: Pay = { salary: "2000", family: false, variable: "", start: "", regime: "general" };

export const payLinkFields: Fields<Pay> = {
  salary: amountField,
  family: flag,
  variable: amountField,
  start: day,
  regime: choice(regimes),
};

export function payFrom(found: Partial<Pay>): Pay {
  return {
    salary: found.salary ?? startingPay.salary,
    family: found.family ?? startingPay.family,
    variable: found.variable ?? startingPay.variable,
    start: found.start ?? startingPay.start,
    regime: found.regime ?? startingPay.regime,
  };
}

export type PayReading = { salary: number | null; variable: number; start: string | null; invalid: { salary: boolean; variable: boolean } };

export function readPay(pay: Pay, locale: string): PayReading {
  const salary = readAmount(pay.salary, locale);
  const variable = readAmount(pay.variable, locale);
  const start = /^\d{4}-\d{2}-\d{2}$/.test(pay.start) ? pay.start : null;
  return { salary: salary.value, variable: variable.value ?? 0, start, invalid: { salary: salary.invalid, variable: variable.invalid } };
}

function Hint({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="text-sm text-pretty text-muted-foreground">
      {children}
    </p>
  );
}

export function PayFields({
  id,
  pay,
  reading,
  allowance,
  from,
  latest,
  onChange,
}: {
  id: string;
  pay: Pay;
  reading: PayReading;
  allowance: string;
  from: string;
  latest: string;
  onChange: (pay: Pay) => void;
}) {
  const t = useMessages().components.peruPay;
  const set = (change: Partial<Pay>) => onChange({ ...pay, ...change });
  const items = regimes.map((value) => ({ value, label: t.regimes[value] }));

  return (
    <>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-salary`}>{t.salary}</Label>
        <NumberField
          id={`${id}-salary`}
          value={pay.salary}
          onChange={(salary) => set({ salary })}
          aria-invalid={reading.invalid.salary || undefined}
          aria-describedby={reading.invalid.salary ? `${id}-problem` : undefined}
          className="w-full text-left"
        />
      </div>
      <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
        <Checkbox className="mt-0.5" checked={pay.family} onCheckedChange={(checked) => set({ family: checked === true })} />
        {t.family(allowance)}
      </Label>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-variable`}>{t.variable}</Label>
        <NumberField
          id={`${id}-variable`}
          value={pay.variable}
          onChange={(variable) => set({ variable })}
          aria-invalid={reading.invalid.variable || undefined}
          aria-describedby={reading.invalid.variable ? `${id}-problem ${id}-variable-hint` : `${id}-variable-hint`}
          className="w-full text-left"
        />
        <Hint id={`${id}-variable-hint`}>{t.variableHint}</Hint>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-start`}>{t.start}</Label>
        <Input
          id={`${id}-start`}
          type="date"
          max={latest}
          value={pay.start}
          onChange={(event) => set({ start: event.target.value })}
          aria-describedby={`${id}-start-hint`}
          className="w-full tabular-nums sm:w-48"
        />
        <Hint id={`${id}-start-hint`}>{t.startHint(from)}</Hint>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-regime`}>{t.regime}</Label>
        <Select items={items} value={pay.regime} onValueChange={(regime) => regime && set({ regime })}>
          <SelectTrigger id={`${id}-regime`} aria-describedby={`${id}-regime-hint`} className="w-full [contain:inline-size]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Hint id={`${id}-regime-hint`}>{t.regimeHint}</Hint>
      </div>
    </>
  );
}

