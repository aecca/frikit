import { useCallback } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import { checkClabe } from "./logic";

const speiUrl = "https://www.banxico.org.mx/servicios/spei_-informacion-banco-mex.html";

export type Texts = {
  label: string;
  placeholder: string;
  plaza: (bank: string, place: string) => string;
  names: Record<string, string>;
  note: string;
  spei: string;
};

export default function ClabeValidator({ lang }: { lang: Lang }) {
  const t = useMessages().tools.clabe.ui;
  const check = useCallback(
    (value: string): CheckedDocument => {
      const result = checkClabe(value);
      if (!result.valid) return result;
      const { city, state } = result.plaza;
      if (!city || !state) return { valid: true, formatted: result.formatted, detail: result.bank.name };
      const name = (place: string) => t.names[place] ?? place;
      const place = city === state ? name(city) : `${name(city)}, ${name(state)}`;
      return { valid: true, formatted: result.formatted, detail: t.plaza(result.bank.name, place) };
    },
    [t],
  );

  return (
    <DocumentChecker lang={lang} label={t.label} placeholder={t.placeholder} check={check} feminine>
      <p className="text-sm text-muted-foreground">
        {t.note}{" "}
        <ExternalLink href={speiUrl}>
          {t.spei}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
