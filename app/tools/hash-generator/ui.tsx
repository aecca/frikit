import { useEffect, useId, useRef, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { FileIcon } from "~/components/icons";
import { JobProgress } from "~/components/job-progress";
import { StatusMark } from "~/components/status-mark";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { formatBytes } from "~/lib/files";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { hashFile } from "./hasher";
import {
  algorithmNames,
  algorithms,
  compareDigest,
  type Digests,
  type Expected,
  hashText,
  readExpected,
  type Verdict,
} from "./logic";

type Mode = "file" | "text";

type Job = { state: "working"; progress: number } | { state: "done" } | { state: "failed" };

type Source = { id: string; file: File; digests: Digests; job: Job };

const modes: Mode[] = ["file", "text"];

function DigestList({ digests, verdict }: { digests: Digests; verdict: Verdict | null }) {
  const t = useMessages().tools["hash-generator"].ui;
  return (
    <dl className="divide-y border-y">
      {algorithms.map((algorithm) => {
        const digest = digests[algorithm];
        const checked = verdict?.algorithm === algorithm && verdict.state !== "pending" ? verdict : null;
        return (
          <div
            key={algorithm}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 py-3 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]"
          >
            <dt className="flex items-center gap-2 text-sm font-medium">
              {algorithmNames[algorithm]}
              {checked && (
                <StatusMark ok={checked.state === "match"} label={checked.state === "match" ? t.same : t.different} />
              )}
            </dt>
            <dd className="col-span-2 row-start-2 min-w-0 font-mono text-[13px] leading-relaxed break-all sm:col-span-1 sm:col-start-2 sm:row-start-1">
              {digest ?? <span className="text-muted-foreground/60">—</span>}
            </dd>
            <dd className="col-start-2 row-start-1 sm:col-start-3">
              <CopyButton size="sm" value={digest ?? ""} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function VerdictText({
  expected,
  verdict,
  mode,
  locale,
}: {
  expected: Expected;
  verdict: Verdict | null;
  mode: Mode;
  locale: string;
}) {
  const t = useMessages().tools["hash-generator"].ui;
  if (expected.kind === "invalid") {
    return (
      <p className="text-destructive">
        {t.invalid(expected.length === null ? null : formatNumber(expected.length, locale))}
      </p>
    );
  }
  if (!verdict || verdict.state === "pending") return null;
  return (
    <p className="flex items-start gap-2">
      <span aria-hidden="true" className="mt-px">
        <StatusMark ok={verdict.state === "match"} label="" />
      </span>
      {verdict.state === "match"
        ? t.match(algorithmNames[verdict.algorithm])
        : t.mismatch[mode](algorithmNames[verdict.algorithm])}
    </p>
  );
}

export default function HashGenerator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["hash-generator"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [mode, setMode] = useState<Mode>("file");
  const [text, setText] = useState("");
  const [textDigests, setTextDigests] = useState<Digests>({});
  const [source, setSource] = useState<Source | null>(null);
  const [expectedText, setExpectedText] = useState("");
  const running = useRef<AbortController | null>(null);

  useEffect(() => () => running.current?.abort(), []);

  useEffect(() => {
    if (!text) return;
    let current = true;
    hashText(text)
      .then((digests) => {
        if (current) setTextDigests(digests);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [text]);

  async function open(files: File[]) {
    const file = files[0];
    if (!file) return;
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    const sourceId = crypto.randomUUID();
    const update = (change: (current: Source) => Source) => {
      if (controller.signal.aborted) return;
      setSource((current) => (current?.id === sourceId ? change(current) : current));
    };
    setSource({ id: sourceId, file, digests: {}, job: { state: "working", progress: 0 } });
    try {
      await hashFile(file, {
        signal: controller.signal,
        onProgress: (progress) => update((current) => ({ ...current, job: { state: "working", progress } })),
        onDigests: (found) => update((current) => ({ ...current, digests: { ...current.digests, ...found } })),
      });
      update((current) => ({ ...current, job: { state: "done" } }));
    } catch {
      update((current) => ({ ...current, job: { state: "failed" } }));
    } finally {
      if (running.current === controller) running.current = null;
    }
  }

  function cancel() {
    running.current?.abort();
    running.current = null;
    setSource(null);
  }

  const digests = mode === "file" ? (source?.digests ?? {}) : text ? textDigests : {};
  const expected = readExpected(expectedText);
  const verdict = compareDigest(expected, digests);
  const showResults = mode === "text" || source !== null;

  return (
    <div className="grid gap-8">
      <Tabs value={mode} onValueChange={(value) => setMode(modes.find((option) => option === value) ?? "file")}>
        <TabsList variant="line" className="-ml-1.5">
          {modes.map((value) => (
            <TabsTrigger key={value} value={value} className="px-2 text-[15px]">
              {t.modes[value]}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="file" className="pt-5">
          {source ? (
            <div className="grid gap-4">
              <FileList>
                <FileRow
                  icon={<FileIcon />}
                  name={source.file.name}
                  meta={
                    source.job.state === "failed" ? (
                      <span role="alert" className="text-destructive">
                        {t.failed}
                      </span>
                    ) : (
                      formatBytes(source.file.size, locale)
                    )
                  }
                >
                  <FileDrop lang={lang} kind="any" compact onFiles={open} />
                </FileRow>
              </FileList>
              {source.job.state === "working" && (
                <JobProgress label={t.working} value={source.job.progress} onCancel={cancel} />
              )}
            </div>
          ) : (
            <FileDrop lang={lang} kind="any" onFiles={open} />
          )}
        </TabsContent>
        <TabsContent value="text" className="pt-5">
          <label htmlFor={`${id}-text`} className="sr-only">
            {t.text}
          </label>
          <Textarea
            id={`${id}-text`}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={t.textPlaceholder}
            spellCheck={false}
            className="min-h-32 p-4 md:text-base"
          />
        </TabsContent>
      </Tabs>
      {showResults && (
        <>
          <DigestList digests={digests} verdict={verdict} />
          <div className="grid max-w-2xl gap-2">
            <Label htmlFor={`${id}-expected`}>{t.compare}</Label>
            <Input
              id={`${id}-expected`}
              value={expectedText}
              onChange={(event) => setExpectedText(event.target.value)}
              placeholder={t.comparePlaceholder}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={expected.kind === "invalid"}
              aria-describedby={`${id}-verdict`}
              className="font-mono md:text-sm"
            />
            <div id={`${id}-verdict`} aria-live="polite" className="min-h-6 text-sm">
              <VerdictText expected={expected} verdict={verdict} mode={mode} locale={locale} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
