import { DocumentChecker } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import { checkRut } from "./logic";

const siiUrl = "https://www2.sii.cl/stc/noauthz";

export default function RutValidator({ lang }: { lang: Lang }) {
  const t = useMessages().tools.rut.ui;

  return (
    <DocumentChecker lang={lang} label={t.label} placeholder={t.placeholder} check={checkRut}>
      <p className="text-sm text-muted-foreground">
        {t.note}{" "}
        <ExternalLink href={siiUrl}>
          {t.sii}
        </ExternalLink>
      </p>
    </DocumentChecker>
  );
}
