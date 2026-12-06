import { useCallback } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import { checkCnpj } from "./logic";

const receitaUrl = "https://solucoes.receita.fazenda.gov.br/Servicos/cnpjreva/Cnpjreva_Solicitacao.asp";

export default function CnpjValidator({ lang }: { lang: Lang }) {
  const t = useMessages().tools.cnpj.ui;
  const check = useCallback(
    (value: string): CheckedDocument => {
      const result = checkCnpj(value);
      if (!result.valid) return result;
      const detail = result.headOffice ? t.headOffice : t.branch(result.order);
      return { valid: true, formatted: result.formatted, detail };
    },
    [t],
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
