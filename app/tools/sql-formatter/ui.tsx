import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CodeView } from "~/components/code-view";
import { CopyButton } from "~/components/copy-button";
import { DownloadIcon, FileUpIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { takeAllFiles } from "~/lib/handoff";
import { formatSql, minifySql, sampleSql, type SqlCase, type SqlMode } from "./logic";

export default function SqlFormatter() {
  const t = useMessages().tools["sql-formatter"].ui;
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [input, setInput] = useState(sampleSql);
  const [mode, setMode] = useState<SqlMode>("format");
  const [keywordCase, setKeywordCase] = useState<SqlCase>("upper");
  const [indent, setIndent] = useState<"2" | "4">("2");

  useEffect(() => {
    const [handed] = takeAllFiles();
    if (handed) void handed.text().then(setInput);
  }, []);

  const output = useMemo(() => {
    if (!input.trim()) return "";
    return mode === "minify" ? minifySql(input, keywordCase) : formatSql(input, { indent: Number(indent), keywordCase });
  }, [input, mode, keywordCase, indent]);

  async function openFile(file: File | undefined) {
    if (!file) return;
    setInput(await file.text());
  }

  function download() {
    if (!output) return;
    saveBlob(new Blob([output], { type: "application/sql;charset=utf-8" }), "query.sql");
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl
          aria-label={t.mode}
          value={mode}
          onValueChange={setMode}
          options={[
            { value: "format", label: t.format },
            { value: "minify", label: t.minify },
          ]}
        />
        <SegmentedControl
          aria-label={t.keywords}
          value={keywordCase}
          onValueChange={setKeywordCase}
          options={[
            { value: "upper", label: "SELECT" },
            { value: "lower", label: "select" },
          ]}
        />
        {mode === "format" && (
          <SegmentedControl
            aria-label={t.indent}
            value={indent}
            onValueChange={setIndent}
            options={[
              { value: "2", label: t.spaces(2) },
              { value: "4", label: t.spaces(4) },
            ]}
          />
        )}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input
            ref={fileInput}
            type="file"
            accept=".sql,.txt,text/plain"
            className="hidden"
            onChange={(e) => {
              void openFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
            <FileUpIcon />
            {t.openFile}
          </Button>
          {output && <CopyButton value={output} label={t.copy} />}
          <MainButton type="button" size="sm" disabled={!output} onClick={download}>
            <DownloadIcon />
            .sql
          </MainButton>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="grid content-start gap-2">
          <label htmlFor={`${id}-input`} className="text-xs font-medium text-muted-foreground">
            {t.inputLabel}
          </label>
          <Textarea
            id={`${id}-input`}
            spellCheck={false}
            placeholder={t.placeholder}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            className="max-h-[min(70dvh,44rem)] min-h-40 resize-y font-mono text-[13px] leading-5 field-sizing-content md:text-[13px]"
          />
        </div>

        <div className="grid content-start gap-2">
          <span className="text-xs font-medium text-muted-foreground">{t.outputLabel}</span>
          {output ? (
            <CodeView
              code={output}
              language="sql"
              ariaLabel={t.outputLabel}
              lineNumbers={mode !== "minify"}
              wrap={mode === "minify"}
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
