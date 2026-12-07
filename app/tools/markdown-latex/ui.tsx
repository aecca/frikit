import "katex/dist/katex.min.css";
import { cn } from "cn";
import { useDeferredValue, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { DownloadIcon, PrinterIcon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { OpenFile } from "~/components/open-file";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { decodeBytes } from "~/lib/csv";
import { saveBlob } from "~/lib/download";
import { baseName } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import type { Lang } from "~/lib/paths";
import { buildPrintableHtml, documentTitle, insertSnippet, renderMarkdownLatex, type Snippet } from "./logic";
import { texToMarkdown } from "./tex";

type ViewMode = "split" | "edit" | "preview";

type Texts = ReturnType<typeof useMessages>["tools"]["markdown-latex"]["ui"];

type Notice = { tone: "info" | "error"; text: string };

const snippetDefs: { key: keyof Texts["snippets"]; snippet: Snippet }[] = [
  { key: "fraction", snippet: { math: "\\frac{a}{b}", display: false } },
  { key: "integral", snippet: { math: "\\int_{0}^{\\infty} e^{-x}\\,dx = 1", display: true } },
  { key: "sum", snippet: { math: "\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}", display: true } },
  { key: "matrix", snippet: { math: "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}", display: true } },
  { key: "aligned", snippet: { math: "\\begin{aligned}\nf(x) &= x^2 + 2x + 1 \\\\\n&= (x + 1)^2\n\\end{aligned}", display: true } },
  { key: "table", snippet: { block: "| A | B |\n|---|---|\n| 1 | 2 |" } },
];

const accept = ".md,.markdown,.tex,.txt,text/markdown,text/plain,text/x-tex";

function absoluteUrls(css: string, base: string) {
  return css.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (_, _quote: string, url: string) => `url("${new URL(url, base).href}")`);
}

function katexCss() {
  const rules: string[] = [];
  const visit = (list: CSSRuleList, base: string) => {
    for (const rule of Array.from(list)) {
      if (rule instanceof CSSFontFaceRule) {
        if (rule.style.getPropertyValue("font-family").includes("KaTeX")) rules.push(absoluteUrls(rule.cssText, base));
      } else if (rule instanceof CSSStyleRule) {
        if (rule.selectorText.includes(".katex")) rules.push(absoluteUrls(rule.cssText, base));
      } else if (rule instanceof CSSGroupingRule) {
        visit(rule.cssRules, base);
      }
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    let list: CSSRuleList;
    try {
      list = sheet.cssRules;
    } catch {
      continue;
    }
    visit(list, sheet.href ?? document.baseURI);
  }
  return rules.join("\n");
}

export default function MarkdownLatex({ lang }: { lang: Lang }) {
  const t = useMessages().tools["markdown-latex"].ui;
  const [source, setSource] = useState(() => t.sample);
  const [mode, setMode] = useState<ViewMode>("split");
  const [fileName, setFileName] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const printFrame = useRef<HTMLIFrameElement | null>(null);

  const openFile = useEffectEvent(async (file: File) => {
    let text: string;
    try {
      text = decodeBytes(new Uint8Array(await file.arrayBuffer())).replace(/\r\n?/g, "\n");
    } catch {
      setNotice({ tone: "error", text: t.unreadable });
      return;
    }
    const tex = /\.(?:tex|ltx)$/i.test(file.name);
    setSource(tex ? texToMarkdown(text) : text);
    setFileName(file.name);
    setNotice(tex ? { tone: "info", text: t.texNotice(file.name) } : null);
  });

  useEffect(() => {
    const [handed] = takeAllFiles();
    if (handed) void openFile(handed);
  }, []);

  useEffect(() => () => printFrame.current?.remove(), []);

  const html = useMemo(() => renderMarkdownLatex(source), [source]);
  const deferredSource = useDeferredValue(source);
  const portable = useMemo(() => renderMarkdownLatex(deferredSource, "mathml"), [deferredSource]);
  const stem = (fileName && baseName(fileName)) || t.fileName;
  const title = documentTitle(source) ?? (fileName ? stem : t.docTitle);

  function insert(snippet: Snippet) {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? source.length;
    const end = el?.selectionEnd ?? source.length;
    const next = insertSnippet(source, start, end, snippet);
    setSource(next.text);
    if (!el) return;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.caret, next.caret);
    });
  }

  function printDocument() {
    printFrame.current?.remove();
    const frame = document.createElement("iframe");
    frame.title = title;
    frame.tabIndex = -1;
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    frame.addEventListener(
      "load",
      async () => {
        const view = frame.contentWindow;
        const doc = frame.contentDocument;
        if (!view || !doc) return;
        doc.body.getBoundingClientRect();
        await doc.fonts.ready;
        view.focus();
        view.print();
      },
      { once: true },
    );
    frame.srcdoc = buildPrintableHtml(title, html, lang, katexCss());
    document.body.append(frame);
    printFrame.current = frame;
  }

  function downloadMd() {
    saveBlob(new Blob([source], { type: "text/markdown;charset=utf-8" }), `${stem}.md`);
  }

  function downloadHtml() {
    saveBlob(new Blob([buildPrintableHtml(title, renderMarkdownLatex(source, "mathml"), lang)], { type: "text/html;charset=utf-8" }), `${stem}.html`);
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
          accept={accept}
          onFile={(file) => void openFile(file)}
          onReject={() => setNotice({ tone: "error", text: t.wrongFile })}
        />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <CopyButton value={portable} label={t.copyHtml} />
          <Button variant="outline" size="sm" onClick={downloadMd}>
            <DownloadIcon />
            .md
          </Button>
          <Button variant="outline" size="sm" onClick={downloadHtml}>
            <DownloadIcon />
            .html
          </Button>
          <MainButton size="sm" onClick={printDocument}>
            <PrinterIcon />
            {t.printPdf}
          </MainButton>
        </div>
      </div>

      {notice && (
        <div
          role={notice.tone === "error" ? "alert" : "status"}
          className={cn(
            "flex items-start gap-3 rounded-xl border px-4 py-3 text-sm text-pretty",
            notice.tone === "error" ? "border-destructive/40 text-destructive" : "bg-card",
          )}
        >
          <p className="min-w-0 flex-1">{notice.text}</p>
          <Button variant="ghost" size="icon-xs" aria-label={t.dismiss} onClick={() => setNotice(null)}>
            <XIcon />
          </Button>
        </div>
      )}

      {mode !== "preview" && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-muted-foreground">{t.insert}:</span>
          {snippetDefs.map((item) => (
            <Button key={item.key} variant="outline" size="xs" onClick={() => insert(item.snippet)}>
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
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )}
      </div>
    </div>
  );
}
