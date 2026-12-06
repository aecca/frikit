import { cn } from "cn";
import { LockIcon } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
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
import type { PdfFault } from "~/lib/mupdf/types";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { pdfBlob, pdfName } from "~/lib/pdf-edit";
import { checkPasswords } from "./logic";

type Source = { id: string; file: File };
type Inspection = { pages: number } | { problem: PdfFault };

export default function PdfProtect({ lang }: { lang: Lang }) {
  const t = useMessages().tools["pdf-protect"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [source, setSource] = useState<Source | null>(null);
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [working, setWorking] = useState(false);
  const [done, setDone] = useState<File | null>(null);
  const [failed, setFailed] = useState(false);
  const engine = usePdfEngine(source !== null);
  const ready = engine.model.state === "ready";

  useEffect(() => {
    const pdf = engine.engine.current;
    if (!ready || !pdf || !source) return;
    let cancelled = false;
    const settle = (result: Inspection) => {
      if (!cancelled) setInspection(result);
    };
    pdf.inspect(source.file).then(
      (info) => settle(info.pages === null ? { problem: "password" } : { pages: info.pages }),
      (error: unknown) => settle({ problem: faultOf(error) }),
    );
    return () => {
      cancelled = true;
    };
  }, [ready, engine.engine, source]);

  function choose(files: File[]) {
    const file = files[0];
    if (!file) return;
    setSource({ id: crypto.randomUUID(), file });
    setInspection(null);
    setDone(null);
    setFailed(false);
  }

  function edit(set: (value: string) => void) {
    return (value: string) => {
      set(value);
      setDone(null);
      setFailed(false);
    };
  }

  if (!source) return <FileDrop lang={lang} kind="pdf" onFiles={choose} />;

  const check = checkPasswords(password, confirmation);
  const mismatch = check === "mismatch" && confirmation.length >= password.length;

  async function protect(event: FormEvent) {
    event.preventDefault();
    const pdf = engine.engine.current;
    if (!pdf || !source || check !== "ok" || working) return;
    setWorking(true);
    try {
      const bytes = await pdf.protect(source.file, password);
      const file = new File([pdfBlob(bytes)], pdfName(source.file.name, t.suffix), { type: "application/pdf" });
      saveBlob(file, file.name);
      setDone(file);
    } catch {
      setFailed(true);
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="grid gap-6">
      <PdfHeader
        lang={lang}
        file={source.file}
        onFiles={choose}
        meta={
          !inspection ? (
            t.reading
          ) : "problem" in inspection ? (
            <span className="text-destructive">{t.problems[inspection.problem === "wrong-password" ? "password" : inspection.problem]}</span>
          ) : (
            `${t.pages(inspection.pages)} · ${formatBytes(source.file.size, locale)}`
          )
        }
      />
      <PdfEngineStatus engine={engine} />
      {inspection && "pages" in inspection && (
        <form className="grid gap-5" onSubmit={protect}>
          <div className="grid gap-2">
            <label htmlFor={`${id}-password`} className="text-sm font-medium">
              {t.password}
            </label>
            <PasswordField
              id={`${id}-password`}
              value={password}
              onValueChange={edit(setPassword)}
              visible={visible}
              onVisibleChange={setVisible}
              toggle
              autoComplete="new-password"
              autoFocus
            />
          </div>
          <div className="grid gap-2">
            <label htmlFor={`${id}-confirmation`} className="text-sm font-medium">
              {t.confirmation}
            </label>
            <PasswordField
              id={`${id}-confirmation`}
              value={confirmation}
              onValueChange={edit(setConfirmation)}
              visible={visible}
              autoComplete="new-password"
              aria-invalid={mismatch}
              aria-describedby={`${id}-note`}
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button type="submit" size="lg" disabled={check !== "ok" || working}>
              <LockIcon />
              {t.apply}
            </Button>
            <p
              id={`${id}-note`}
              aria-live="polite"
              className={cn("text-sm", mismatch || failed ? "text-destructive" : "text-muted-foreground")}
            >
              {done ? t.done : failed ? t.problems.failed : mismatch ? t.mismatch : t.hint}
            </p>
          </div>
        </form>
      )}
      {done && <ContinueWith files={() => [done]} />}
    </div>
  );
}
