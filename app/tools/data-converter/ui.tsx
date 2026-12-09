import { useEffect, useId, useMemo, useState } from "react";
import { CodeView } from "~/components/code-view";
import { CopyButton } from "~/components/copy-button";
import { FileList, FileRow } from "~/components/file-list";
import { ArrowLeftRightIcon, DownloadIcon, FileBracesIcon, LoaderCircleIcon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { OpenFile } from "~/components/open-file";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { Working } from "~/components/working";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { useWorkerJob } from "~/lib/worker-job";
import { type Converted, convertText, type DataFormat, otherFormat } from "./logic";
import type { Job } from "./worker";

const formatOptions: { value: DataFormat; label: string }[] = [
  { value: "json", label: "JSON" },
  { value: "yaml", label: "YAML" },
  { value: "toml", label: "TOML" },
];

const sampleJson = `{
  "app": "frikit",
  "offline": true,
  "limits": {
    "maxFileMb": 50,
    "threads": 4
  },
  "languages": ["es", "pt", "en"]
}`;

const editableSize = 1_000_000;
const quickSize = 100_000;

type Source = { name: string; size: number };

function createWorker() {
  return new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
}

function formatOfFile(name: string): DataFormat | null {
  const extension = name.split(".").pop()?.toLowerCase();
  if (extension === "json" || extension === "toml") return extension;
  if (extension === "yaml" || extension === "yml") return "yaml";
  return null;
}

function useConversion(input: string, chosen: DataFormat | null, to: DataFormat, loads: number) {
  const quick = input.length <= quickSize;
  const now = useMemo(() => (quick ? convertText(input, chosen, to) : null), [quick, input, chosen, to]);
  const job = useMemo(() => (quick ? null : { input, chosen, to, loads }), [quick, input, chosen, to, loads]);
  const done = useWorkerJob<Job, Converted>(createWorker, job, 150);
  if (now) return { converted: now, pending: false };
  const shown = done && done.job.loads === loads ? done.result : null;
  return { converted: shown, pending: done?.job !== job };
}

export default function DataConverter({ lang }: { lang: Lang }) {
  const t = useMessages().tools["data-converter"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [input, setInput] = useState(sampleJson);
  const [source, setSource] = useState<Source | null>(null);
  const [loads, setLoads] = useState(0);
  const [chosen, setChosen] = useState<DataFormat | null>(null);
  const [to, setTo] = useState<DataFormat>("yaml");
  const { converted, pending } = useConversion(input, chosen, to, loads);
  const from = chosen ?? converted?.from ?? "json";
  const target = to === from ? otherFormat(from) : to;
  const result = converted?.result;
  const output = !pending && result?.ok ? result.output : "";

  function load(text: string, format: DataFormat | null, name: string, size: number) {
    setInput(text);
    setChosen(format);
    setSource(text.length > editableSize ? { name, size } : null);
    setLoads((current) => current + 1);
  }

  function open(file: File) {
    void file.text().then((text) => load(text, formatOfFile(file.name), file.name, file.size));
  }

  useEffect(() => {
    const [handed] = takeAllFiles();
    if (handed) open(handed);
  }, []);

  function swap() {
    if (output && converted) load(output, converted.to, `datos.${converted.to}`, new Blob([output]).size);
    setTo(from);
  }

  function download() {
    if (!output || !converted) return;
    const mime = converted.to === "json" ? "application/json;charset=utf-8" : "text/plain;charset=utf-8";
    saveBlob(new Blob([output], { type: mime }), `datos.${converted.to}`);
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2">
          <span id={`${id}-from`} className="text-sm text-muted-foreground">
            {t.from}
          </span>
          <SegmentedControl aria-labelledby={`${id}-from`} value={from} onValueChange={setChosen} options={formatOptions} />
        </div>
        <Button variant="ghost" size="icon-sm" aria-label={t.swap} title={t.swap} onClick={swap}>
          <ArrowLeftRightIcon />
        </Button>
        <div className="flex items-center gap-2">
          <span id={`${id}-to`} className="text-sm text-muted-foreground">
            {t.to}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-to`}
            value={target}
            onValueChange={setTo}
            options={formatOptions.filter((option) => option.value !== from)}
          />
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <OpenFile accept=".json,.yaml,.yml,.toml,.txt,application/json,text/plain" onFile={open} />
          {output && <CopyButton value={output} size="sm" />}
          <MainButton size="sm" disabled={!output} onClick={download}>
            <DownloadIcon />.{target}
          </MainButton>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="grid gap-1.5">
          {source ? (
            <>
              <span className="text-sm text-muted-foreground">{t.inputLabel(from.toUpperCase())}</span>
              <FileList>
                <FileRow icon={<FileBracesIcon />} name={source.name} meta={formatBytes(source.size, locale)}>
                  <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${source.name}`} onClick={() => load("", null, "", 0)}>
                    <XIcon />
                  </Button>
                </FileRow>
              </FileList>
            </>
          ) : (
            <>
              <label htmlFor={`${id}-input`} className="text-sm text-muted-foreground">
                {t.inputLabel(from.toUpperCase())}
              </label>
              <Textarea
                id={`${id}-input`}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                spellCheck={false}
                placeholder={t.placeholder}
                className="max-h-[min(70dvh,44rem)] min-h-40 resize-y font-mono text-[13px] leading-5 field-sizing-content md:text-[13px]"
              />
            </>
          )}
        </div>
        <div className="grid gap-1.5">
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            {t.outputLabel((converted?.to ?? target).toUpperCase())}
            {pending && converted && <LoaderCircleIcon aria-label={t.converting} className="size-3.5 animate-spin text-primary" />}
          </span>
          {!result ? (
            <Working className="min-h-72 rounded-xl border bg-card fill-mode-both [animation-delay:300ms]" title={t.converting} />
          ) : !result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              <p className="font-medium">{t.invalid(from.toUpperCase())}</p>
              <p className="mt-1 font-mono text-xs opacity-90">
                {result.line ? `${t.line(result.line)}: ` : ""}
                {result.error}
              </p>
            </div>
          ) : result.output ? (
            <CodeView
              code={result.output}
              language={converted.to}
              ariaLabel={t.outputLabel(converted.to.toUpperCase())}
              lineNumbers
              className="max-h-[min(70dvh,44rem)]"
            />
          ) : (
            <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">{t.emptyOutput}</p>
          )}
        </div>
      </div>
    </div>
  );
}
