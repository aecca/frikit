import { useCallback } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import { checkEcuadorId } from "./logic";

const sriUrl = "https://srienlinea.sri.gob.ec/sri-en-linea/SriRucWeb/ConsultaRuc/Consultas/consultaRuc";

export default function EcuadorIdValidator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["cedula-ec"].ui;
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
        <ExternalLink href={sriUrl}>
          {t.sri}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
