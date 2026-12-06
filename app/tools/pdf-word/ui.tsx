import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import { DownloadIcon, FileTextIcon, FileType2Icon, FileWarningIcon, LoaderCircleIcon } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { MemoryWarning } from "~/components/memory-warning";
import { Button } from "~/components/ui/button";
import { buttonVariants } from "~/components/ui/button-variants";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName, extensionOf, formatBytes } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { openPdf } from "~/lib/pdf";
import { pdfBlob } from "~/lib/pdf-edit";
import { blocksFromPdfPageItems, buildDocx, type DocBlock, parseDocx, type PdfTextItem, renderBlocksToPdf } from "./logic";

type Direction = "pdf-to-docx" | "docx-to-pdf";
type State =
  | { status: "idle" }
  | { status: "reading"; file: File; direction: Direction }
  | { status: "ready"; file: File; direction: Direction; blocks: DocBlock[]; pages: number }
  | { status: "problem"; file: File; message: "unreadable" | "scanned" };

const accept = ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

async function extractPdfDocBlocks(bytes: Uint8Array): Promise<{ pages: number; blocks: DocBlock[] }> {
  const doc = await openPdf(bytes.slice());
  try {
    const blocks: DocBlock[] = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const items: PdfTextItem[] = [];
      for (const raw of content.items) {
        if (!("str" in raw)) continue;
        const transform = raw.transform as number[];
        items.push({
          str: raw.str,
          x: transform[4] ?? 0,
          y: transform[5] ?? 0,
          height: Math.abs(transform[3] ?? transform[0] ?? 10) || 10,
          hasEOL: raw.hasEOL,
        });
      }
      const pageBlocks = blocksFromPdfPageItems(items);
      if (i > 1 && pageBlocks.length > 0 && blocks.length > 0) blocks.push({ kind: "pageBreak" });
      blocks.push(...pageBlocks);
    }
    return { pages: doc.numPages, blocks };
  } finally {
    void doc.loadingTask.destroy();
  }
}

export default function PdfWord({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["pdf-word"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const [state, setState] = useState<State>({ status: "idle" });
  const [busy, setBusy] = useState(false);
  const [exportedPdf, setExportedPdf] = useState<File | null>(null);

  async function openFiles(files: File[]) {
    const file = files[0];
    if (!file) return;
    setExportedPdf(null);
    const ext = extensionOf(file.name);
    const isDocx = ext === "docx" || file.type.includes("wordprocessingml");
    const direction: Direction = isDocx ? "docx-to-pdf" : "pdf-to-docx";
    setState({ status: "reading", file, direction });

    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (isDocx) {
        const blocks = parseDocx(bytes);
        if (blocks.length === 0) {
          setState({ status: "problem", file, message: "unreadable" });
          return;
        }
        setState({ status: "ready", file, direction, blocks, pages: 1 });
      } else {
        const { pages, blocks } = await extractPdfDocBlocks(bytes);
        if (blocks.length === 0) {
          setState({ status: "problem", file, message: "scanned" });
          return;
        }
        setState({ status: "ready", file, direction, blocks, pages });
      }
    } catch {
      setState({ status: "problem", file, message: "unreadable" });
    }
  }

  const receiveHanded = useEffectEvent((files: File[]) => {
    void openFiles(files);
  });

  useEffect(() => {
    const handed = takeAllFiles();
    if (handed.length > 0) receiveHanded(handed);
  }, []);

  async function convert() {
    if (state.status !== "ready") return;
    setBusy(true);
    try {
      if (state.direction === "pdf-to-docx") {
        const bytes = buildDocx(state.blocks);
        const name = `${baseName(state.file.name)}.docx`;
        saveBlob(
          new Blob([bytes.slice()], {
            type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          }),
          name,
        );
      } else {
        const bytes = await renderBlocksToPdf(state.blocks);
        const name = `${baseName(state.file.name)}.pdf`;
        const file = new File([pdfBlob(bytes)], name, { type: "application/pdf" });
        saveBlob(file, name);
        setExportedPdf(file);
      }
    } finally {
      setBusy(false);
    }
  }

  if (state.status === "idle") {
    return (
      <WorkspaceEmpty className="gap-3">
        <FileInput accept={accept} value={[]} onValueChange={(files) => void openFiles(files)}>
          <FileInputDropzone
            target="document"
            pasteTarget="document"
            className="grid justify-items-center gap-5 rounded-xl border border-dashed border-input bg-card px-6 py-14 text-center transition-colors data-dragging:border-foreground/30 data-dragging:bg-accent"
          >
            <FileType2Icon aria-hidden className="size-8 stroke-[1.5] text-muted-foreground" />
            <div className="grid gap-1">
              <p className="text-[17px] font-medium text-balance">{t.dropTitle}</p>
              <p className="text-sm text-muted-foreground">{t.dropHint}</p>
            </div>
            <FileInputTrigger className={buttonVariants({ size: "lg" })}>{t.choose}</FileInputTrigger>
          </FileInputDropzone>
        </FileInput>
      </WorkspaceEmpty>
    );
  }

  const file = state.file;
  const wordCount =
    state.status === "ready"
      ? state.blocks.reduce((sum, block) => {
          if (block.kind === "pageBreak") return sum;
          const txt = block.kind === "table" ? block.rows.flat().join(" ") : block.text;
          return sum + txt.trim().split(/\s+/).filter(Boolean).length;
        }, 0)
      : 0;

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar
          title={file.name}
          meta={
            state.status === "ready"
              ? `${state.direction === "pdf-to-docx" ? "PDF → Word (.docx)" : "Word (.docx) → PDF"} · ${formatBytes(file.size, locale)}`
              : formatBytes(file.size, locale)
          }
        >
          <FileInput accept={accept} value={[]} onValueChange={(files) => void openFiles(files)}>
            <FileInputTrigger className={buttonVariants({ variant: "outline", size: "sm" })}>{t.otherFile}</FileInputTrigger>
          </FileInput>
        </CanvasBar>

        {state.status === "reading" ? (
          <div className="grid min-h-60 flex-1 place-items-center text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <LoaderCircleIcon className="size-4 animate-spin" />
              {t.reading}
            </span>
          </div>
        ) : state.status === "problem" ? (
          <CanvasProblem icon={<FileWarningIcon />}>
            {state.message === "scanned" ? t.scannedHint : t.unreadable}
          </CanvasProblem>
        ) : (
          <article className="mx-auto grid w-full max-w-[44rem] content-start gap-3 rounded-xl border bg-white p-6 text-zinc-900 shadow-sm sm:p-8">
            {state.blocks.slice(0, 120).map((block, index) => {
              if (block.kind === "pageBreak") {
                return <hr key={`br-${index}`} className="my-2 border-dashed border-zinc-300" />;
              }
              if (block.kind === "heading") {
                return block.level === 1 ? (
                  <h2 key={`h1-${index}`} className="text-xl font-bold text-zinc-900">
                    {block.text}
                  </h2>
                ) : (
                  <h3 key={`h2-${index}`} className="text-base font-semibold text-zinc-800">
                    {block.text}
                  </h3>
                );
              }
              if (block.kind === "bullet") {
                return (
                  <p key={`b-${index}`} className="pl-4 text-sm leading-relaxed text-zinc-700">
                    • {block.text}
                  </p>
                );
              }
              if (block.kind === "table") {
                return (
                  <div key={`t-${index}`} className="overflow-x-auto">
                    <table className="w-full border-collapse text-xs">
                      <tbody>
                        {block.rows.map((row, rIdx) => (
                          <tr key={rIdx} className={rIdx === 0 ? "bg-zinc-100 font-semibold" : "border-t border-zinc-200"}>
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="border border-zinc-200 px-2.5 py-1.5">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              }
              return (
                <p key={`p-${index}`} className={block.bold ? "text-sm font-semibold leading-relaxed text-zinc-800" : "text-sm leading-relaxed text-zinc-700"}>
                  {block.text}
                </p>
              );
            })}
          </article>
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        <MemoryWarning neededMb={Math.max(60, Math.round((file.size / 1048576) * 4))} />
        {state.status === "ready" && (
          <PanelGroup label={t.summary}>
            <div className="flex items-center gap-2 text-sm font-medium">
              <FileTextIcon className="size-4 text-muted-foreground" />
              <span>{state.direction === "pdf-to-docx" ? "PDF → Word (.docx)" : "Word (.docx) → PDF"}</span>
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {t.stats(state.blocks.filter((b) => b.kind !== "pageBreak").length, wordCount)}
            </p>
            <p className="text-xs text-pretty text-muted-foreground">
              {state.direction === "pdf-to-docx" ? t.toWordNote : t.toPdfNote}
            </p>
          </PanelGroup>
        )}
        <PanelResult>
          <Button size="lg" className="w-full" disabled={state.status !== "ready" || busy} onClick={() => void convert()}>
            <DownloadIcon />
            {state.status === "ready" && state.direction === "docx-to-pdf" ? t.downloadPdf : t.downloadDocx}
          </Button>
          {exportedPdf && <ContinueWith className="w-full justify-center" files={() => [exportedPdf]} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
