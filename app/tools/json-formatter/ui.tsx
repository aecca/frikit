import { type RefObject, useEffect, useEffectEvent, useId, useMemo, useRef, useState } from "react";
import { CodeView } from "~/components/code-view";
import { CopyButton } from "~/components/copy-button";
import { FileList, FileRow } from "~/components/file-list";
import { DownloadIcon, FileBracesIcon, LoaderCircleIcon, TextCursorInputIcon, XIcon } from "~/components/icons";
import { OpenFile } from "~/components/open-file";
import { StatusMark } from "~/components/status-mark";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { Working } from "~/components/working";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import { type JsonError, type JsonResult, type Spacing, spacings } from "~/lib/json";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { utf8Length } from "~/lib/text";
import { useWorkerJob } from "~/lib/worker-job";
import { errorExcerpt, jsonName } from "./logic";
import type { Job } from "./worker";

const accept = "application/json,.json,.geojson,.har,.webmanifest,text/plain,.txt";
const editableSize = 1_000_000;

function createWorker() {
  return new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
}

type Source = { name: string; size: number; editable: boolean };

type Done = { job: Job; result: JsonResult };

function useFormatting(text: string, spacing: Spacing, sortKeys: boolean) {
  const job = useMemo(() => (text.trim() ? { text, spacing, sortKeys } : null), [text, spacing, sortKeys]);
  const done = useWorkerJob<Job, JsonResult>(createWorker, job, text.length < 200_000 ? 0 : 150);
  const shown = text.trim() ? done : null;
  const current = shown?.job.text === text && shown.job.spacing === spacing && shown.job.sortKeys === sortKeys;
  return { shown, current, pending: !current && text.length > 300_000 };
}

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

function SourceField({
  id,
  locale,
  field,
  file,
  text,
  invalid,
  onChange,
}: {
  id: string;
  locale: string;
  field: RefObject<HTMLTextAreaElement | null>;
  file: Source | null;
  text: string;
  invalid: boolean;
  onChange: (text: string) => void;
}) {
  const t = useMessages().tools["json-formatter"].ui;
  if (file && !file.editable) {
    return (
      <FileList>
        <FileRow icon={<FileBracesIcon />} name={file.name} meta={formatBytes(file.size, locale)}>
          <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${file.name}`} onClick={() => onChange("")}>
            <XIcon />
          </Button>
        </FileRow>
      </FileList>
    );
  }
  return (
    <div>
      <label htmlFor={id} className="sr-only">
        {t.label}
      </label>
      <Textarea
        ref={field}
        id={id}
        value={text}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t.placeholder}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid ? `${id}-status` : undefined}
        className="max-h-[min(50dvh,28rem)] min-h-32 resize-y p-4 font-mono text-[13px] leading-relaxed field-sizing-content [tab-size:4] md:text-[13px]"
      />
    </div>
  );
}

function Status({
  id,
  locale,
  result,
  sizes,
  pending,
}: {
  id: string;
  locale: string;
  result: JsonResult;
  sizes: number[] | undefined;
  pending: boolean;
}) {
  const { tools, jsonProblems: m } = useMessages();
  const t = tools["json-formatter"].ui;
  return (
    <p id={`${id}-status`} aria-live="polite" className="flex min-w-0 items-start gap-2 text-pretty">
      <span aria-hidden="true" className="pt-0.5">
        <StatusMark ok={result.valid} label={result.valid ? t.valid : t.invalid} />
      </span>
      {result.valid ? (
        <span className="tabular-nums">
          <span className="font-medium">{t.valid}</span>
          {sizes && (
            <span className="text-muted-foreground">
              {" · "}
              {formatBytes(sizes[0], locale)} → {formatBytes(sizes[1], locale)}
            </span>
          )}
          {pending && (
            <span className="text-muted-foreground">
              {" · "}
              <LoaderCircleIcon aria-hidden className="inline size-3.5 -translate-y-px animate-spin text-primary" /> {t.checking}
            </span>
          )}
        </span>
      ) : (
        <span>
          <span className="font-medium">{m.where(result.error.line, result.error.column)}</span>{" "}
          {m.problems[result.error.problem](result.error)}
        </span>
      )}
    </p>
  );
}

function Output({
  id,
  locale,
  shown,
  current,
  pending,
  file,
  onShow,
}: {
  id: string;
  locale: string;
  shown: Done;
  current: boolean;
  pending: boolean;
  file: Source | null;
  onShow: (error: JsonError) => void;
}) {
  const t = useMessages().tools["json-formatter"].ui;
  const result = shown.result;
  const shownResult = useMemo(
    () =>
      shown.result.valid
        ? { sizes: [utf8Length(shown.job.text), utf8Length(shown.result.text)] }
        : null,
    [shown],
  );

  return (
    <div className="grid gap-3">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Status id={id} locale={locale} result={result} sizes={shownResult?.sizes} pending={pending} />
        {result.valid ? (
          <div className="flex gap-2">
            <CopyButton value={current ? result.text : ""} />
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
            <Button variant="outline" disabled={!current} onClick={() => onShow(result.error)}>
              <TextCursorInputIcon />
              {t.show}
            </Button>
          )
        )}
      </div>
      {shownResult && result.valid ? (
        <CodeView
          code={result.text}
          language="json"
          ariaLabel={t.result}
          lineNumbers={shown.job.spacing !== "none"}
          wrap={shown.job.spacing === "none"}
          className="max-h-[min(70dvh,44rem)]"
        />
      ) : (
        !result.valid && <Excerpt text={shown.job.text} error={result.error} />
      )}
    </div>
  );
}

export default function JsonFormatter({ lang }: { lang: Lang }) {
  const t = useMessages().tools["json-formatter"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<Source | null>(null);
  const [spacing, setSpacing] = useState<Spacing>("two");
  const [sortKeys, setSortKeys] = useState(false);
  const [fileProblem, setFileProblem] = useState<"notJson" | "unreadable" | null>(null);
  const { shown, current, pending } = useFormatting(text, spacing, sortKeys);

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

  const receiveHandedOff = useEffectEvent((chosen: File) => {
    void open(chosen);
  });

  useEffect(() => {
    const [handed] = takeAllFiles();
    if (handed) receiveHandedOff(handed);
  }, []);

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
        <OpenFile accept={accept} onFile={open} onReject={() => setFileProblem("notJson")} className="ml-auto" />
      </div>
      {fileProblem && (
        <p role="alert" className="text-sm text-destructive">
          {t[fileProblem]}
        </p>
      )}
      <SourceField
        id={id}
        locale={locale}
        field={field}
        file={file}
        text={text}
        invalid={result?.valid === false}
        onChange={change}
      />
      {pending && !result && <Working className="min-h-72 rounded-xl border bg-card fill-mode-both [animation-delay:300ms]" title={t.checking} />}
      {shown && result && (
        <Output id={id} locale={locale} shown={shown} current={current} pending={pending} file={file} onShow={showInText} />
      )}
    </div>
  );
}
