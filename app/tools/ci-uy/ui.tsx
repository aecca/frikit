import { DocumentChecker } from "~/components/document-checker";
import type { Lang } from "~/lib/paths";
import { checkCi } from "./logic";

const texts = {
  es: {
    label: "Cédula de identidad",
    placeholder: "Pega una o varias cédulas, una por línea",
    note: "Esto revisa que la cédula esté bien escrita. No dice si existe ni si está vigente.",
  },
  pt: {
    label: "Cédula de identidade",
    placeholder: "Cole uma ou mais cédulas, uma por linha",
    note: "Isto confere se a cédula está bem escrita. Não diz se ela existe nem se está dentro da validade.",
  },
  en: {
    label: "ID card number",
    placeholder: "Paste one or more ID card numbers, one per line",
    note: "This checks that the number is well formed. It can't tell whether the card exists or is current.",
  },
};

export default function UruguayIdValidator({ lang }: { lang: Lang }) {
  const t = texts[lang];

  return (
    <DocumentChecker lang={lang} label={t.label} placeholder={t.placeholder} check={checkCi} feminine>
      <p className="text-sm text-muted-foreground">{t.note}</p>
    </DocumentChecker>
  );
}
