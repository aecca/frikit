import "katex/dist/katex.min.css";
import { cn } from "cn";
import { useEffect, useMemo, useRef, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { DownloadIcon, PrinterIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { OpenFile } from "~/components/open-file";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { takeAllFiles } from "~/lib/handoff";
import type { Lang } from "~/lib/paths";
import { buildPrintableHtml, renderMarkdownLatex } from "./logic";

type ViewMode = "split" | "edit" | "preview";

const snippetDefs = [
  { key: "fraction", insert: "\\frac{a}{b}" },
  { key: "integral", insert: "\n$$\n\\int_{0}^{\\infty} e^{-x}\\,dx = 1\n$$\n" },
  { key: "sum", insert: "\n$$\n\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}\n$$\n" },
  { key: "matrix", insert: "\n$$\n\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}\n$$\n" },
  { key: "aligned", insert: "\n$$\n\\begin{aligned}\nf(x) &= x^2 + 2x + 1 \\\\\n&= (x + 1)^2\n\\end{aligned}\n$$\n" },
  { key: "table", insert: "\n| A | B |\n|---|---|\n| 1 | 2 |\n" },
] as const;

export default function MarkdownLatex({ lang }: { lang: Lang }) {
  const t = useMessages().tools["markdown-latex"].ui;
  const [source, setSource] = useState(() => t.sample);
  const [mode, setMode] = useState<ViewMode>("split");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const [handed] = takeAllFiles();
    if (handed) void handed.text().then(setSource);
  }, []);

  const html = useMemo(() => renderMarkdownLatex(source), [source]);

  function insertSnippet(snippet: string) {
    const el = textareaRef.current;
    if (!el) {
      setSource((prev) => prev + snippet);
      return;
    }
    const start = el.selectionStart ?? source.length;
    const end = el.selectionEnd ?? source.length;
    const next = source.slice(0, start) + snippet + source.slice(end);
    setSource(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  }

  function printPdf() {
    const popup = window.open("", "_blank", "noopener,noreferrer");
    if (!popup) return;
    const styles = [...document.querySelectorAll('link[rel="stylesheet"], style')]
      .map((node) => node.outerHTML)
      .join("\n");
    const doc = buildPrintableHtml(t.docTitle, html).replace("</head>", `${styles}\n</head>`);
    popup.document.open();
    popup.document.write(doc);
    popup.document.close();
    popup.focus();
    setTimeout(() => popup.print(), 250);
  }

  function downloadMd() {
    saveBlob(new Blob([source], { type: "text/markdown;charset=utf-8" }), `${t.fileName}.md`);
  }

  function downloadHtml() {
    saveBlob(new Blob([buildPrintableHtml(t.docTitle, html)], { type: "text/html;charset=utf-8" }), `${t.fileName}.html`);
  }

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl
          aria-label={t.view}
          value={mode}
          onValueChange={setMode}
          options={[
            { value: "split", label: t.views.split },
            { value: "edit", label: t.views.edit },
            { value: "preview", label: t.views.preview },
          ]}
        />
        <OpenFile
          accept=".md,.markdown,.tex,.txt,text/markdown,text/plain"
          onFile={(file) => {
            void file.text().then(setSource);
          }}
        />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <CopyButton value={html} label={t.copyHtml} />
          <Button variant="outline" size="sm" onClick={downloadMd}>
            <DownloadIcon />
            .md
          </Button>
          <Button variant="outline" size="sm" onClick={downloadHtml}>
            <DownloadIcon />
            .html
          </Button>
          <MainButton size="sm" onClick={printPdf}>
            <PrinterIcon />
            {t.printPdf}
          </MainButton>
        </div>
      </div>

      {mode !== "preview" && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-muted-foreground">{t.insert}:</span>
          {snippetDefs.map((item) => (
            <Button
              key={item.key}
              variant="outline"
              size="xs"
              onClick={() => insertSnippet(item.insert)}
            >
              {t.snippets[item.key]}
            </Button>
          ))}
        </div>
      )}

      <div className={cn("grid flex-1 gap-4", mode === "split" && "lg:grid-cols-2")}>
        {mode !== "preview" && (
          <Textarea
            ref={textareaRef}
            lang={lang}
            aria-label={t.editorLabel}
            value={source}
            onChange={(event) => setSource(event.target.value)}
            spellCheck={false}
            className="min-h-[28rem] resize-y font-mono text-[13.5px] leading-relaxed"
          />
        )}
        {mode !== "edit" && (
          <article
            aria-label={t.previewLabel}
            className="min-h-[28rem] overflow-x-auto rounded-xl border bg-card p-5 text-[15px] leading-relaxed sm:p-6 [&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:pl-3.5 [&_blockquote]:text-muted-foreground [&_code]:rounded-xs [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.88em] [&_h1]:mb-3 [&_h1]:border-b [&_h1]:pb-2 [&_h1]:text-2xl [&_h1]:font-semibold [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mt-4 [&_h3]:mb-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_hr]:my-5 [&_li]:my-1 [&_ol]:my-2.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2.5 [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3.5 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:border [&_th]:bg-side [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-medium [&_ul]:my-2.5 [&_ul]:list-disc [&_ul]:pl-5 [&_.math-display]:my-4 [&_.math-display]:overflow-x-auto [&_.math-display]:text-center"
            // Output is fully HTML-escaped and sanitized in renderMarkdownLatex before KaTeX rendering
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )}
      </div>
    </div>
  );
}
