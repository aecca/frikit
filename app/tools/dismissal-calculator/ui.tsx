import { useId, useMemo, useState } from "react";
import { CountrySelect } from "~/components/country-select";
import { usePayFormats, useToday } from "~/components/pay-result";
import { Label } from "~/components/ui/label";
import { useMessages } from "~/i18n/context";
import { useBrowserValue } from "~/lib/browser";
import { visitorCountry } from "~/lib/country";
import { useLinkState } from "~/lib/link-state";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { Argentina, type ArgentinaTexts, argentinaAsks } from "./argentina";
import { type Forms, formsFrom, linkFields, linkValues, samples, type Shown } from "./link";
import { type Country, countries } from "./logic";
import type { CommonTexts } from "./parts";
import { Uruguay, type UruguayTexts, uruguayPending } from "./uruguay";

export type Texts = CommonTexts & { AR: ArgentinaTexts; UY: UruguayTexts };

const prefixes: Record<Country, string> = { AR: "$", UY: "$" };

function detectedCountry(): Country {
  const country = visitorCountry();
  return countries.find((item) => item === country) ?? "AR";
}

function asked(forms: Forms, today: string): Shown {
  return { registration: argentinaAsks(forms.AR, today).registration, aguinaldo: uruguayPending(forms.UY, today) !== null };
}

export default function DismissalCalculator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["dismissal-calculator"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const today = useToday();
  const detected = useBrowserValue(detectedCountry, "AR");
  const [chosen, setChosen] = useState<Country | null>(null);
  const country = chosen ?? detected;
  const format = usePayFormats(lang, locale, prefixes[country]);
  const list = useMemo(() => new Intl.ListFormat(lang, { type: "conjunction" }), [lang]);
  const regions = useMemo(() => new Intl.DisplayNames([lang], { type: "region" }), [lang]);
  const [forms, setForms] = useState<Forms>(samples);
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues(country, forms, today, asked(forms, today)),
    defaults: linkValues(detected, samples, today, asked(samples, today)),
    apply: (found) => {
      setChosen(found.country ?? null);
      setForms(formsFrom(found, found.country ?? detectedCountry()));
    },
  });
  const countryItems = countries.map((value) => ({ value, label: regions.of(value) ?? value }));
  const picker = (
    <div className="grid gap-2">
      <Label htmlFor={`${id}-country`}>{t.country}</Label>
      <CountrySelect id={`${id}-country`} value={country} options={countryItems} onChange={setChosen} />
    </div>
  );

  return (
    <div className="grid gap-10 md:grid-cols-2 md:gap-12">
      {country === "AR" ? (
        <Argentina
          id={id}
          t={t}
          form={forms.AR}
          set={(change) => setForms((current) => ({ ...current, AR: { ...current.AR, ...change } }))}
          today={today}
          locale={locale}
          format={format}
          list={list}
          link={link}
          picker={picker}
        />
      ) : (
        <Uruguay
          id={id}
          t={t}
          form={forms.UY}
          set={(change) => setForms((current) => ({ ...current, UY: { ...current.UY, ...change } }))}
          today={today}
          locale={locale}
          format={format}
          list={list}
          link={link}
          picker={picker}
        />
      )}
    </div>
  );
}
