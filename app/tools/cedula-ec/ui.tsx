import { useCallback } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import type { Lang } from "~/lib/paths";
import { checkEcuadorId, type EcuadorKind } from "./logic";

const sriUrl = "https://srienlinea.sri.gob.ec/sri-en-linea/SriRucWeb/ConsultaRuc/Consultas/consultaRuc";

const texts: Record<Lang, { label: string; placeholder: string; kinds: Record<EcuadorKind, string>; note: string; sri: string }> = {
  es: {
    label: "Cédula o RUC",
    placeholder: "Pega una o varias cédulas o RUC, uno por línea",
    kinds: {
      cedula: "Cédula de identidad",
      person: "RUC de persona natural",
      company: "RUC de sociedad o de extranjero sin cédula",
      public: "RUC de institución pública",
      finalConsumer: "Consumidor final",
    },
    note: "Esto revisa que el número esté bien escrito. Los RUC de sociedades e instituciones públicas no tienen dígito verificador: para confirmarlos,",
    sri: "consulta en el SRI",
  },
  pt: {
    label: "Cédula ou RUC",
    placeholder: "Cole uma ou mais cédulas ou RUCs, um por linha",
    kinds: {
      cedula: "Cédula de identidade",
      person: "RUC de pessoa física",
      company: "RUC de empresa ou de estrangeiro sem cédula",
      public: "RUC de órgão público",
      finalConsumer: "Consumidor final",
    },
    note: "Isto confere se o número está bem escrito. Os RUCs de empresas e órgãos públicos não têm dígito verificador: para confirmá-los,",
    sri: "consulte o SRI",
  },
  en: {
    label: "Cédula or RUC",
    placeholder: "Paste one or more cédula or RUC numbers, one per line",
    kinds: {
      cedula: "ID card",
      person: "Individual's RUC",
      company: "RUC of a company or of a foreigner without a cédula",
      public: "Public institution's RUC",
      finalConsumer: "Final consumer",
    },
    note: "This checks that the number is well formed. Company and public institution RUCs have no check digit, so to confirm one,",
    sri: "look it up at the SRI",
  },
};

export default function EcuadorIdValidator({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const check = useCallback(
    (value: string): CheckedDocument => {
      const result = checkEcuadorId(value);
      if (!result.valid) return result;
      const kind = t.kinds[result.kind];
      return { valid: true, formatted: result.formatted, detail: result.province ? `${kind}, ${result.province}` : kind };
    },
    [t],
  );

  return (
    <DocumentChecker lang={lang} label={t.label} placeholder={t.placeholder} check={check}>
      <p className="text-sm text-muted-foreground">
        {t.note}{" "}
        <ExternalLink lang={lang} href={sriUrl}>
          {t.sri}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
