import { FileIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { JobProgress } from "~/components/job-progress";
import { StatusMark } from "~/components/status-mark";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { Textarea } from "~/components/ui/textarea";
import { formatBytes } from "~/lib/files";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { hashFile } from "./hasher";
import { algorithmNames, algorithms, compareDigest, type Digests, hashText, readExpected, type Verdict } from "./logic";

type Mode = "file" | "text";

type Job = { state: "working"; progress: number } | { state: "done" } | { state: "failed" };

type Source = { id: string; file: File; digests: Digests; job: Job };

const modes: Mode[] = ["file", "text"];

const texts = {
  es: {
    modes: { file: "Archivo", text: "Texto" },
    text: "Texto",
    textPlaceholder: "Escribe o pega el texto",
    working: "Calculando…",
    failed: "No se pudo leer el archivo. Vuelve a elegirlo.",
    compare: "Comparar con",
    comparePlaceholder: "Pega el hash que esperas",
    same: "Coincide",
    different: "No coincide",
    match: (name: string) => `Coincide con el ${name}.`,
    mismatch: {
      file: (name: string) => `No coincide con el ${name} del archivo. Puede estar dañado o ser otro.`,
      text: (name: string) => `No coincide con el ${name} del texto.`,
    },
    invalid: (length: string | null) =>
      `${length === null ? "Eso no parece un hash." : `Tiene ${length} caracteres.`} Un MD5 tiene 32; un SHA-1, 40; un SHA-256, 64, y un SHA-512, 128.`,
  },
  pt: {
    modes: { file: "Arquivo", text: "Texto" },
    text: "Texto",
    textPlaceholder: "Digite ou cole o texto",
    working: "Calculando…",
    failed: "Não foi possível ler o arquivo. Escolha-o de novo.",
    compare: "Comparar com",
    comparePlaceholder: "Cole o hash esperado",
    same: "Confere",
    different: "Não confere",
    match: (name: string) => `Confere com o ${name}.`,
    mismatch: {
      file: (name: string) => `Não confere com o ${name} do arquivo. Ele pode estar corrompido ou ser outro.`,
      text: (name: string) => `Não confere com o ${name} do texto.`,
    },
    invalid: (length: string | null) =>
      `${length === null ? "Isso não parece um hash." : `Tem ${length} caracteres.`} Um MD5 tem 32; um SHA-1, 40; um SHA-256, 64; e um SHA-512, 128.`,
  },
  en: {
    modes: { file: "File", text: "Text" },
    text: "Text",
    textPlaceholder: "Type or paste the text",
    working: "Calculating…",
    failed: "The file could not be read. Choose it again.",
    compare: "Compare with",
    comparePlaceholder: "Paste the expected hash",
    same: "Matches",
    different: "Doesn't match",
    match: (name: string) => `Matches the ${name}.`,
    mismatch: {
      file: (name: string) => `Doesn't match the file's ${name}. It may be damaged or a different file.`,
      text: (name: string) => `Doesn't match the text's ${name}.`,
    },
    invalid: (length: string | null) =>
      `${length === null ? "That doesn't look like a hash." : `It has ${length} characters.`} MD5 has 32, SHA-1 has 40, SHA-256 has 64 and SHA-512 has 128.`,
  },
};

function DigestList({ lang, digests, verdict }: { lang: Lang; digests: Digests; verdict: Verdict | null }) {
  const t = texts[lang];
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
              <CopyButton lang={lang} size="sm" value={digest ?? ""} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export default function HashGenerator({ lang }: { lang: Lang }) {
  const t = texts[lang];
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
    if (!text) {
      setTextDigests({});
      return;
    }
    let current = true;
    hashText(text).then(
      (digests) => {
        if (current) setTextDigests(digests);
      },
      () => undefined,
    );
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

  const digests = mode === "file" ? (source?.digests ?? {}) : textDigests;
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
                <JobProgress lang={lang} label={t.working} value={source.job.progress} onCancel={cancel} />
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
          <DigestList lang={lang} digests={digests} verdict={verdict} />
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
              {expected.kind === "invalid" ? (
                <p className="text-destructive">
                  {t.invalid(expected.length === null ? null : formatNumber(expected.length, locale))}
                </p>
              ) : verdict && verdict.state !== "pending" ? (
                <p className="flex items-start gap-2">
                  <span aria-hidden="true" className="mt-px">
                    <StatusMark ok={verdict.state === "match"} label="" />
                  </span>
                  {verdict.state === "match"
                    ? t.match(algorithmNames[verdict.algorithm])
                    : t.mismatch[mode](algorithmNames[verdict.algorithm])}
                </p>
              ) : null}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
