import { useCallback, useMemo } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import { useMessages } from "~/i18n/context";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { checkCurp, type CurpSex, type CurpState, type Region, regions } from "./logic";

const renapoUrl = "https://www.gob.mx/curp/";

export type Texts = {
  label: string;
  placeholder: string;
  born: Record<CurpSex, string>;
  detail: (born: string, date: string, place: string) => string;
  in: string;
  places: Partial<Record<Region, string>>;
  abroad: string;
  note: string;
  renapo: string;
};

function placeOf(state: CurpState, t: Texts) {
  if (state === "NE") return t.abroad;
  return t.places[state] ?? `${t.in} ${regions[state]}`;
}

export default function CurpValidator({ lang }: { lang: Lang }) {
  const t = useMessages().tools.curp.ui;
  const locale = useNumberLocale(lang);
  const dates = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }), [locale]);
  const check = useCallback(
    (value: string): CheckedDocument => {
      const result = checkCurp(value);
      if (!result.valid) return result;
      const detail = t.detail(t.born[result.sex], dates.format(new Date(result.birth)), placeOf(result.state, t));
      return { valid: true, formatted: result.curp, detail };
    },
    [t, dates],
  );

  return (
    <DocumentChecker lang={lang} label={t.label} placeholder={t.placeholder} check={check} feminine>
      <p className="text-sm text-muted-foreground">
        {t.note}{" "}
        <ExternalLink href={renapoUrl}>
          {t.renapo}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
