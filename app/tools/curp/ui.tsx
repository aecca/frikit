import { useCallback, useMemo } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { checkCurp, type CurpSex, type CurpState, type Region, regions } from "./logic";

const renapoUrl = "https://www.gob.mx/curp/";

type Texts = {
  label: string;
  placeholder: string;
  born: Record<CurpSex, string>;
  detail: (born: string, date: string, place: string) => string;
  in: string;
  places: Partial<Record<Region, string>>;
  abroad: string;
  note: string;
  renapo: string;
};

const texts: Record<Lang, Texts> = {
  es: {
    label: "CURP",
    placeholder: "Pega una o varias CURP, una por línea",
    born: { H: "Hombre nacido", M: "Mujer nacida", X: "Persona no binaria nacida" },
    detail: (born, date, place) => `${born} el ${date} ${place}`,
    in: "en",
    places: { DF: "en la Ciudad de México", MC: "en el Estado de México" },
    abroad: "en el extranjero",
    note: "Esto revisa que la CURP esté bien escrita. Para saber si está registrada,",
    renapo: "consúltala en RENAPO",
  },
  pt: {
    label: "CURP",
    placeholder: "Cole uma ou mais CURPs, uma por linha",
    born: { H: "Homem nascido", M: "Mulher nascida", X: "Pessoa não binária nascida" },
    detail: (born, date, place) => `${born} em ${date} ${place}`,
    in: "em",
    places: {
      BC: "na Baixa Califórnia",
      BS: "na Baixa Califórnia do Sul",
      DF: "na Cidade do México",
      MC: "no Estado do México",
    },
    abroad: "fora do México",
    note: "Isto confere se a CURP está bem escrita. Para saber se está registrada,",
    renapo: "consulte o RENAPO",
  },
  en: {
    label: "CURP",
    placeholder: "Paste one or more CURP numbers, one per line",
    born: { H: "Man born", M: "Woman born", X: "Non-binary person born" },
    detail: (born, date, place) => `${born} ${place} on ${date}`,
    in: "in",
    places: { DF: "in Mexico City", MC: "in the State of Mexico" },
    abroad: "outside Mexico",
    note: "This checks that the CURP is well formed. To see whether it is registered,",
    renapo: "look it up at RENAPO",
  },
};

function placeOf(state: CurpState, t: Texts) {
  if (state === "NE") return t.abroad;
  return t.places[state] ?? `${t.in} ${regions[state]}`;
}

export default function CurpValidator({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const dates = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }), [locale]);
  const check = useCallback(
    (value: string): CheckedDocument => {
      const result = checkCurp(value);
      if (!result.valid) return result;
      const detail = t.detail(t.born[result.sex], dates.format(new Date(result.birth)), placeOf(result.state, t));
      return { valid: true, formatted: result.curp, detail };
    },
    [t, dates],
  );

  return (
    <DocumentChecker lang={lang} label={t.label} placeholder={t.placeholder} check={check} feminine>
      <p className="text-sm text-muted-foreground">
        {t.note}{" "}
        <ExternalLink lang={lang} href={renapoUrl}>
          {t.renapo}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
