import { useCallback } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import { checkRuc } from "./logic";

const sunatUrl = "https://www.gob.pe/institucion/sunat/pages/565-consultar-ruc";

export default function RucValidator({ lang }: { lang: Lang }) {
  const t = useMessages().tools.ruc.ui;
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
        <ExternalLink href={sunatUrl}>
          {t.sunat}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
