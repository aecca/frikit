import { useCallback } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import { checkCuit } from "./logic";

const arcaUrl = "https://seti.afip.gob.ar/padron-puc-constancia-internet/ConsultaConstanciaAction.do";

export default function CuitValidator({ lang }: { lang: Lang }) {
  const t = useMessages().tools.cuit.ui;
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
        <ExternalLink href={arcaUrl}>
          {t.arca}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
