import { cn } from "cn";
import { useEffect, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, FileWarningIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { faultOf } from "~/lib/mupdf/client";
import { PdfEngineStatus, usePdfEngine } from "~/lib/mupdf/engine";
import type { PdfFault } from "~/lib/mupdf/types";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { countWords, hasText, joinPages, numberPages, type Page, textName } from "./logic";

type Source = { id: string; file: File };
type Extraction = { pages: Page[] } | { problem: PdfFault };
type Engine = ReturnType<typeof usePdfEngine>;

const sheet = "mx-auto w-full max-w-3xl rounded-sm border bg-background px-5 py-6 sm:px-10 sm:py-9";
const skeleton = ["w-11/12", "w-full", "w-10/12", "w-full", "w-2/3", "w-full", "w-9/12", "w-1/2"];

function problemKey(fault: PdfFault) {
  return fault === "wrong-password" ? "password" : fault;
}

export default function PdfToText({ lang }: { lang: Lang }) {
  const [source, setSource] = useState<Source | null>(null);
  const engine = usePdfEngine(source !== null);

  function choose(files: File[]) {
    const file = files[0];
    if (file) setSource({ id: crypto.randomUUID(), file });
  }

  if (!source) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="pdf" onFiles={choose} />
      </WorkspaceEmpty>
    );
  }
  return <Extractor key={source.id} lang={lang} file={source.file} engine={engine} onFiles={choose} />;
}

function useExtraction(file: File, engine: Engine) {
  const ready = engine.model.state === "ready";
  const [extraction, setExtraction] = useState<Extraction | null>(null);

  useEffect(() => {
    const pdf = engine.engine.current;
    if (!ready || !pdf) return;
    let cancelled = false;
    const settle = (result: Extraction) => {
      if (!cancelled) setExtraction(result);
    };
    pdf.text(file).then(
      (texts) => settle({ pages: numberPages(texts) }),
      (error: unknown) => settle({ problem: faultOf(error) }),
    );
    return () => {
      cancelled = true;
    };
  }, [ready, engine.engine, file]);

  return extraction;
}

function Extractor({ lang, file, engine, onFiles }: { lang: Lang; file: File; engine: Engine; onFiles: (files: File[]) => void }) {
  const texts = useMessages().tools["pdf-to-text"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const extraction = useExtraction(file, engine);
  const pages = extraction && "pages" in extraction ? extraction.pages : null;
  const problem = extraction && "problem" in extraction ? t.problems[problemKey(extraction.problem)] : pages && !hasText(pages) ? t.scanned : null;
  const meta = [pages ? t.pages(pages.length) : null, formatBytes(file.size, locale)].filter(Boolean).join(" · ");

  return (
    <Workspace>
      <Canvas aria-label={file.name} className={problem ? "@2xl/main:col-span-2" : undefined}>
        <CanvasBar title={file.name} meta={meta}>
          <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
        </CanvasBar>
        {problem ? <CanvasProblem icon={<FileWarningIcon />}>{problem}</CanvasProblem> : pages ? <TextPages pages={pages} /> : <TextLoading />}
      </Canvas>
      {!problem && (
        <Panel aria-label={texts.name}>
          <TextResult lang={lang} file={file} engine={engine} pages={pages} />
        </Panel>
      )}
    </Workspace>
  );
}

function TextLoading() {
  return (
    <div aria-busy className={cn(sheet, "grid content-start gap-3.5")}>
      {skeleton.map((width, index) => (
        <div key={index} className={cn("h-3 animate-pulse rounded-full bg-muted", width)} />
      ))}
    </div>
  );
}

function TextPages({ pages }: { pages: Page[] }) {
  const t = useMessages().tools["pdf-to-text"].ui;
  const marked = pages.length > 1;
  return (
    <article aria-label={t.text} className={cn(sheet, "max-h-[65dvh] overflow-y-auto @2xl/main:max-h-none @2xl/main:overflow-visible")}>
      {pages.map((page) => (
        <section key={page.number} className="[contain-intrinsic-size:auto_20rem] [content-visibility:auto]">
          {marked && (
            <h2 className={cn("flex items-center gap-3 text-xs font-medium text-muted-foreground tabular-nums select-none", page.number > 1 ? "mt-10 mb-4" : "mb-4")}>
              {t.pageWord} {page.number}
              <span aria-hidden className="h-px flex-1 bg-border" />
            </h2>
          )}
          {page.text.trim() ? (
            <p className="text-base leading-7 whitespace-pre-wrap [overflow-wrap:anywhere] [tab-size:4] sm:text-[17px] sm:leading-8">{page.text}</p>
          ) : (
            <p className="text-sm text-muted-foreground select-none">{t.empty}</p>
          )}
        </section>
      ))}
    </article>
  );
}

function TextResult({ lang, file, engine, pages }: { lang: Lang; file: File; engine: Engine; pages: Page[] | null }) {
  const t = useMessages().tools["pdf-to-text"].ui;
  const locale = useNumberLocale(lang);
  const text = pages ? joinPages(pages, t.pageWord) : "";
  const words = pages ? countWords(pages) : 0;
  const reading = engine.model.state === "ready" && !pages;
  return (
    <PanelResult className="border-t-0 pt-0">
      <PdfEngineStatus engine={engine} />
      <p aria-live="polite" className="min-h-5 text-sm text-muted-foreground tabular-nums">
        {pages ? t.words(words, formatNumber(words, locale)) : reading ? t.reading : null}
      </p>
      <MainButton
        size="lg"
        className="w-full"
        disabled={!pages}
        onClick={() => saveBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), textName(file.name))}
      >
        <DownloadIcon />
        {t.download}
      </MainButton>
      <CopyButton value={text} />
    </PanelResult>
  );
}
