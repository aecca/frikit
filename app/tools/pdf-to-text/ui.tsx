import { DownloadIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { JobProgress } from "~/components/job-progress";
import { PdfHeader } from "~/components/pdf-pages";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { faultOf } from "~/lib/mupdf/client";
import { PdfEngineStatus, usePdfEngine } from "~/lib/mupdf/engine";
import type { PdfFault } from "~/lib/mupdf/types";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { hasText, joinPages, textName } from "./logic";

type Source = { id: string; file: File };
type Extraction = { pages: string[] } | { problem: PdfFault };

export default function PdfToText({ lang }: { lang: Lang }) {
  const t = useMessages().tools["pdf-to-text"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [source, setSource] = useState<Source | null>(null);
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const engine = usePdfEngine(source !== null);
  const ready = engine.model.state === "ready";

  useEffect(() => {
    const pdf = engine.engine.current;
    if (!ready || !pdf || !source) return;
    let cancelled = false;
    const settle = (result: Extraction) => {
      if (!cancelled) setExtraction(result);
    };
    pdf.text(source.file).then(
      (pages) => settle({ pages }),
      (error: unknown) => settle({ problem: faultOf(error) }),
    );
    return () => {
      cancelled = true;
    };
  }, [ready, engine.engine, source]);

  function choose(files: File[]) {
    const file = files[0];
    if (!file) return;
    setSource({ id: crypto.randomUUID(), file });
    setExtraction(null);
  }

  if (!source) return <FileDrop lang={lang} kind="pdf" onFiles={choose} />;

  const pages = extraction && "pages" in extraction ? extraction.pages : null;
  const text = pages && hasText(pages) ? joinPages(pages, t.pageWord) : null;

  return (
    <div className="grid gap-6">
      <PdfHeader
        lang={lang}
        file={source.file}
        onFiles={choose}
        meta={
          extraction && "problem" in extraction ? (
            <span className="text-destructive">{t.problems[extraction.problem === "wrong-password" ? "password" : extraction.problem]}</span>
          ) : pages ? (
            `${t.pages(pages.length)} · ${formatBytes(source.file.size, locale)}`
          ) : (
            formatBytes(source.file.size, locale)
          )
        }
      />
      <PdfEngineStatus engine={engine} />
      {!extraction && ready && <JobProgress label={t.reading} value={null} />}
      {pages && !text && <p className="text-sm text-muted-foreground">{t.scanned}</p>}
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
            <CopyButton value={text} />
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
