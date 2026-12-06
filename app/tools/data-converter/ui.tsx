import { ArrowLeftRightIcon, DownloadIcon, SparklesIcon } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { CodeView } from "~/components/code-view";
import { CopyButton } from "~/components/copy-button";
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

export default function DataConverter({ lang: _lang }: { lang: Lang }) {
  const t = useMessages().tools["data-converter"].ui;
  const id = useId();
  const [from, setFrom] = useState<DataFormat>("json");
  const [to, setTo] = useState<DataFormat>("yaml");
  const [input, setInput] = useState(sampleJson);

  useEffect(() => {
    const [handed] = takeAllFiles();
    if (!handed) return;
    void handed.text().then((text) => {
      setInput(text);
      const detected = detectFormat(text);
      setFrom(detected);
      setTo((current) => (detected === current ? (detected === "json" ? "yaml" : "json") : current));
    });
  }, []);

  const result = useMemo(() => convertData(input, from, to), [input, from, to]);

  function swap() {
    if (result.ok && result.output) setInput(result.output);
    setFrom(to);
    setTo(from);
  }

  function handleFile(file: File) {
    void file.text().then((text) => {
      setInput(text);
      const ext = file.name.split(".").pop()?.toLowerCase();
      const detected: DataFormat =
        ext === "json" ? "json" : ext === "toml" ? "toml" : ext === "yaml" || ext === "yml" ? "yaml" : detectFormat(text);
      setFrom(detected);
      if (detected === to) setTo(detected === "json" ? "yaml" : "json");
    });
  }

  function download() {
    if (!result.ok || !result.output) return;
    const ext = to === "yaml" ? "yaml" : to;
    const mime = to === "json" ? "application/json;charset=utf-8" : "text/plain;charset=utf-8";
    saveBlob(new Blob([result.output], { type: mime }), `datos.${ext}`);
  }

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2">
          <span id={`${id}-from`} className="text-xs font-medium text-muted-foreground">
            {t.from}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-from`}
            value={from}
            onValueChange={(next) => {
              setFrom(next);
              if (next === to) setTo(next === "json" ? "yaml" : "json");
            }}
            options={formatOptions}
          />
        </div>

        <Button variant="ghost" size="icon-sm" aria-label={t.swap} title={t.swap} onClick={swap}>
          <ArrowLeftRightIcon />
        </Button>

        <div className="flex items-center gap-2">
          <span id={`${id}-to`} className="text-xs font-medium text-muted-foreground">
            {t.to}
          </span>
          <SegmentedControl aria-labelledby={`${id}-to`} value={to} onValueChange={setTo} options={formatOptions} />
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <OpenFile accept=".json,.yaml,.yml,.toml,.txt,application/json,text/plain" onFile={handleFile} />
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const detected = detectFormat(input);
              setFrom(detected);
              if (detected === to) setTo(detected === "json" ? "yaml" : "json");
            }}
          >
            <SparklesIcon />
            {t.detect}
          </Button>
          {result.ok && result.output && <CopyButton value={result.output} size="sm" />}
          <Button size="sm" disabled={!result.ok || !result.output} onClick={download}>
            <DownloadIcon />
            .{to}
          </Button>
        </div>
      </div>

      <div className="grid flex-1 gap-4 lg:grid-cols-2">
        <div className="flex min-h-[24rem] flex-col gap-1.5">
          <label htmlFor={`${id}-input`} className="text-xs font-medium text-muted-foreground">
            {t.inputLabel(from.toUpperCase())}
          </label>
          <Textarea
            id={`${id}-input`}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            spellCheck={false}
            placeholder={t.placeholder}
            className="min-h-[24rem] flex-1 resize-none font-mono text-[13.5px] leading-relaxed"
          />
        </div>

        <div className="flex min-h-[24rem] flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">{t.outputLabel(to.toUpperCase())}</span>
          {result.ok ? (
            <CodeView
              ariaLabel={t.outputLabel(to.toUpperCase())}
              code={result.output}
              language={to}
              lineNumbers
              placeholder={t.emptyOutput}
              className="min-h-[24rem] max-h-[34rem] flex-1"
            />
          ) : (
            <div role="alert" className="min-h-[24rem] flex-1 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              <p className="font-medium">{t.invalid(from.toUpperCase())}</p>
              <p className="mt-1 font-mono text-xs opacity-90">
                {result.line ? `${t.line(result.line)}: ` : ""}
                {result.error}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
