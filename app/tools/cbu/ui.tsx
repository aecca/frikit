import { useCallback } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import { checkCbu } from "./logic";

const bcraUrl = "https://www.bcra.gob.ar/entidades-financieras/";

export default function CbuValidator({ lang }: { lang: Lang }) {
  const t = useMessages().tools.cbu.ui;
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
        <ExternalLink href={bcraUrl}>
          {t.bcra}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
