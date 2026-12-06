import { useCallback } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import type { Lang } from "~/lib/paths";
import { checkCbu } from "./logic";

const bcraUrl = "https://www.bcra.gob.ar/entidades-financieras/";

const texts = {
  es: {
    label: "CBU o CVU",
    placeholder: "Pega uno o varios CBU o CVU, uno por línea",
    cvu: "CVU de una billetera virtual",
    note: "Esto revisa que el número esté bien escrito. Los bancos salen de",
    bcra: "la lista de entidades del BCRA",
  },
  pt: {
    label: "CBU ou CVU",
    placeholder: "Cole um ou mais CBUs ou CVUs, um por linha",
    cvu: "CVU de uma carteira digital",
    note: "Isto confere se o número está bem escrito. Os bancos vêm da",
    bcra: "lista de entidades do BCRA",
  },
  en: {
    label: "CBU or CVU",
    placeholder: "Paste one or more CBU or CVU numbers, one per line",
    cvu: "CVU of a digital wallet",
    note: "This checks that the number is well formed. Banks come from",
    bcra: "the BCRA's list of institutions",
  },
};

export default function CbuValidator({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const check = useCallback(
    (value: string): CheckedDocument => {
      const result = checkCbu(value);
      if (!result.valid) return result;
      return { valid: true, formatted: result.formatted, detail: result.kind === "cvu" ? t.cvu : result.bank.name };
    },
    [t],
  );

  return (
    <DocumentChecker lang={lang} label={t.label} placeholder={t.placeholder} check={check}>
      <p className="text-sm text-muted-foreground">
        {t.note}{" "}
        <ExternalLink lang={lang} href={bcraUrl}>
          {t.bcra}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
