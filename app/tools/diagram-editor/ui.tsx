import { cn } from "cn";
import { type CSSProperties, useEffect, useId, useMemo, useRef, useState } from "react";
import { CodeEditor, replaceText } from "~/components/code-editor";
import { ContinueWith } from "~/components/continue-with";
import { CopyButton } from "~/components/copy-button";
import { AlertTriangleIcon, CheckIcon, DatabaseIcon, DownloadIcon, ImageIcon, ZoomInIcon, ZoomOutIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { OpenFile } from "~/components/open-file";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Tip } from "~/components/ui/tooltip";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { fitCanvas } from "~/lib/canvas-size";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes } from "~/lib/files";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { checkers } from "~/lib/stage";
import { recordOf, storedValue } from "~/lib/stored";
import { draw, type Drawing, markdownOf, type Outcome, pngOf, type Problem, standaloneSvg } from "./render";
import { isSql, longest, textOf } from "./source";
import { starters, type TemplateId, templateIds, templates } from "./templates";
import { isThemeId, type ThemeId, themeBackground, themeIds, themeVariables } from "./themes";
import { useViewport } from "./viewport";

type Texts = Messages["tools"]["diagram-editor"]["ui"];
type Format = "png" | "svg";
type Scale = "1" | "2" | "4";
type FileProblem = "tooBig" | "notText" | "unreadable";
type Draft = { code: string | null; name: string; theme: ThemeId; format: Format; scale: Scale; transparent: boolean };

const emptyDraft: Draft = { code: null, name: "", theme: "light", format: "png", scale: "2", transparent: false };
const fileLimit = 1024 * 1024;
const accept = ".mmd,.mermaid,.md,.markdown,.txt,.sql,text/plain,text/markdown";
const scales: { value: Scale; label: string }[] = [
  { value: "1", label: "1×" },
  { value: "2", label: "2×" },
  { value: "4", label: "4×" },
];

function readDraft(raw: unknown): Draft {
  const value = recordOf(raw);
  return {
    code: typeof value.code === "string" ? value.code.slice(0, longest) : null,
    name: typeof value.name === "string" ? value.name.slice(0, 120) : "",
    theme: isThemeId(value.theme) ? value.theme : emptyDraft.theme,
    format: value.format === "svg" ? "svg" : "png",
    scale: value.scale === "1" || value.scale === "4" ? value.scale : "2",
    transparent: value.transparent === true,
  };
}

const draft = storedValue("frikit:diagram-editor", readDraft, emptyDraft);

function change(next: Partial<Draft>) {
  draft.update((current) => ({ ...current, ...next }));
}

function setCode(code: string) {
  change({ code });
}

function problemText(problem: Problem, t: Texts) {
  switch (problem.kind) {
    case "syntax":
      return problem.line > 0 ? t.problems.syntax(problem.line, problem.column) : t.problems.syntaxSomewhere;
    case "meaning":
      return problem.line > 0 ? t.problems.meaning(problem.line) : t.problems.meaningSomewhere;
    default:
      return t.problems[problem.kind];
  }
}

export default function DiagramEditor({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["diagram-editor"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const editor = useRef<HTMLTextAreaElement>(null);
  const saved = draft.use();
  const code = saved.code ?? templates.flowchart[lang];
  const blank = code.trim() === "";

  const [result, setResult] = useState<{ outcome: Outcome | null; good: Drawing | null }>({ outcome: null, good: null });
  const [shown, setShown] = useState<Problem | null>(null);
  const [fresh, setFresh] = useState(0);
  const [fileProblem, setFileProblem] = useState<FileProblem | null>(null);
  const [busy, setBusy] = useState(false);
  const [exportError, setExportError] = useState(false);
  const [lastPng, setLastPng] = useState<File | null>(null);

  useEffect(() => {
    if (blank) return;
    let live = true;
    void draw(code).then((outcome) => {
      if (live) setResult((current) => ({ outcome, good: "drawing" in outcome ? outcome.drawing : current.good }));
    });
    return () => {
      live = false;
    };
  }, [code, blank]);

  const outcome = blank ? null : result.outcome;
  const latest = outcome && "drawing" in outcome ? outcome.drawing : null;
  const drawing = blank ? null : (latest ?? result.good);
  const problem = outcome && "problem" in outcome ? outcome.problem : null;
  const source = latest ? latest.source : outcome && "problem" in outcome ? outcome.source : null;
  const dimmed = drawing !== null && latest === null && shown !== null;

  useEffect(() => {
    const timer = setTimeout(() => setShown(problem), problem && result.good ? 600 : 0);
    return () => clearTimeout(timer);
  }, [problem, result.good]);

  const view = useViewport({ width: drawing?.width ?? 0, height: drawing?.height ?? 0 }, `${fresh}:${drawing?.type ?? ""}`);
  const variables = useMemo(() => themeVariables(saved.theme), [saved.theme]);
  const background = saved.transparent ? null : themeBackground(saved.theme);
  const target = drawing ? fitCanvas(drawing.width * Number(saved.scale), drawing.height * Number(saved.scale)) : null;
  const svgFile = useMemo(() => (drawing ? standaloneSvg(drawing.svg, variables, background) : ""), [drawing, variables, background]);
  const markdown = drawing ? markdownOf(drawing.source.code) : "";
  const fileName = baseName(saved.name) || t.fileName;
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }).format(view.place.scale);
  const pixels = (width: number, height: number) => `${formatNumber(width, locale)} × ${formatNumber(height, locale)} px`;
  const marked = shown && "line" in shown && shown.line > 0 ? shown.line : undefined;

  function replaceCode(next: string, name = "") {
    replaceText(editor.current, next, setCode);
    change({ code: next, name });
    setFresh((count) => count + 1);
    setFileProblem(null);
    setLastPng(null);
  }

  function goToLine(line: number, column: number) {
    const area = editor.current;
    if (!area) return;
    const lines = area.value.split("\n");
    const start = lines.slice(0, line - 1).reduce((total, text) => total + text.length + 1, 0);
    const at = start + Math.min(Math.max(0, column - 1), lines[line - 1]?.length ?? 0);
    area.focus();
    area.setSelectionRange(at, at);
    const height = Number.parseFloat(getComputedStyle(area).lineHeight) || 20;
    area.scrollTop = Math.max(0, (line - 4) * height);
  }

  async function openFile(file: File) {
    if (file.size > fileLimit) {
      setFileProblem("tooBig");
      return;
    }
    const text = await file.arrayBuffer().then(
      (buffer) => textOf(new Uint8Array(buffer)),
      () => null,
    );
    if (text === null) setFileProblem("unreadable");
    else replaceCode(text, file.name);
  }

  async function png() {
    if (!drawing || !target) throw new Error("Nothing to export");
    return pngOf(standaloneSvg(drawing.svg, variables, background, target), target.width, target.height);
  }

  async function download() {
    if (!drawing) return;
    setExportError(false);
    if (saved.format === "svg") {
      saveBlob(new Blob([svgFile], { type: "image/svg+xml" }), `${fileName}.svg`);
      return;
    }
    setBusy(true);
    try {
      const file = new File([await png()], `${fileName}.png`, { type: "image/png" });
      saveBlob(file, file.name);
      setLastPng(file);
    } catch {
      setExportError(true);
    } finally {
      setBusy(false);
    }
  }

  async function copyImage() {
    setExportError(false);
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png() })]);
      return true;
    } catch {
      setExportError(true);
      return false;
    }
  }

  return (
    <Workspace className="@2xl/main:grid-cols-[minmax(0,1fr)_22rem] @5xl/main:grid-cols-[minmax(0,1fr)_27rem]">
      <Canvas aria-label={texts.name}>
        <CanvasBar title={drawing ? t.types[drawing.type] : texts.name} meta={drawing ? pixels(drawing.width, drawing.height) : undefined}>
          {drawing && (
            <>
              <Tip label={t.zoomOut}>
                <Button variant="ghost" size="icon-sm" aria-label={t.zoomOut} disabled={view.view.zoom === null} onClick={view.zoomOut}>
                  <ZoomOutIcon />
                </Button>
              </Tip>
              <Tip label={t.fit} describes>
                <Button variant="ghost" size="sm" className="min-w-16 tabular-nums" onClick={view.fit}>
                  {percent}
                </Button>
              </Tip>
              <Tip label={t.zoomIn}>
                <Button variant="ghost" size="icon-sm" aria-label={t.zoomIn} disabled={!view.canZoomIn} onClick={view.zoomIn}>
                  <ZoomInIcon />
                </Button>
              </Tip>
            </>
          )}
        </CanvasBar>

        <div
          ref={view.ref}
          role="group"
          aria-label={t.view}
          tabIndex={drawing ? 0 : -1}
          className={cn(
            "relative h-[min(55dvh,26rem)] overflow-hidden rounded-lg outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/30 md:h-(--stage-h)",
            view.view.zoom === null ? "touch-pan-y" : "cursor-grab touch-none active:cursor-grabbing",
          )}
          style={variables as CSSProperties}
        >
          {drawing && (
            <div
              className={cn(
                "absolute overflow-hidden rounded-md bg-(--pele-bg) shadow-[0_1px_3px_oklch(0_0_0/12%)] transition-opacity duration-200 motion-reduce:transition-none [&>svg]:block [&>svg]:size-full",
                saved.transparent && checkers,
                dimmed && "opacity-40",
              )}
              style={{ left: view.place.left, top: view.place.top, width: view.place.width, height: view.place.height }}
              dangerouslySetInnerHTML={{ __html: drawing.svg }}
            />
          )}
          {blank && (
            <div className="absolute inset-0 grid place-content-center justify-items-center gap-4 p-6 text-center">
              <p className="text-sm font-medium">{t.start}</p>
              <div className="flex max-w-md flex-wrap justify-center gap-2">
                {starters.map((template) => (
                  <Button key={template} variant="outline" size="sm" onClick={() => replaceCode(templates[template][lang])}>
                    {t.templates[template]}
                  </Button>
                ))}
              </div>
              <p className="max-w-sm text-xs text-pretty text-muted-foreground">{t.startHint}</p>
            </div>
          )}
          {!blank && !drawing && !shown && (
            <div className="absolute inset-6 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
          )}
          {shown && (
            <div className={cn("absolute inset-x-3", drawing ? "bottom-3" : "top-1/2 -translate-y-1/2")}>
              <ProblemNote problem={shown} lang={lang} t={t} onGo={goToLine} />
            </div>
          )}
        </div>
      </Canvas>

      <Panel aria-label={texts.name}>
        <div className="grid gap-2.5">
          <div className="flex items-center gap-2">
            <Select
              value={null}
              onValueChange={(template: TemplateId | null) => {
                if (template) replaceCode(templates[template][lang]);
              }}
            >
              <SelectTrigger aria-label={t.template} className="h-9 min-w-0 flex-1">
                <SelectValue className="min-w-0 truncate" placeholder={t.template} />
              </SelectTrigger>
              <SelectContent>
                {templateIds.map((template) => (
                  <SelectItem key={template} value={template} label={t.templates[template]}>
                    {t.templates[template]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <OpenFile accept={accept} onFile={(file) => void openFile(file)} onReject={() => setFileProblem("notText")} />
          </div>
          <CodeEditor
            textareaRef={editor}
            aria-label={t.code}
            placeholder={t.placeholder}
            value={code}
            onValueChange={(next) => {
              setCode(next);
              setFileProblem(null);
            }}
            language={isSql(code) ? "sql" : "mermaid"}
            mark={marked}
            className="h-80 @2xl/main:h-[min(calc(100dvh-30rem),38rem)] @2xl/main:min-h-72"
          />
          {fileProblem && (
            <p role="alert" className="text-xs text-pretty text-destructive">
              {fileProblem === "tooBig" ? t.files.tooBig(formatBytes(fileLimit, locale)) : t.files[fileProblem]}
            </p>
          )}
          {source?.from === "sql" && (
            <div className="flex items-center gap-3 rounded-lg border bg-muted/40 py-2 pr-2 pl-3 text-sm">
              <DatabaseIcon className="size-4 shrink-0 text-muted-foreground" />
              <p className="min-w-0 flex-1 text-pretty">{t.fromSql(source.tables, source.relations)}</p>
              <Button variant="outline" size="sm" onClick={() => replaceCode(source.code, saved.name)}>
                {t.toMermaid}
              </Button>
            </div>
          )}
          {source?.from === "markdown" && <p className="text-xs text-pretty text-muted-foreground">{t.fromMarkdown}</p>}
        </div>

        <PanelGroup label={t.colors} labelId={`${id}-colors`}>
          <SegmentedControl
            aria-labelledby={`${id}-colors`}
            value={saved.theme}
            onValueChange={(theme) => change({ theme })}
            options={themeIds.map((theme) => ({ value: theme, label: t.themes[theme] }))}
          />
          <Label className="flex w-fit items-center gap-2 pt-1 text-sm font-normal">
            <Checkbox checked={saved.transparent} onCheckedChange={(checked) => change({ transparent: checked === true })} />
            {t.transparent}
          </Label>
        </PanelGroup>

        <PanelGroup label={t.image} labelId={`${id}-image`}>
          <SegmentedControl
            aria-labelledby={`${id}-image`}
            value={saved.format}
            onValueChange={(format) => change({ format })}
            options={[
              { value: "png", label: "PNG" },
              { value: "svg", label: "SVG" },
            ]}
          />
          {saved.format === "png" && (
            <>
              <SegmentedControl aria-label={t.scale} value={saved.scale} onValueChange={(scale) => change({ scale })} options={scales} />
              {target && <p className="text-xs text-muted-foreground tabular-nums">{pixels(target.width, target.height)}</p>}
              {target?.reduced && drawing && (
                <p className="text-xs text-pretty text-muted-foreground">
                  {t.reduced(pixels(Math.round(drawing.width * Number(saved.scale)), Math.round(drawing.height * Number(saved.scale))))}
                </p>
              )}
            </>
          )}
        </PanelGroup>

        <PanelResult>
          {exportError && (
            <p role="alert" className="text-xs text-destructive">
              {t.exportFailed}
            </p>
          )}
          <MainButton size="lg" className="w-full" disabled={!drawing || busy} onClick={() => void download()}>
            <DownloadIcon />
            {t.download(saved.format.toUpperCase())}
          </MainButton>
          <div className="flex flex-wrap gap-2">
            <CopyImageButton label={t.copyImage} disabled={!drawing} onCopy={copyImage} />
            <CopyButton value={svgFile} label={t.copySvg} size="sm" />
            <CopyButton value={markdown} label={t.copyMarkdown} size="sm" />
          </div>
          {lastPng && <ContinueWith className="w-full justify-center" files={() => [lastPng]} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function ProblemNote({ problem, lang, t, onGo }: { problem: Problem; lang: Lang; t: Texts; onGo: (line: number, column: number) => void }) {
  const placed = "line" in problem && problem.line > 0 ? problem : null;
  const detail = lang === "en" && "detail" in problem ? problem.detail : "";
  return (
    <div aria-live="polite" className="grid gap-2 rounded-lg border border-destructive/30 bg-background/95 px-3 py-2.5 text-sm shadow-sm backdrop-blur-sm">
      <div className="flex items-start gap-2.5">
        <AlertTriangleIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
        <p className="min-w-0 flex-1 text-pretty">{problemText(problem, t)}</p>
        {placed && (
          <Button variant="outline" size="sm" className="-my-1" onClick={() => onGo(placed.line, placed.column)}>
            {t.goToLine}
          </Button>
        )}
      </div>
      {placed?.snippet && <pre className="overflow-x-auto font-mono text-xs leading-5 text-muted-foreground">{placed.snippet}</pre>}
      {detail && <p className="text-xs text-pretty text-muted-foreground">{detail}</p>}
    </div>
  );
}

function CopyImageButton({ label, disabled, onCopy }: { label: string; disabled: boolean; onCopy: () => Promise<boolean> }) {
  const copiedText = useMessages().app.copied;
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={disabled}
      onClick={async () => {
        if (!(await onCopy())) return;
        setCopied(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? (
        <CheckIcon key="icon-done" className="animate-in duration-200 fade-in-0 zoom-in-75 motion-reduce:animate-none" />
      ) : (
        <ImageIcon key="icon-copy" className="animate-in duration-200 fade-in-0 motion-reduce:animate-none" />
      )}
      <span key={copied ? "label-done" : "label-copy"} className="animate-in duration-200 fade-in-0 motion-reduce:animate-none">
        {copied ? copiedText : label}
      </span>
    </Button>
  );
}
