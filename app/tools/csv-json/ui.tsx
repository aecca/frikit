import { FileInput } from "@ui-sdk/react/file-input";
import { useEffect, useEffectEvent, useId, useMemo, useState } from "react";
import { CodeView } from "~/components/code-view";
import { CopyButton } from "~/components/copy-button";
import { DataTable } from "~/components/data-table";
import { DropStage } from "~/components/file-drop";
import { DownloadIcon, FileWarningIcon, LoaderCircleIcon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import { describeJsonError } from "~/lib/json-problems";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { useWorkerJob } from "~/lib/worker-job";
import { tableXlsx } from "~/lib/xlsx";
import { decodeBytes, type Delimiter, delimiters, outputDelimiter, outputName, type Reading } from "./logic";
import type { Job } from "./worker";

const accept = ".csv,.tsv,.txt,.json,text/csv,text/plain,text/tab-separated-values,application/json";

function createWorker() {
  return new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
}

type Source = { name: string | null; size: number; text: string };

type View = "table" | "json";

type Problem = "notText" | "unreadable" | "clipboard";

type Read = Exclude<Reading, { problem: unknown }>;

function useReading(text: string, delimiter: Delimiter | null, header: boolean | null, output: Delimiter) {
  const job = useMemo(() => (text.trim() ? { text, delimiter, header, output } : null), [text, delimiter, header, output]);
  const done = useWorkerJob<Job, Reading>(createWorker, job, text.length < 200_000 ? 0 : 150);
  return done && done.job.text === text ? done.result : undefined;
}

function usePastedText(onText: (text: string) => void) {
  const receive = useEffectEvent(onText);
  useEffect(() => {
    function pasted(event: ClipboardEvent) {
      if (event.clipboardData?.files.length) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, [contenteditable]")) return;
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (!text.trim()) return;
      event.preventDefault();
      receive(text);
    }
    document.addEventListener("paste", pasted);
    return () => document.removeEventListener("paste", pasted);
  }, []);
}

function Start({
  problem,
  onFile,
  onText,
  onProblem,
}: {
  problem: Problem | null;
  onFile: (file: File) => void;
  onText: (text: string) => void;
  onProblem: (problem: Problem) => void;
}) {
  const t = useMessages().tools["csv-json"].ui;
  usePastedText(onText);

  async function readClipboard() {
    const text = await navigator.clipboard.readText().catch(() => "");
    if (text.trim()) onText(text);
    else onProblem("clipboard");
  }

  return (
    <WorkspaceEmpty className="gap-3">
      <FileInput
        className="flex flex-1 flex-col"
        accept={accept}
        value={[]}
        onValueChange={(files) => {
          if (files[0]) onFile(files[0]);
        }}
        onReject={() => onProblem("notText")}
      >
        <DropStage
          title={t.dropTitle}
          hint={t.dropHint}
          choose={t.choose}
          extra={
            <Button variant="outline" size="lg" onClick={() => void readClipboard()}>
              {t.paste}
            </Button>
          }
        />
      </FileInput>
      {problem && (
        <p role="alert" className="self-center text-center text-sm text-destructive">
          {t[problem]}
        </p>
      )}
    </WorkspaceEmpty>
  );
}

function Views({ source, reading }: { source: Source; reading: Reading | undefined }) {
  const { tools, jsonProblems } = useMessages();
  const t = tools["csv-json"].ui;
  if (!reading) {
    return (
      <p className="grid animate-in place-content-center justify-items-center gap-3 py-16 text-sm text-muted-foreground duration-200 fill-mode-both fade-in [animation-delay:300ms]">
        <LoaderCircleIcon aria-hidden className="size-5 animate-spin" />
        {t.converting}
      </p>
    );
  }
  if ("problem" in reading) {
    return (
      <>
        <p role="alert" className="flex items-start gap-2 text-sm text-pretty text-destructive">
          <FileWarningIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          {reading.error ? `${t.problems.json} ${describeJsonError(jsonProblems, reading.error)}` : t.problems[reading.problem]}
        </p>
        <CodeView code={source.text} language="json" ariaLabel="JSON" lineNumbers mark={reading.error?.line} className="max-h-(--stage-h) min-h-0" />
      </>
    );
  }
  return (
    <>
      <TabsContent value="table" className="grid min-h-0">
        <DataTable headers={reading.grid.names} rows={reading.grid.rows} label={t.views.table} empty={t.noRows} className="max-h-(--stage-h)" />
      </TabsContent>
      <TabsContent value="json" className="grid min-h-0">
        <CodeView code={reading.json} language="json" ariaLabel="JSON" lineNumbers className="max-h-(--stage-h)" />
      </TabsContent>
    </>
  );
}

function Options({
  reading,
  delimiter,
  output,
  header,
  onDelimiter,
  onOutput,
  onHeader,
}: {
  reading: Read;
  delimiter: Delimiter | null;
  output: Delimiter;
  header: boolean | null;
  onDelimiter: (delimiter: Delimiter) => void;
  onOutput: (output: Delimiter) => void;
  onHeader: (header: boolean) => void;
}) {
  const t = useMessages().tools["csv-json"].ui;
  const id = useId();
  const fromCsv = reading.from === "csv";
  return (
    <PanelGroup label={fromCsv ? t.delimiter : t.csvDelimiter} labelId={`${id}-delimiter`}>
        <Select
          items={delimiters.map((value) => ({ value, label: t.delimiters[value] }))}
          value={fromCsv ? (delimiter ?? reading.delimiter) : output}
          onValueChange={(next: Delimiter | null) => {
            if (!next) return;
            if (fromCsv) onDelimiter(next);
            else onOutput(next);
          }}
        >
          <SelectTrigger aria-labelledby={`${id}-delimiter`} className="w-full">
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
        {fromCsv && (
          <Label className="flex w-fit items-center gap-2 pt-1 text-sm font-normal">
            <Checkbox checked={header ?? reading.header} onCheckedChange={(checked) => onHeader(checked === true)} />
            {t.header}
          </Label>
        )}
        {reading.from === "json" && reading.list && <p className="text-sm text-muted-foreground">{t.list(reading.list)}</p>}
    </PanelGroup>
  );
}

function Downloads({ source, reading }: { source: Source; reading: Read }) {
  const t = useMessages().tools["csv-json"].ui;
  const main = reading.from === "json" ? "csv" : "json";
  const text = reading.from === "json" ? reading.csv : reading.json;

  function download(to: "json" | "csv" | "xlsx") {
    const name = outputName(source.name, to, t.file);
    if (to === "xlsx") saveBlob(tableXlsx(t.file, reading.grid.names, reading.grid.rows), name);
    else if (to === "csv") saveBlob(new Blob(["﻿", text], { type: "text/csv;charset=utf-8" }), name);
    else saveBlob(new Blob([reading.json], { type: "application/json" }), name);
  }

  return (
    <PanelResult>
      <MainButton size="lg" className="w-full" onClick={() => download(main)}>
        <DownloadIcon />
        {t.download(main)}
      </MainButton>
      <div className="grid grid-cols-2 gap-2">
        <CopyButton value={text} label={t.copy[main]} size="sm" />
        <Button variant="outline" size="sm" onClick={() => download("xlsx")}>
          <DownloadIcon />
          {t.excel}
        </Button>
      </div>
    </PanelResult>
  );
}

function summary(reading: Reading | undefined, source: Source, locale: string, t: ReturnType<typeof useMessages>["tools"]["csv-json"]["ui"]) {
  const size = source.name ? formatBytes(source.size, locale) : null;
  if (!reading || "problem" in reading) return size ?? undefined;
  const rows = reading.grid.rows.length;
  const columns = reading.grid.names.length;
  return [t.rows(rows, formatNumber(rows, locale)), t.columns(columns, formatNumber(columns, locale)), size].filter(Boolean).join(" · ");
}

export default function CsvJson({ lang }: { lang: Lang }) {
  const t = useMessages().tools["csv-json"].ui;
  const locale = useNumberLocale(lang);
  const [source, setSource] = useState<Source | null>(null);
  const [delimiter, setDelimiter] = useState<Delimiter | null>(null);
  const [output, setOutput] = useState<Delimiter | null>(null);
  const [header, setHeader] = useState<boolean | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [view, setView] = useState<View>("table");
  const outputChoice = output ?? outputDelimiter(locale);
  const reading = useReading(source?.text ?? "", delimiter, header, outputChoice);
  const read = reading && !("problem" in reading) ? reading : null;

  function load(next: Source) {
    setSource(next);
    setDelimiter(null);
    setHeader(null);
    setProblem(null);
    setView("table");
  }

  async function open(file: File) {
    const bytes = await file.arrayBuffer().catch(() => null);
    if (bytes === null) {
      setProblem("unreadable");
      return;
    }
    load({ name: file.name, size: file.size, text: decodeBytes(new Uint8Array(bytes)) });
  }

  const receiveHanded = useEffectEvent((file: File) => {
    void open(file);
  });

  useEffect(() => {
    const [handed] = takeAllFiles();
    if (handed) receiveHanded(handed);
  }, []);

  if (!source) {
    return (
      <Start
        problem={problem}
        onFile={(file) => void open(file)}
        onText={(text) => load({ name: null, size: text.length, text })}
        onProblem={setProblem}
      />
    );
  }

  const title = source.name ?? t.pasted;

  return (
    <Workspace className={read ? undefined : "@2xl/main:grid-cols-1 @5xl/main:grid-cols-1"}>
      <Canvas aria-label={title}>
        <Tabs value={view} onValueChange={(next) => setView(next === "json" ? "json" : "table")} className="min-h-0 flex-1 gap-3">
          <CanvasBar title={title} meta={summary(reading, source, locale, t)}>
            {read && (
              <TabsList>
                <TabsTrigger value="table" className="px-2.5">
                  {t.views.table}
                </TabsTrigger>
                <TabsTrigger value="json" className="px-2.5">
                  {t.views.json}
                </TabsTrigger>
              </TabsList>
            )}
            <Button variant="ghost" size="icon-sm" aria-label={t.remove} onClick={() => setSource(null)}>
              <XIcon />
            </Button>
          </CanvasBar>
          <Views source={source} reading={reading} />
        </Tabs>
      </Canvas>
      {read && (
        <Panel aria-label={t.options}>
          <Options
            reading={read}
            delimiter={delimiter}
            output={outputChoice}
            header={header}
            onDelimiter={setDelimiter}
            onOutput={setOutput}
            onHeader={setHeader}
          />
          <Downloads source={source} reading={read} />
        </Panel>
      )}
    </Workspace>
  );
}
