import { useCallback } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import type { Lang } from "~/lib/paths";
import { checkClabe } from "./logic";

const speiUrl = "https://www.banxico.org.mx/servicios/spei_-informacion-banco-mex.html";

type Texts = {
  label: string;
  placeholder: string;
  plaza: (bank: string, place: string) => string;
  names: Record<string, string>;
  note: string;
  spei: string;
};

const texts: Record<Lang, Texts> = {
  es: {
    label: "CLABE",
    placeholder: "Pega una o varias CLABE, una por línea",
    plaza: (bank, place) => `${bank}, plaza ${place}`,
    names: {},
    note: "Esto revisa que la CLABE esté bien escrita. Los bancos salen de",
    spei: "la lista del SPEI de Banxico",
  },
  pt: {
    label: "CLABE",
    placeholder: "Cole uma ou mais CLABEs, uma por linha",
    plaza: (bank, place) => `${bank}, praça ${place}`,
    names: {
      "Ciudad de México": "Cidade do México",
      "Estado de México": "Estado do México",
      "Baja California": "Baixa Califórnia",
      "Baja California Sur": "Baixa Califórnia do Sul",
    },
    note: "Isto confere se a CLABE está bem escrita. Os bancos vêm da",
    spei: "lista do SPEI do Banxico",
  },
  en: {
    label: "CLABE",
    placeholder: "Paste one or more CLABE numbers, one per line",
    plaza: (bank, place) => `${bank} in ${place}`,
    names: { "Ciudad de México": "Mexico City", "Estado de México": "State of Mexico" },
    note: "This checks that the CLABE is well formed. Banks come from",
    spei: "Banxico's SPEI list",
  },
};

export default function ClabeValidator({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const check = useCallback(
    (value: string): CheckedDocument => {
      const result = checkClabe(value);
      if (!result.valid) return result;
      const { city, state } = result.plaza;
      if (!city || !state) return { valid: true, formatted: result.formatted, detail: result.bank.name };
      const name = (place: string) => t.names[place] ?? place;
      const place = city === state ? name(city) : `${name(city)}, ${name(state)}`;
      return { valid: true, formatted: result.formatted, detail: t.plaza(result.bank.name, place) };
    },
    [t],
  );

  return (
    <DocumentChecker lang={lang} label={t.label} placeholder={t.placeholder} check={check} feminine>
      <p className="text-sm text-muted-foreground">
        {t.note}{" "}
        <ExternalLink lang={lang} href={speiUrl}>
          {t.spei}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
