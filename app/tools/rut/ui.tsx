import { DocumentChecker } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import type { Lang } from "~/lib/paths";
import { checkRut } from "./logic";

const siiUrl = "https://www2.sii.cl/stc/noauthz";

const texts = {
  es: {
    label: "RUT",
    placeholder: "Pega uno o varios RUT, uno por línea",
    note: "Esto revisa que el número esté bien escrito. Para ver su situación tributaria,",
    sii: "consulta en el SII",
  },
  pt: {
    label: "RUT",
    placeholder: "Cole um ou mais RUTs, um por linha",
    note: "Isto confere se o número está bem escrito. Para ver a situação fiscal,",
    sii: "consulte o SII",
  },
  en: {
    label: "RUT",
    placeholder: "Paste one or more RUT numbers, one per line",
    note: "This checks that the number is well formed. To see its tax status,",
    sii: "look it up at the SII",
  },
};

export default function RutValidator({ lang }: { lang: Lang }) {
  const t = texts[lang];

  return (
    <DocumentChecker lang={lang} label={t.label} placeholder={t.placeholder} check={checkRut}>
      <p className="text-sm text-muted-foreground">
        {t.note}{" "}
        <ExternalLink lang={lang} href={siiUrl}>
          {t.sii}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
