import { DownloadIcon, FileSpreadsheetIcon, XIcon } from "lucide-react";
import { useEffect, useEffectEvent, useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileList, FileRow } from "~/components/file-list";
import { OpenFile } from "~/components/open-file";
import { StatusMark } from "~/components/status-mark";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import { describeJsonError } from "~/lib/json-problems";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { preview } from "~/lib/text";
import { useWorkerJob } from "~/lib/worker-job";
import {
  type Conversion,
  decodeBytes,
  type Delimiter,
  delimiters,
  looksLikeJson,
  outputDelimiter,
  outputName,
} from "./logic";
import type { Job } from "./worker";

const accept = ".csv,.tsv,.txt,.json,text/csv,text/plain,text/tab-separated-values,application/json";
const editableSize = 1_000_000;

function createWorker() {
  return new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
}

type Source = { name: string; size: number; editable: boolean };

type Written = Extract<Conversion, { text: string }>;

type Failure = Exclude<Conversion, Written>;

function useConversion(text: string, delimiter: Delimiter | null, header: boolean | null, output: Delimiter) {
  const job = useMemo(
    () => (text.trim() ? { text, delimiter, header, output } : null),
    [text, delimiter, header, output],
  );
  const done = useWorkerJob<Job, Conversion>(createWorker, job, text.length < 200_000 ? 0 : 150);
  const shown = text.trim() ? done : null;
  return { current: shown !== null && shown.job === job, result: shown?.result };
}

function Options({
  id,
  toCsv,
  read,
  delimiter,
  output,
  header,
  onDelimiter,
  onOutput,
  onHeader,
}: {
  id: string;
  toCsv: boolean;
  read: Extract<Conversion, { to: "json" }> | null;
  delimiter: Delimiter | null;
  output: Delimiter;
  header: boolean | null;
  onDelimiter: (delimiter: Delimiter) => void;
  onOutput: (output: Delimiter) => void;
  onHeader: (header: boolean) => void;
}) {
  const t = useMessages().tools["csv-json"].ui;
  return (
    <>
      <div className="flex items-center gap-2.5">
        <Label htmlFor={`${id}-delimiter`} className="font-normal text-muted-foreground">
          {t.delimiter}
        </Label>
        <Select
          items={delimiters.map((value) => ({ value, label: t.delimiters[value] }))}
          value={toCsv ? output : (delimiter ?? read?.delimiter ?? ",")}
          onValueChange={(next: Delimiter | null) => {
            if (!next) return;
            if (toCsv) onOutput(next);
            else onDelimiter(next);
          }}
        >
          <SelectTrigger id={`${id}-delimiter`} size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {delimiters.map((value) => (
              <SelectItem key={value} value={value} label={t.delimiters[value]}>
                {t.delimiters[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {!toCsv && (
        <Label className="flex w-fit items-center gap-2 font-normal">
          <Checkbox checked={header ?? read?.header ?? true} onCheckedChange={(checked) => onHeader(checked === true)} />
          {t.header}
        </Label>
      )}
    </>
  );
}

function SourceField({
  id,
  locale,
  file,
  text,
  result,
  onChange,
}: {
  id: string;
  locale: string;
  file: Source | null;
  text: string;
  result: Conversion | undefined;
  onChange: (text: string) => void;
}) {
  const t = useMessages().tools["csv-json"].ui;
  if (file && !file.editable) {
    return (
      <FileList>
        <FileRow icon={<FileSpreadsheetIcon />} name={file.name} meta={formatBytes(file.size, locale)}>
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
        id={id}
        value={text}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t.placeholder}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        aria-invalid={result && !("text" in result) ? true : undefined}
        aria-describedby={result ? `${id}-status` : undefined}
        className="h-64 resize-y p-4 font-mono text-[13px] leading-relaxed field-sizing-fixed [tab-size:4] md:text-[13px]"
      />
    </div>
  );
}

function Output({
  id,
  locale,
  written,
  failure,
  current,
  onDownload,
}: {
  id: string;
  locale: string;
  written: Written | null;
  failure: Failure | null;
  current: boolean;
  onDownload: () => void;
}) {
  const { tools, jsonProblems } = useMessages();
  const t = tools["csv-json"].ui;
  const display = useMemo(() => {
    if (!written) return null;
    const cut = preview(written.text);
    return { text: written.to === "csv" ? cut.text.replace(/\r\n?/g, "\n") : cut.text, cut: cut.cut };
  }, [written]);

  return (
    <div className="grid gap-3">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p id={`${id}-status`} aria-live="polite" className="flex min-w-0 items-start gap-2 text-pretty">
          {written ? (
            <span className="tabular-nums">
              <span className="font-medium">{t.directions[written.to]}</span>
              <span className="text-muted-foreground">
                {" · "}
                {t.rows(written.rows, formatNumber(written.rows, locale))}
                {written.to === "csv" && written.list ? ` ${t.list(written.list)}` : ""}
                {" · "}
                {t.columns(written.columns, formatNumber(written.columns, locale))}
                {!current && ` · ${t.converting}`}
              </span>
            </span>
          ) : (
            failure && (
              <>
                <span aria-hidden="true" className="pt-0.5">
                  <StatusMark ok={false} label={t.failed} />
                </span>
                <span>{failure.error ? describeJsonError(jsonProblems, failure.error) : t.problems[failure.problem]}</span>
              </>
            )
          )}
        </p>
        {written && (
          <div className="flex gap-2">
            <CopyButton value={current ? written.text : ""} />
            <Button variant="outline" disabled={!current} onClick={onDownload}>
              <DownloadIcon />
              {t.download(written.to)}
            </Button>
          </div>
        )}
      </div>
      {display && (
        <>
          <Textarea
            readOnly
            aria-label={t.result}
            value={display.text}
            wrap="off"
            spellCheck={false}
            className="max-h-96 min-h-24 resize-y p-4 font-mono text-[13px] leading-relaxed [tab-size:4] md:text-[13px]"
          />
          {display.cut && <p className="text-sm text-muted-foreground">{t.cut}</p>}
        </>
      )}
    </div>
  );
}

export default function CsvJson({ lang }: { lang: Lang }) {
  const t = useMessages().tools["csv-json"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [text, setText] = useState("");
  const [file, setFile] = useState<Source | null>(null);
  const [delimiter, setDelimiter] = useState<Delimiter | null>(null);
  const [output, setOutput] = useState<Delimiter | null>(null);
  const [header, setHeader] = useState<boolean | null>(null);
  const [fileProblem, setFileProblem] = useState<"notText" | "unreadable" | null>(null);
  const toCsv = looksLikeJson(text);
  const outputChoice = output ?? outputDelimiter(locale);
  const { current, result } = useConversion(text, delimiter, header, outputChoice);
  const read = result?.to === "json" ? result : null;
  const written = result && "text" in result ? result : null;
  const failure = result && !("text" in result) ? result : null;

  function change(next: string) {
    setText(next);
    setFileProblem(null);
    if (!next.trim()) {
      setFile(null);
      setDelimiter(null);
      setHeader(null);
    }
  }

  async function open(chosen: File) {
    const bytes = await chosen.arrayBuffer().catch(() => null);
    if (bytes === null) {
      setFileProblem("unreadable");
      return;
    }
    const content = decodeBytes(new Uint8Array(bytes));
    const editable = content.length <= editableSize;
    change(editable ? content.replace(/\r\n?/g, "\n") : content);
    setDelimiter(null);
    setHeader(null);
    setFile({ name: chosen.name, size: chosen.size, editable });
  }

  const receiveHanded = useEffectEvent((chosen: File) => {
    void open(chosen);
  });

  useEffect(() => {
    const [handed] = takeAllFiles();
    if (handed) receiveHanded(handed);
  }, []);

  function download() {
    if (!written) return;
    const name = outputName(file?.name ?? null, written.to, t.file);
    saveBlob(
      written.to === "csv"
        ? new Blob(["﻿", written.text], { type: "text/csv;charset=utf-8" })
        : new Blob([written.text], { type: "application/json" }),
      name,
    );
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Options
          id={id}
          toCsv={toCsv}
          read={read}
          delimiter={delimiter}
          output={outputChoice}
          header={header}
          onDelimiter={setDelimiter}
          onOutput={setOutput}
          onHeader={setHeader}
        />
        <OpenFile
          accept={accept}
          onFile={open}
          onReject={() => setFileProblem("notText")}
          className="ml-auto"
        />
      </div>
      {fileProblem && (
        <p role="alert" className="text-sm text-destructive">
          {t[fileProblem]}
        </p>
      )}
      <SourceField id={id} locale={locale} file={file} text={text} result={result} onChange={change} />
      {!current && !result && text.length > 300_000 && <p className="text-sm text-muted-foreground">{t.converting}</p>}
      {result && (
        <Output id={id} locale={locale} written={written} failure={failure} current={current} onDownload={download} />
      )}
    </div>
  );
}
