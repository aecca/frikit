import { useEffect, useId, useMemo, useState } from "react";
import { CodeView } from "~/components/code-view";
import { CopyButton } from "~/components/copy-button";
import { ArrowLeftRightIcon, DownloadIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { OpenFile } from "~/components/open-file";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { takeAllFiles } from "~/lib/handoff";
import type { Lang } from "~/lib/paths";
import { convertData, type DataFormat, detectFormat } from "./logic";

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

function formatOfFile(name: string, text: string): DataFormat {
  const extension = name.split(".").pop()?.toLowerCase();
  if (extension === "json" || extension === "toml") return extension;
  if (extension === "yaml" || extension === "yml") return "yaml";
  return detectFormat(text);
}

function other(format: DataFormat): DataFormat {
  return format === "json" ? "yaml" : "json";
}

export default function DataConverter({ lang: _lang }: { lang: Lang }) {
  const t = useMessages().tools["data-converter"].ui;
  const id = useId();
  const [input, setInput] = useState(sampleJson);
  const [chosen, setChosen] = useState<DataFormat | null>(null);
  const [to, setTo] = useState<DataFormat>("yaml");
  const detected = useMemo(() => detectFormat(input), [input]);
  const from = chosen ?? detected;
  const target = to === from ? other(from) : to;
  const result = useMemo(() => convertData(input, from, target), [input, from, target]);

  function load(text: string, format: DataFormat | null) {
    setInput(text);
    setChosen(format);
  }

  useEffect(() => {
    const [handed] = takeAllFiles();
    if (!handed) return;
    void handed.text().then((text) => load(text, formatOfFile(handed.name, text)));
  }, []);

  function swap() {
    if (result.ok && result.output) load(result.output, target);
    setTo(from);
  }

  function download() {
    if (!result.ok || !result.output) return;
    const mime = target === "json" ? "application/json;charset=utf-8" : "text/plain;charset=utf-8";
    saveBlob(new Blob([result.output], { type: mime }), `datos.${target}`);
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
          <OpenFile
            accept=".json,.yaml,.yml,.toml,.txt,application/json,text/plain"
            onFile={(file) => void file.text().then((text) => load(text, formatOfFile(file.name, text)))}
          />
          {result.ok && result.output && <CopyButton value={result.output} size="sm" />}
          <MainButton size="sm" disabled={!result.ok || !result.output} onClick={download}>
            <DownloadIcon />.{target}
          </MainButton>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="grid gap-1.5">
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
        </div>
        <div className="grid gap-1.5">
          <span className="text-sm text-muted-foreground">{t.outputLabel(target.toUpperCase())}</span>
          {!result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              <p className="font-medium">{t.invalid(from.toUpperCase())}</p>
              <p className="mt-1 font-mono text-xs opacity-90">
                {result.line ? `${t.line(result.line)}: ` : ""}
                {result.error}
              </p>
            </div>
          ) : result.output ? (
            <CodeView code={result.output} language={target} ariaLabel={t.outputLabel(target.toUpperCase())} lineNumbers className="max-h-[min(70dvh,44rem)]" />
          ) : (
            <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">{t.emptyOutput}</p>
          )}
        </div>
      </div>
    </div>
  );
}
