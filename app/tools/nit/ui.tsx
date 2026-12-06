import { useCallback } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import { checkNit } from "./logic";

const dianUrl = "https://muisca.dian.gov.co/WebRutMuisca/DefConsultaEstadoRUT.faces";

export default function NitValidator({ lang }: { lang: Lang }) {
  const t = useMessages().tools.nit.ui;
  const check = useCallback(
    (value: string): CheckedDocument => {
      const result = checkNit(value);
      if (!result.valid) return result;
      return { valid: true, formatted: result.formatted, detail: result.calculated ? t.calculated : undefined };
    },
    [t],
  );

  return (
    <DocumentChecker lang={lang} label={t.label} placeholder={t.placeholder} check={check}>
      <div className="grid gap-2 text-sm text-muted-foreground">
        <p>{t.hint}</p>
        <p>
          {t.note}{" "}
          <ExternalLink href={dianUrl}>
            {t.dian}
          </ExternalLink>
        </p>
      </div>
    </DocumentChecker>
  );
}
