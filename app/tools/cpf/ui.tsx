import { useCallback, useMemo } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import { useMessages } from "~/i18n/context";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { checkCpf } from "./logic";

const receitaUrl = "https://servicos.receita.fazenda.gov.br/Servicos/CPF/ConsultaSituacao/ConsultaPublica.asp";

export default function CpfValidator({ lang }: { lang: Lang }) {
  const t = useMessages().tools.cpf.ui;
  const locale = useNumberLocale(lang);
  const list = useMemo(() => new Intl.ListFormat(locale, { type: "disjunction" }), [locale]);
  const check = useCallback(
    (value: string): CheckedDocument => {
      const result = checkCpf(value);
      if (!result.valid) return result;
      return { valid: true, formatted: result.formatted, detail: t.registered(list.format(result.states)) };
    },
    [t, list],
  );

  return (
    <DocumentChecker lang={lang} label={t.label} placeholder={t.placeholder} check={check}>
      <p className="text-sm text-muted-foreground">
        {t.note}{" "}
        <ExternalLink href={receitaUrl}>
          {t.receita}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
