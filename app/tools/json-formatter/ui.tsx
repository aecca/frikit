import { DownloadIcon, FileBracesIcon, TextCursorInputIcon, XIcon } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileList, FileRow } from "~/components/file-list";
import { OpenFile } from "~/components/open-file";
import { StatusMark } from "~/components/status-mark";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { type JsonError, type JsonResult, type Spacing, spacings } from "~/lib/json";
import { jsonProblems } from "~/lib/json-problems";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { preview, utf8Length } from "~/lib/text";
import { useWorkerJob } from "~/lib/worker-job";
import { errorExcerpt, jsonName } from "./logic";
import type { Job } from "./worker";

const accept = "application/json,.json,.geojson,.har,.webmanifest,text/plain,.txt";
const editableSize = 1_000_000;

function createWorker() {
  return new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
}

const texts = {
  es: {
    label: "JSON",
    placeholder: "Pega tu JSON aquí",
    notJson: "Elige un archivo .json.",
    unreadable: "No se pudo abrir ese archivo.",
    layout: "Formato",
    spacings: { two: "2 espacios", four: "4 espacios", tab: "Tab", none: "Minificado" },
    sortKeys: "Ordenar claves",
    valid: "JSON válido",
    invalid: "JSON con errores",
    checking: "Revisando…",
    result: "JSON formateado",
    download: "Descargar .json",
    show: "Ver en el texto",
    remove: "Quitar",
    cut: "Aquí se ve solo el comienzo. Copia o descarga el resultado completo.",
    names: { file: "datos", formatted: "formateado", minified: "minificado" },
  },
  pt: {
    label: "JSON",
    placeholder: "Cole seu JSON aqui",
    notJson: "Escolha um arquivo .json.",
    unreadable: "Não foi possível abrir esse arquivo.",
    layout: "Formato",
    spacings: { two: "2 espaços", four: "4 espaços", tab: "Tab", none: "Minificado" },
    sortKeys: "Ordenar chaves",
    valid: "JSON válido",
    invalid: "JSON com erros",
    checking: "Verificando…",
    result: "JSON formatado",
    download: "Baixar .json",
    show: "Ver no texto",
    remove: "Remover",
    cut: "Aqui aparece só o começo. Copie ou baixe o resultado completo.",
    names: { file: "dados", formatted: "formatado", minified: "minificado" },
  },
  en: {
    label: "JSON",
    placeholder: "Paste your JSON here",
    notJson: "Choose a .json file.",
    unreadable: "That file couldn't be opened.",
    layout: "Format",
    spacings: { two: "2 spaces", four: "4 spaces", tab: "Tab", none: "Minified" },
    sortKeys: "Sort keys",
    valid: "Valid JSON",
    invalid: "Invalid JSON",
    checking: "Checking…",
    result: "Formatted JSON",
    download: "Download .json",
    show: "Show in the text",
    remove: "Remove",
    cut: "Only the beginning is shown here. Copy or download the full result.",
    names: { file: "data", formatted: "formatted", minified: "minified" },
  },
};

function Excerpt({ text, error }: { text: string; error: JsonError }) {
  const lines = errorExcerpt(text, error);
  return (
    <pre className="overflow-x-auto rounded-lg border bg-card py-3 font-mono text-[13px] leading-relaxed [tab-size:4]">
      {lines.map((line) => (
        <div key={line.number} className="flex gap-4 px-4">
          <span className="w-10 shrink-0 text-right text-muted-foreground tabular-nums select-none">{line.number}</span>
          <code>
            {line.mark ? (
              <>
                {line.text.slice(0, line.mark.start)}
                <mark className="rounded-xs bg-destructive/20 text-foreground underline decoration-destructive decoration-2 underline-offset-4">
                  {line.text.slice(line.mark.start, line.mark.end) || " "}
                </mark>
                {line.text.slice(line.mark.end)}
              </>
            ) : (
              line.text
            )}
          </code>
        </div>
      ))}
    </pre>
  );
}

export default function JsonFormatter({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const m = jsonProblems[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<{ name: string; size: number; editable: boolean } | null>(null);
  const [spacing, setSpacing] = useState<Spacing>("two");
  const [sortKeys, setSortKeys] = useState(false);
  const [fileProblem, setFileProblem] = useState<"notJson" | "unreadable" | null>(null);
  const job = useMemo(() => (text.trim() ? { text, spacing, sortKeys } : null), [text, spacing, sortKeys]);
  const done = useWorkerJob<Job, JsonResult>(createWorker, job, text.length < 200_000 ? 0 : 150);
  const shown = text.trim() ? done : null;
  const current = shown?.job.text === text && shown.job.spacing === spacing && shown.job.sortKeys === sortKeys;
  const pending = !current && text.length > 300_000;
  const shownResult = useMemo(
    () =>
      shown?.result.valid
        ? { sizes: [utf8Length(shown.job.text), utf8Length(shown.result.text)], preview: preview(shown.result.text) }
        : null,
    [shown],
  );

  function change(next: string) {
    setText(next);
    setFileProblem(null);
    if (!next) setFile(null);
  }

  async function open(chosen: File) {
    const content = await chosen.text().catch(() => null);
    if (content === null) {
      setFileProblem("unreadable");
      return;
    }
    change(content.replace(/\r\n?/g, "\n"));
    setFile({ name: chosen.name, size: chosen.size, editable: content.length <= editableSize });
  }

  function showInText(error: JsonError) {
    const area = field.current;
    if (!area) return;
    area.focus();
    area.setSelectionRange(error.offset, error.offset + Math.max(1, error.length));
  }

  const result = shown?.result;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <SegmentedControl
          aria-label={t.layout}
          value={spacing}
          onValueChange={setSpacing}
          options={spacings.map((value) => ({ value, label: t.spacings[value] }))}
        />
        <Label className="flex w-fit items-center gap-2 font-normal">
          <Checkbox checked={sortKeys} onCheckedChange={(checked) => setSortKeys(checked === true)} />
          {t.sortKeys}
        </Label>
        <OpenFile lang={lang} accept={accept} onFile={open} onReject={() => setFileProblem("notJson")} className="ml-auto" />
      </div>
      {fileProblem && (
        <p role="alert" className="text-sm text-destructive">
          {t[fileProblem]}
        </p>
      )}
      {file && !file.editable ? (
        <FileList>
          <FileRow icon={<FileBracesIcon />} name={file.name} meta={formatBytes(file.size, locale)}>
            <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${file.name}`} onClick={() => change("")}>
              <XIcon />
            </Button>
          </FileRow>
        </FileList>
      ) : (
        <div>
          <label htmlFor={id} className="sr-only">
            {t.label}
          </label>
          <Textarea
            ref={field}
            id={id}
            value={text}
            onChange={(event) => change(event.target.value)}
            placeholder={t.placeholder}
            spellCheck={false}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            aria-invalid={result && !result.valid ? true : undefined}
            aria-describedby={result && !result.valid ? `${id}-status` : undefined}
            className="h-64 resize-y p-4 font-mono text-[13px] leading-relaxed field-sizing-fixed [tab-size:4] md:text-[13px]"
          />
        </div>
      )}
      {pending && !result && <p className="text-sm text-muted-foreground">{t.checking}</p>}
      {shown && result && (
        <div className="grid gap-3">
          <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p id={`${id}-status`} aria-live="polite" className="flex min-w-0 items-start gap-2 text-pretty">
              <span aria-hidden="true" className="pt-0.5">
                <StatusMark ok={result.valid} label={result.valid ? t.valid : t.invalid} />
              </span>
              {result.valid ? (
                <span className="tabular-nums">
                  <span className="font-medium">{t.valid}</span>
                  {shownResult && (
                    <span className="text-muted-foreground">
                      {" · "}
                      {formatBytes(shownResult.sizes[0], locale)} → {formatBytes(shownResult.sizes[1], locale)}
                    </span>
                  )}
                  {pending && <span className="text-muted-foreground"> · {t.checking}</span>}
                </span>
              ) : (
                <span>
                  <span className="font-medium">{m.where(result.error.line, result.error.column)}</span>{" "}
                  {m.problems[result.error.problem](result.error)}
                </span>
              )}
            </p>
            {result.valid ? (
              <div className="flex gap-2">
                <CopyButton lang={lang} value={current ? result.text : ""} />
                <Button
                  variant="outline"
                  disabled={!current}
                  onClick={() =>
                    saveBlob(
                      new Blob([result.text], { type: "application/json" }),
                      jsonName(file?.name ?? null, shown.job.spacing === "none", t.names),
                    )
                  }
                >
                  <DownloadIcon />
                  {t.download}
                </Button>
              </div>
            ) : (
              (!file || file.editable) && (
                <Button variant="outline" disabled={!current} onClick={() => showInText(result.error)}>
                  <TextCursorInputIcon />
                  {t.show}
                </Button>
              )
            )}
          </div>
          {shownResult ? (
            <>
              <Textarea
                readOnly
                aria-label={t.result}
                value={shownResult.preview.text}
                wrap={shown.job.spacing === "none" ? "soft" : "off"}
                spellCheck={false}
                className="max-h-96 min-h-24 resize-y p-4 font-mono text-[13px] leading-relaxed [tab-size:4] md:text-[13px]"
              />
              {shownResult.preview.cut && <p className="text-sm text-muted-foreground">{t.cut}</p>}
            </>
          ) : (
            !result.valid && <Excerpt text={shown.job.text} error={result.error} />
          )}
        </div>
      )}
    </div>
  );
}
