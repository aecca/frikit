import { DownloadIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { JobProgress } from "~/components/job-progress";
import { PdfHeader } from "~/components/pdf-pages";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { faultOf } from "~/lib/mupdf/client";
import { PdfEngineStatus, usePdfEngine } from "~/lib/mupdf/engine";
import type { PdfFault } from "~/lib/mupdf/types";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { hasText, joinPages, textName } from "./logic";

type Source = { id: string; file: File; pages?: string[]; problem?: PdfFault };

const texts = {
  es: {
    pages: (pages: number) => (pages === 1 ? "1 página" : `${pages} páginas`),
    reading: "Leyendo el texto…",
    text: "Texto del PDF",
    download: "Descargar .txt",
    scanned: "No encontramos texto en este PDF: parece un documento escaneado o hecho de imágenes.",
    problems: {
      password: "Tiene contraseña. Quítala primero con «Desbloquear PDF».",
      broken: "No se pudo abrir: el archivo está dañado.",
      failed: "No se pudo leer el texto de este archivo.",
    },
  },
  pt: {
    pages: (pages: number) => (pages === 1 ? "1 página" : `${pages} páginas`),
    reading: "Lendo o texto…",
    text: "Texto do PDF",
    download: "Baixar .txt",
    scanned: "Não encontramos texto neste PDF: parece um documento digitalizado ou feito de imagens.",
    problems: {
      password: "Tem senha. Remova-a antes com “Desbloquear PDF”.",
      broken: "Não foi possível abrir: o arquivo está danificado.",
      failed: "Não foi possível ler o texto deste arquivo.",
    },
  },
  en: {
    pages: (pages: number) => (pages === 1 ? "1 page" : `${pages} pages`),
    reading: "Reading the text…",
    text: "Text of the PDF",
    download: "Download .txt",
    scanned: "We found no text in this PDF: it looks like a scan or is made of images.",
    problems: {
      password: "It has a password. Remove it first with “Unlock PDF”.",
      broken: "It could not be opened: the file is damaged.",
      failed: "The text of this file could not be read.",
    },
  },
} satisfies Record<Lang, unknown>;

function problemText(lang: Lang, fault: PdfFault) {
  const problems = texts[lang].problems;
  return fault === "wrong-password" ? problems.password : problems[fault];
}

export default function PdfToText({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const [source, setSource] = useState<Source | null>(null);
  const engine = usePdfEngine(source !== null);
  const ready = engine.model.state === "ready";

  useEffect(() => {
    const pdf = engine.engine.current;
    if (!ready || !pdf || !source) return;
    let cancelled = false;
    const settle = (patch: Partial<Source>) => {
      if (!cancelled) setSource((current) => (current?.id === source.id ? { ...current, ...patch } : current));
    };
    pdf.text(source.file).then(
      (pages) => settle({ pages }),
      (error: unknown) => settle({ problem: faultOf(error) }),
    );
    return () => {
      cancelled = true;
    };
  }, [ready, source?.id]);

  function choose(files: File[]) {
    const file = files[0];
    if (file) setSource({ id: crypto.randomUUID(), file });
  }

  if (!source) return <FileDrop lang={lang} kind="pdf" onFiles={choose} />;

  const text = source.pages && hasText(source.pages) ? joinPages(source.pages, lang) : null;
  const reading = !source.pages && !source.problem;

  return (
    <div className="grid gap-6">
      <PdfHeader
        lang={lang}
        file={source.file}
        onFiles={choose}
        meta={
          source.problem ? (
            <span className="text-destructive">{problemText(lang, source.problem)}</span>
          ) : source.pages ? (
            `${t.pages(source.pages.length)} · ${formatBytes(source.file.size, locale)}`
          ) : (
            formatBytes(source.file.size, locale)
          )
        }
      />
      <PdfEngineStatus lang={lang} engine={engine} />
      {reading && ready && <JobProgress lang={lang} label={t.reading} value={null} />}
      {source.pages && !text && <p className="text-sm text-muted-foreground">{t.scanned}</p>}
      {text !== null && (
        <div className="grid gap-3">
          <label htmlFor={`${id}-text`} className="sr-only">
            {t.text}
          </label>
          <Textarea
            id={`${id}-text`}
            readOnly
            value={text}
            spellCheck={false}
            className="h-80 resize-y text-sm leading-relaxed [tab-size:4] field-sizing-fixed sm:h-[28rem]"
          />
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton lang={lang} value={text} />
            <Button
              variant="outline"
              onClick={() => saveBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), textName(source.file.name))}
            >
              <DownloadIcon />
              {t.download}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
