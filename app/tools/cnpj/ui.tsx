import { useCallback } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import type { Lang } from "~/lib/paths";
import { checkCnpj } from "./logic";

const receitaUrl = "https://solucoes.receita.fazenda.gov.br/Servicos/cnpjreva/Cnpjreva_Solicitacao.asp";

const texts = {
  es: {
    label: "CNPJ",
    placeholder: "Pega uno o varios CNPJ, uno por línea",
    headOffice: "Registrado como casa matriz",
    branch: (order: string) => `Registrado como sucursal ${order}`,
    note: "Esto revisa que el número esté bien escrito. Para saber si está activo,",
    receita: "consulta en la Receita Federal",
  },
  pt: {
    label: "CNPJ",
    placeholder: "Cole um ou mais CNPJs, um por linha",
    headOffice: "Inscrito como matriz",
    branch: (order: string) => `Inscrito como filial ${order}`,
    note: "Isto confere se o número está bem escrito. Para saber se está ativo,",
    receita: "consulte a Receita Federal",
  },
  en: {
    label: "CNPJ",
    placeholder: "Paste one or more CNPJ numbers, one per line",
    headOffice: "Registered as head office",
    branch: (order: string) => `Registered as branch ${order}`,
    note: "This checks that the number is well formed. To see whether it is active,",
    receita: "look it up at Receita Federal",
  },
};

export default function CnpjValidator({ lang }: { lang: Lang }) {
  const t = texts[lang];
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
        <ExternalLink lang={lang} href={receitaUrl}>
          {t.receita}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
