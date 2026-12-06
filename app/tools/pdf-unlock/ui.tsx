import { cn } from "cn";
import { DownloadIcon, LockOpenIcon } from "lucide-react";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { PasswordField } from "~/components/password-field";
import { PdfHeader } from "~/components/pdf-pages";
import { Button } from "~/components/ui/button";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { faultOf } from "~/lib/mupdf/client";
import { PdfEngineStatus, usePdfEngine } from "~/lib/mupdf/engine";
import type { PdfFault, PdfLock } from "~/lib/mupdf/types";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { pdfBlob, pdfName } from "~/lib/pdf-edit";

type Source = { id: string; file: File; lock?: PdfLock; pages?: number | null; problem?: PdfFault };

export default function PdfUnlock({ lang }: { lang: Lang }) {
  const t = useMessages().tools["pdf-unlock"].ui;
  const { suffix } = t;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [source, setSource] = useState<Source | null>(null);
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [working, setWorking] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [done, setDone] = useState<File | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const engine = usePdfEngine(source !== null);
  const ready = engine.model.state === "ready";
  const sourceId = source?.id;
  const sourceFile = source?.file;

  useEffect(() => {
    const pdf = engine.engine.current;
    if (!ready || !pdf || !sourceId || !sourceFile) return;
    let cancelled = false;
    const settle = (patch: Partial<Source>) => {
      if (!cancelled) setSource((current) => (current?.id === sourceId ? { ...current, ...patch } : current));
    };
    pdf
      .inspect(sourceFile)
      .then(async (info) => {
        settle(info);
        if (info.lock !== "restrictions") return;
        const bytes = await pdf.unlock(sourceFile);
        if (!cancelled) setDone(new File([pdfBlob(bytes)], pdfName(sourceFile.name, suffix), { type: "application/pdf" }));
      })
      .catch((error: unknown) => settle({ problem: faultOf(error) }));
    return () => {
      cancelled = true;
    };
  }, [ready, engine.engine, sourceId, sourceFile, suffix]);

  function choose(files: File[]) {
    const file = files[0];
    if (!file) return;
    setSource({ id: crypto.randomUUID(), file });
    setPassword("");
    setWrong(false);
    setDone(null);
  }

  if (!source) return <FileDrop lang={lang} kind="pdf" onFiles={choose} />;

  async function unlock(event: FormEvent) {
    event.preventDefault();
    const pdf = engine.engine.current;
    if (!pdf || !source || !password || working) return;
    setWorking(true);
    try {
      const bytes = await pdf.unlock(source.file, password);
      const file = new File([pdfBlob(bytes)], pdfName(source.file.name, suffix), { type: "application/pdf" });
      saveBlob(file, file.name);
      setDone(file);
    } catch (error) {
      if (faultOf(error) === "wrong-password") {
        setWrong(true);
        field.current?.select();
      } else {
        setSource((current) => (current?.id === source.id ? { ...current, problem: faultOf(error) } : current));
      }
    } finally {
      setWorking(false);
    }
  }

  const meta = source.problem ? (
    <span className="text-destructive">{source.problem === "broken" ? t.problems.broken : t.problems.failed}</span>
  ) : !source.lock ? (
    t.reading
  ) : (
    [
      source.pages ? t.pages(source.pages) : null,
      formatBytes(source.file.size, locale),
      source.lock === "password" ? t.locked : source.lock === "restrictions" ? t.restricted : null,
    ]
      .filter(Boolean)
      .join(" · ")
  );

  return (
    <div className="grid gap-6">
      <PdfHeader lang={lang} file={source.file} meta={meta} onFiles={choose} />
      <PdfEngineStatus engine={engine} />
      {!source.problem && source.lock === "none" && <p className="text-sm text-muted-foreground">{t.open}</p>}
      {!source.problem && source.lock === "restrictions" && done && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button size="lg" onClick={() => saveBlob(done, done.name)}>
            <DownloadIcon />
            {t.download}
          </Button>
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {t.removed}
          </p>
        </div>
      )}
      {!source.problem && source.lock === "password" && (
        <form className="grid gap-5" onSubmit={unlock}>
          <div className="grid gap-2">
            <label htmlFor={`${id}-password`} className="text-sm font-medium">
              {t.password}
            </label>
            <PasswordField
              ref={field}
              id={`${id}-password`}
              value={password}
              onValueChange={(value) => {
                setPassword(value);
                setWrong(false);
              }}
              visible={visible}
              onVisibleChange={setVisible}
              toggle
              autoComplete="current-password"
              aria-invalid={wrong}
              aria-describedby={`${id}-note`}
              autoFocus
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button type="submit" size="lg" disabled={!password || working}>
              <LockOpenIcon />
              {t.apply}
            </Button>
            <p id={`${id}-note`} aria-live="polite" className={cn("text-sm", wrong ? "text-destructive" : "text-muted-foreground")}>
              {wrong ? t.wrong : done ? t.unlocked : null}
            </p>
          </div>
        </form>
      )}
      {done && <ContinueWith files={() => [done]} />}
    </div>
  );
}
