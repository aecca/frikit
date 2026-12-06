import { useCallback, useMemo } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { checkRfc } from "./logic";

const satUrl =
  "https://www.sat.gob.mx/aplicacion/operacion/79615/valida-en-linea-rfc%C2%B4s-uno-a-uno-o-de-manera-masiva-hasta-5-mil-registros";

const texts = {
  es: {
    label: "RFC",
    placeholder: "Pega uno o varios RFC, uno por línea",
    person: (date: string) => `Persona física nacida el ${date}`,
    company: (date: string) => `Persona moral constituida el ${date}`,
    general: "RFC genérico para el público en general",
    foreign: "RFC genérico para residentes en el extranjero",
    note: "Esto revisa que el RFC esté bien escrito. Unos pocos RFC registrados no cumplen el dígito verificador: si dudas de uno,",
    sat: "consúltalo en el SAT",
  },
  pt: {
    label: "RFC",
    placeholder: "Cole um ou mais RFCs, um por linha",
    person: (date: string) => `Pessoa física nascida em ${date}`,
    company: (date: string) => `Pessoa jurídica constituída em ${date}`,
    general: "RFC genérico para o público em geral",
    foreign: "RFC genérico para residentes no exterior",
    note: "Isto confere se o RFC está bem escrito. Alguns poucos RFCs registrados não batem com o dígito verificador: se tiver dúvida,",
    sat: "consulte o SAT",
  },
  en: {
    label: "RFC",
    placeholder: "Paste one or more RFC numbers, one per line",
    person: (date: string) => `Individual born on ${date}`,
    company: (date: string) => `Company incorporated on ${date}`,
    general: "Generic RFC for the general public",
    foreign: "Generic RFC for foreign residents",
    note: "This checks that the RFC is well formed. A few registered RFCs don't match their check digit, so if you're unsure,",
    sat: "look it up at the SAT",
  },
};

export default function RfcValidator({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const dates = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }), [locale]);
  const check = useCallback(
    (value: string): CheckedDocument => {
      const result = checkRfc(value);
      if (!result.valid) return result;
      if (!("date" in result)) return { valid: true, formatted: result.rfc, detail: t[result.kind] };
      const date = dates.format(new Date(result.date));
      return { valid: true, formatted: result.rfc, detail: result.kind === "person" ? t.person(date) : t.company(date) };
    },
    [t, dates],
  );

  return (
    <DocumentChecker lang={lang} label={t.label} placeholder={t.placeholder} check={check}>
      <p className="text-sm text-muted-foreground">
        {t.note}{" "}
        <ExternalLink lang={lang} href={satUrl}>
          {t.sat}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
