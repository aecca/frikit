import { useCallback, useMemo } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { checkCpf } from "./logic";

const receitaUrl = "https://servicos.receita.fazenda.gov.br/Servicos/CPF/ConsultaSituacao/ConsultaPublica.asp";

const texts = {
  es: {
    label: "CPF",
    placeholder: "Pega uno o varios CPF, uno por línea",
    registered: (states: string) => `Registrado en ${states}`,
    note: "Esto revisa que el número esté bien escrito. Para saber si está en regla,",
    receita: "consulta en la Receita Federal",
  },
  pt: {
    label: "CPF",
    placeholder: "Cole um ou mais CPFs, um por linha",
    registered: (states: string) => `Cadastrado em ${states}`,
    note: "Isto confere se o número está bem escrito. Para saber se está regular,",
    receita: "consulte a Receita Federal",
  },
  en: {
    label: "CPF",
    placeholder: "Paste one or more CPF numbers, one per line",
    registered: (states: string) => `Registered in ${states}`,
    note: "This checks that the number is well formed. To see whether it is in good standing,",
    receita: "look it up at Receita Federal",
  },
};

export default function CpfValidator({ lang }: { lang: Lang }) {
  const t = texts[lang];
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
        <ExternalLink lang={lang} href={receitaUrl}>
          {t.receita}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
