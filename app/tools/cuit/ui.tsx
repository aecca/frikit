import { useCallback } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import type { Lang } from "~/lib/paths";
import { checkCuit } from "./logic";

const arcaUrl = "https://seti.afip.gob.ar/padron-puc-constancia-internet/ConsultaConstanciaAction.do";

const texts = {
  es: {
    label: "CUIT o CUIL",
    placeholder: "Pega uno o varios CUIT o CUIL, uno por línea",
    kinds: { person: "Persona", entity: "Empresa u organización" },
    note: "Esto revisa que el número esté bien escrito. Para saber si está inscrito,",
    arca: "consulta la constancia en ARCA",
  },
  pt: {
    label: "CUIT ou CUIL",
    placeholder: "Cole um ou mais CUITs ou CUILs, um por linha",
    kinds: { person: "Pessoa física", entity: "Empresa ou organização" },
    note: "Isto confere se o número está bem escrito. Para saber se está inscrito,",
    arca: "consulte o comprovante na ARCA",
  },
  en: {
    label: "CUIT or CUIL",
    placeholder: "Paste one or more CUIT or CUIL numbers, one per line",
    kinds: { person: "Individual", entity: "Company or organization" },
    note: "This checks that the number is well formed. To see whether it is registered,",
    arca: "look it up at ARCA",
  },
};

export default function CuitValidator({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const check = useCallback(
    (value: string): CheckedDocument => {
      const result = checkCuit(value);
      if (!result.valid) return result;
      return { valid: true, formatted: result.formatted, detail: t.kinds[result.kind] };
    },
    [t],
  );

  return (
    <DocumentChecker lang={lang} label={t.label} placeholder={t.placeholder} check={check}>
      <p className="text-sm text-muted-foreground">
        {t.note}{" "}
        <ExternalLink lang={lang} href={arcaUrl}>
          {t.arca}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
