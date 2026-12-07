import { useDeferredValue, useId, useMemo, useState } from "react";
import { FileCodeIcon, XIcon } from "~/components/icons";
import { OpenFile } from "~/components/open-file";
import { SeverityMark } from "~/components/severity-mark";
import { StatusMark } from "~/components/status-mark";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { useBrowserValue } from "~/lib/browser";
import { formatBytes } from "~/lib/files";
import { keyed } from "~/lib/keys";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { checkSitemap, type Issue, type IssueId, type SitemapReport } from "./check";
import { limits, localDate } from "./logic";

export type FileProblem = "tooBig" | "unreadable" | "notText";

type Loaded = { name: string; size: number; text: string };

type ReadReport = Extract<SitemapReport, { state: "read" }>;

const accept = ".xml,.gz,.txt,application/xml,text/xml,application/gzip,text/plain";

function capped(limit: number) {
  let size = 0;
  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > limit) controller.error(new RangeError("tooBig"));
      else controller.enqueue(chunk);
    },
  });
}

async function readSitemapFile(file: File): Promise<Loaded | FileProblem> {
  try {
    const start = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    const gzip = start[0] === 0x1f && start[1] === 0x8b;
    if (!gzip && file.size > limits.bytes) return "tooBig";
    const stream = gzip ? file.stream().pipeThrough(new DecompressionStream("gzip")) : file.stream();
    const text = await new Response(stream.pipeThrough(capped(limits.bytes))).text();
    return { name: file.name, size: file.size, text };
  } catch (error) {
    return error instanceof RangeError ? "tooBig" : "unreadable";
  }
}

function today() {
  return localDate(new Date());
}

function useFormat(lang: Lang) {
  const locale = useNumberLocale(lang);
  return { number: (value: number) => formatNumber(value, locale), bytes: (value: number) => formatBytes(value, locale) };
}

type Format = ReturnType<typeof useFormat>;

function limitFor(id: IssueId, format: Format) {
  if (id === "tooMany") return format.number(limits.urls);
  if (id === "tooBig") return format.bytes(limits.bytes);
  return format.number(limits.urlLength);
}

function IssueItem({ issue, lineNumbers, format }: { issue: Issue; lineNumbers: boolean; format: Format }) {
  const t = useMessages().tools["sitemap-generator"].ui;
  const hidden = issue.count - issue.examples.length;
  return (
    <li className="flex items-start gap-3 py-3">
      <SeverityMark severity={issue.severity} label={t.severities[issue.severity]} />
      <div className="grid min-w-0 gap-1.5">
        <p className="text-sm text-pretty">{t.issues[issue.id](issue.count, format.number(issue.count), limitFor(issue.id, format))}</p>
        {issue.examples.some((example) => example.text || lineNumbers) && (
          <ul className="grid gap-1 text-[13px] text-muted-foreground">
            {keyed(issue.examples, (example) => `${example.line}${example.text}`).map(({ key, item: example }) => (
              <li key={key} className="min-w-0 wrap-anywhere">
                {lineNumbers && <span className="mr-2">{t.line(format.number(example.line))}</span>}
                {example.text && (
                  <code translate="no" className="font-mono">
                    {example.text}
                  </code>
                )}
              </li>
            ))}
            {hidden > 0 && <li>{t.more(hidden, format.number(hidden))}</li>}
          </ul>
        )}
      </div>
    </li>
  );
}

function Stats({ report, format }: { report: ReadReport; format: Format }) {
  const t = useMessages().tools["sitemap-generator"].ui;
  const items = [
    { label: t.kind, value: t.kinds[report.kind] },
    { label: t.entries[report.kind], value: format.number(report.entries) },
    { label: t.withLastmod, value: format.number(report.withLastmod) },
    { label: t.size, value: format.bytes(report.bytes) },
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-[13px] text-muted-foreground">{item.label}</dt>
          <dd className="mt-0.5 text-xl font-semibold tracking-tight tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function verdictOf(issues: Issue[]) {
  if (issues.some((issue) => issue.severity === "error")) return "errors";
  return issues.length > 0 ? "warnings" : "ok";
}

function ReadResult({ report, format }: { report: ReadReport; format: Format }) {
  const t = useMessages().tools["sitemap-generator"].ui;
  const verdict = verdictOf(report.issues);
  return (
    <div className="grid gap-5">
      <p className="flex items-center gap-2 font-medium">
        <span aria-hidden="true">
          <StatusMark ok={verdict !== "errors"} label="" />
        </span>
        {t.verdicts[verdict]}
      </p>
      <Stats report={report} format={format} />
      {report.issues.length > 0 && (
        <ul className="divide-y rounded-xl border bg-card px-4">
          {report.issues.map((issue) => (
            <IssueItem key={issue.id} issue={issue} lineNumbers={report.lineNumbers} format={format} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Result({ report, format }: { report: SitemapReport; format: Format }) {
  const t = useMessages().tools["sitemap-generator"].ui;
  if (report.state === "read") return <ReadResult report={report} format={format} />;
  const message =
    report.state === "notSitemap"
      ? t.notSitemap(report.root)
      : `${t.position(format.number(report.failure.line), format.number(report.failure.column))}: ${t.failures[report.failure.problem](report.failure.name ?? "", report.failure.expected ?? "")}`;
  return (
    <p className="flex items-start gap-2 font-medium text-pretty">
      <span aria-hidden="true" className="pt-0.5">
        <StatusMark ok={false} label="" />
      </span>
      {message}
    </p>
  );
}

function FileRow({ file, format, onRemove }: { file: Loaded; format: Format; onRemove: () => void }) {
  const t = useMessages().tools["sitemap-generator"].ui;
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3">
      <FileCodeIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{file.name}</span>
      <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{format.bytes(file.size)}</span>
      <Button type="button" variant="ghost" size="icon" aria-label={t.removeFile} onClick={onRemove}>
        <XIcon />
      </Button>
    </div>
  );
}

export function CheckSitemap({ lang }: { lang: Lang }) {
  const t = useMessages().tools["sitemap-generator"].ui;
  const id = useId();
  const format = useFormat(lang);
  const date = useBrowserValue<string | null>(today, null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<Loaded | null>(null);
  const [fileProblem, setFileProblem] = useState<FileProblem | null>(null);
  const source = useDeferredValue(file?.text ?? text);
  const report = useMemo(() => (date && source.trim() ? checkSitemap(source, date) : null), [source, date]);

  async function open(next: File) {
    const loaded = await readSitemapFile(next);
    setFileProblem(typeof loaded === "string" ? loaded : null);
    if (typeof loaded !== "string") setFile(loaded);
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <div className="flex items-end justify-between gap-4">
          <Label htmlFor={`${id}-content`}>{t.content}</Label>
          <OpenFile accept={accept} onFile={open} onReject={() => setFileProblem("notText")} />
        </div>
        {file ? (
          <FileRow file={file} format={format} onRemove={() => setFile(null)} />
        ) : (
          <Textarea
            id={`${id}-content`}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={t.contentPlaceholder}
            aria-describedby={`${id}-hint`}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            className="min-h-48 font-mono text-[13px] leading-relaxed md:text-[13px]"
          />
        )}
        <p id={`${id}-hint`} aria-live="polite" className={fileProblem ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
          {fileProblem ? t.fileProblems[fileProblem](format.bytes(limits.bytes)) : t.contentHint}
        </p>
      </div>
      {report && <Result report={report} format={format} />}
    </div>
  );
}
