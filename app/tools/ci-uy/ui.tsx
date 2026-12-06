import { DocumentChecker } from "~/components/document-checker";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import { checkCi } from "./logic";

export default function UruguayIdValidator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["ci-uy"].ui;

  return (
    <DocumentChecker lang={lang} label={t.label} placeholder={t.placeholder} check={checkCi} feminine>
      <p className="text-sm text-muted-foreground">{t.note}</p>
    </DocumentChecker>
  );
}
