import { useCallback } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import type { Lang } from "~/lib/paths";
import { checkRuc } from "./logic";

const sunatUrl = "https://www.gob.pe/institucion/sunat/pages/565-consultar-ruc";

const texts = {
  es: {
    label: "RUC",
    placeholder: "Pega uno o varios RUC, uno por línea",
    company: "Empresa",
    person: (dni: string) => `Persona natural, DNI ${dni}`,
    other: "Persona natural con otro documento",
    note: "Esto revisa que el número esté bien escrito. Para saber si está activo y habido,",
    sunat: "consulta en SUNAT",
  },
  pt: {
    label: "RUC",
    placeholder: "Cole um ou mais RUCs, um por linha",
    company: "Empresa",
    person: (dni: string) => `Pessoa física, DNI ${dni}`,
    other: "Pessoa física com outro documento",
    note: "Isto confere se o número está bem escrito. Para saber se está ativo,",
    sunat: "consulte a SUNAT",
  },
  en: {
    label: "RUC",
    placeholder: "Paste one or more RUC numbers, one per line",
    company: "Company",
    person: (dni: string) => `Individual, DNI ${dni}`,
    other: "Individual with another ID",
    note: "This checks that the number is well formed. To see whether it is active,",
    sunat: "look it up at SUNAT",
  },
};

export default function RucValidator({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const check = useCallback(
    (value: string): CheckedDocument => {
      const result = checkRuc(value);
      if (!result.valid) return result;
      const detail = result.kind === "company" ? t.company : result.dni ? t.person(result.dni) : t.other;
      return { valid: true, formatted: result.ruc, detail };
    },
    [t],
  );

  return (
    <DocumentChecker lang={lang} label={t.label} placeholder={t.placeholder} check={check}>
      <p className="text-sm text-muted-foreground">
        {t.note}{" "}
        <ExternalLink lang={lang} href={sunatUrl}>
          {t.sunat}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
