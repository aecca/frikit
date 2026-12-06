import { useCallback, useMemo } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import { useMessages } from "~/i18n/context";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { checkRfc } from "./logic";

const satUrl =
  "https://www.sat.gob.mx/aplicacion/operacion/79615/valida-en-linea-rfc%C2%B4s-uno-a-uno-o-de-manera-masiva-hasta-5-mil-registros";

export default function RfcValidator({ lang }: { lang: Lang }) {
  const t = useMessages().tools.rfc.ui;
  const locale = useNumberLocale(lang);
  const dates = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }), [locale]);
  const check = useCallback(
    (value: string): CheckedDocument => {
      const result = checkRfc(value);
      if (!result.valid) return result;
      if (!("date" in result)) return { valid: true, formatted: result.rfc, detail: t[result.kind] };
      const date = dates.format(new Date(result.date));
      return { valid: true, formatted: result.rfc, detail: result.kind === "person" ? t.person(date) : t.company(date) };
    },
    [t, dates],
  );

  return (
    <DocumentChecker lang={lang} label={t.label} placeholder={t.placeholder} check={check}>
      <p className="text-sm text-muted-foreground">
        {t.note}{" "}
        <ExternalLink href={satUrl}>
          {t.sat}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
