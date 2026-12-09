import { cn } from "cn";
import { useEffect, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, FileWarningIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { WorkingOver } from "~/components/pdf-workspace";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { faultOf } from "~/lib/mupdf/client";
import { PdfEngineFailure, useEngineProgress, useEngineWorking, usePdfEngine } from "~/lib/mupdf/engine";
import type { PdfFault } from "~/lib/mupdf/types";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { useSlow } from "~/lib/paint";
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
  const t = useMessages().tools["pdf-to-text"].ui;
  const locale = useNumberLocale(lang);
  const extraction = useExtraction(file, engine);
  const pages = extraction && "pages" in extraction ? extraction.pages : null;
  const problem = extraction && "problem" in extraction ? t.problems[problemKey(extraction.problem)] : pages && !hasText(pages) ? t.scanned : null;
  const words = pages ? countWords(pages) : 0;
  const meta = [pages ? t.pages(pages.length) : null, formatBytes(file.size, locale), pages ? t.words(words, formatNumber(words, locale)) : null]
    .filter(Boolean)
    .join(" · ");
  const text = pages ? joinPages(pages, t.pageWord) : "";
  const loading = useEngineProgress(engine);
  const reading = engine.model.state === "ready" && !extraction;

  function actions(wide: boolean) {
    if (problem) return null;
    if (loading || reading) {
      return (
        <WorkingButton
          className={wide ? "h-9 w-64" : "h-10 min-w-0 flex-1"}
          label={loading ? loading.title : t.reading}
          value={loading ? loading.value : null}
        />
      );
    }
    return (
      <>
        <CopyButton value={text} size={wide ? "default" : "sm"} compact={!wide} />
        <MainButton
          size={wide ? "default" : "lg"}
          className={wide ? undefined : "min-w-0 flex-1"}
          disabled={!pages}
          onClick={() => saveBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), textName(file.name))}
        >
          <DownloadIcon />
          {t.download}
        </MainButton>
      </>
    );
  }

  return (
    <Workspace>
      <Canvas aria-label={file.name} className="@2xl/main:col-span-2">
        <CanvasBar title={file.name} meta={meta}>
          <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
          {!problem && <span aria-hidden className="mx-1.5 hidden h-5 w-px bg-border @2xl/main:block" />}
          <div className="hidden items-center gap-2 @2xl/main:flex">{actions(true)}</div>
        </CanvasBar>
        <PdfEngineFailure engine={engine} />
        {problem ? (
          <CanvasProblem icon={<FileWarningIcon />}>{problem}</CanvasProblem>
        ) : pages ? (
          <TextPages pages={pages} />
        ) : (
          <TextLoading engine={engine} reading={reading} />
        )}
        {!problem && (
          <div className="sticky bottom-0 z-20 -mx-(--gutter) -mb-4 mt-auto flex items-center gap-2 border-t bg-background px-(--gutter) py-3 @2xl/main:hidden">
            {actions(false)}
          </div>
        )}
      </Canvas>
    </Workspace>
  );
}

function TextLoading({ engine, reading }: { engine: Engine; reading: boolean }) {
  const t = useMessages().tools["pdf-to-text"].ui;
  const loading = useEngineWorking(engine);
  const late = useSlow(reading);
  return (
    <WorkingOver className={sheet} working={late ? <Working title={t.reading} /> : loading}>
      <div aria-busy className="grid content-start gap-3.5">
        {skeleton.map((width, index) => (
          <div key={index} className={cn("h-3 animate-pulse rounded-full bg-muted motion-reduce:animate-none", width)} />
        ))}
      </div>
    </WorkingOver>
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
