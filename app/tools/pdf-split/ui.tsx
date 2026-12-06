import { cn } from "cn";
import { DownloadIcon } from "lucide-react";
import { useId, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { PdfHeader } from "~/components/pdf-pages";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes, zipFiles } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { loadPdf, pdfBlob, PdfLoadError, problemOf } from "~/lib/pdf-edit";
import type { PdfProblem } from "~/lib/pdf-problems";
import { pagesIn, parseRanges, partName, type RangeProblem, splitPdf, splitPlan, type SplitMode } from "./logic";

type Source = { id: string; file: File; bytes?: Uint8Array; pages?: number; problem?: PdfProblem };

async function readPdf(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const document = await loadPdf(bytes);
  if (document.getPageCount() === 0) throw new PdfLoadError("broken");
  return { bytes, pages: document.getPageCount() };
}

export default function PdfSplit({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const t = messages.tools["pdf-split"].ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [source, setSource] = useState<Source | null>(null);
  const [mode, setMode] = useState<SplitMode>("ranges");
  const [text, setText] = useState("");
  const [separate, setSeparate] = useState(false);
  const [done, setDone] = useState<{ count: number; pages: number; size: number; files: File[] } | null>(null);

  async function choose(files: File[]) {
    const file = files[0];
    if (!file) return;
    const chosen: Source = { id: crypto.randomUUID(), file };
    setSource(chosen);
    setDone(null);
    let patch: Partial<Source>;
    try {
      patch = await readPdf(file);
    } catch (error) {
      patch = { problem: problemOf(error) };
    }
    setSource((current) => (current?.id === chosen.id ? { ...current, ...patch } : current));
  }

  if (!source) return <FileDrop lang={lang} kind="pdf" onFiles={choose} />;

  const pageCount = source.pages;
  const parsed = pageCount === undefined || mode === "each" ? null : parseRanges(text, pageCount);
  const problem: RangeProblem | null = parsed && !parsed.ok ? parsed.problem : null;
  const parts = pageCount === undefined ? [] : splitPlan(mode, parsed?.ok ? parsed.ranges : [], separate, pageCount);
  const invalid = problem !== null && problem.kind !== "empty";

  function describe(problem: RangeProblem) {
    if (problem.kind === "empty") return t.empty;
    if (problem.kind === "unreadable") return t.unreadable(problem.text);
    if (problem.kind === "missing") return t.missing(problem.page, pageCount ?? 0);
    return t.reversed(problem.from, problem.to);
  }

  function note() {
    if (done) {
      const size = formatBytes(done.size, locale);
      return done.count === 1 ? t.doneOne(done.pages, size) : t.doneMany(done.count, size);
    }
    if (problem) return describe(problem);
    if (parts.length === 1) return t.one(pagesIn(parts[0]).length);
    if (parts.length > 1) return t.many(parts.length);
    return null;
  }

  async function split() {
    if (!source?.bytes) return;
    const { file } = source;
    const files = await splitPdf(source.bytes, parts);
    const names = parts.map((ranges) => partName(file.name, ranges, t.names));
    const results = files.map((data, index) => new File([pdfBlob(data)], names[index], { type: "application/pdf" }));
    if (files.length === 1) {
      saveBlob(results[0], names[0]);
      setDone({ count: 1, pages: pagesIn(parts[0]).length, size: files[0].length, files: results });
      return;
    }
    const zip = zipFiles(files.map((data, index) => ({ name: names[index], data })));
    saveBlob(zip, `${baseName(file.name)}.zip`);
    setDone({ count: files.length, pages: 0, size: zip.size, files: results });
  }

  return (
    <div className="grid gap-6">
      <PdfHeader
        lang={lang}
        file={source.file}
        onFiles={choose}
        meta={
          source.problem ? (
            <span className="text-destructive">{messages.pdfProblems[source.problem]}</span>
          ) : pageCount === undefined ? (
            t.reading
          ) : (
            `${t.pages(pageCount)} · ${formatBytes(source.file.size, locale)}`
          )
        }
      />
      {pageCount !== undefined && (
        <>
          <div className="grid gap-5">
            <SegmentedControl
              aria-label={t.mode}
              value={mode}
              onValueChange={(value) => {
                setMode(value);
                setDone(null);
              }}
              options={[
                { value: "ranges", label: t.modes.ranges },
                { value: "each", label: t.modes.each },
              ]}
            />
            {mode === "ranges" && (
              <div className="grid max-w-sm gap-4">
                <div className="grid gap-2">
                  <Label htmlFor={`${id}-pages`}>{t.range}</Label>
                  <Input
                    id={`${id}-pages`}
                    value={text}
                    onChange={(event) => {
                      setText(event.target.value);
                      setDone(null);
                    }}
                    placeholder="1-3, 5, 8-10"
                    autoComplete="off"
                    spellCheck={false}
                    aria-invalid={invalid}
                    aria-describedby={`${id}-note`}
                    className="tabular-nums"
                  />
                </div>
                <Label className="flex w-fit items-center gap-2 font-normal">
                  <Checkbox
                    checked={separate}
                    onCheckedChange={(checked) => {
                      setSeparate(checked === true);
                      setDone(null);
                    }}
                  />
                  {t.separate}
                </Label>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button size="lg" disabled={parts.length === 0} onClick={split}>
              <DownloadIcon />
              {t.split}
            </Button>
            <p
              id={`${id}-note`}
              aria-live="polite"
              className={cn("text-sm tabular-nums", invalid ? "text-destructive" : "text-muted-foreground")}
            >
              {note()}
            </p>
          </div>
          {done && <ContinueWith files={() => done.files} />}
        </>
      )}
    </div>
  );
}
