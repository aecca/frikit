import { useCallback } from "react";
import { DocumentChecker, type CheckedDocument } from "~/components/document-checker";
import { ExternalLink } from "~/components/external-link";
import type { Lang } from "~/lib/paths";
import { checkNit } from "./logic";

const dianUrl = "https://muisca.dian.gov.co/WebRutMuisca/DefConsultaEstadoRUT.faces";

const texts = {
  es: {
    label: "NIT",
    placeholder: "Pega uno o varios NIT, uno por línea",
    calculated: "Dígito de verificación calculado",
    hint: "Si el NIT trae dígito de verificación, sepáralo con un guion: 900123456-8. Si no, lo calculamos.",
    note: "Esto revisa que el número esté bien escrito. Para ver el estado de su RUT,",
    dian: "consulta en la DIAN",
  },
  pt: {
    label: "NIT",
    placeholder: "Cole um ou mais NITs, um por linha",
    calculated: "Dígito verificador calculado",
    hint: "Se o NIT já tiver o dígito verificador, separe com hífen: 900123456-8. Se não tiver, nós calculamos.",
    note: "Isto confere se o número está bem escrito. Para ver a situação cadastral,",
    dian: "consulte a DIAN",
  },
  en: {
    label: "NIT",
    placeholder: "Paste one or more NIT numbers, one per line",
    calculated: "Check digit calculated",
    hint: "If a NIT already has its check digit, put a hyphen before it: 900123456-8. If not, we work it out.",
    note: "This checks that the number is well formed. To see its registration status,",
    dian: "look it up at DIAN",
  },
};

export default function NitValidator({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const check = useCallback(
    (value: string): CheckedDocument => {
      const result = checkNit(value);
      if (!result.valid) return result;
      return { valid: true, formatted: result.formatted, detail: result.calculated ? t.calculated : undefined };
    },
    [t],
  );

  return (
    <DocumentChecker lang={lang} label={t.label} placeholder={t.placeholder} check={check}>
      <div className="grid gap-2 text-sm text-muted-foreground">
        <p>{t.hint}</p>
        <p>
          {t.note}{" "}
          <ExternalLink lang={lang} href={dianUrl}>
            {t.dian}
          </ExternalLink>
        </p>
      </div>
    </DocumentChecker>
  );
}
