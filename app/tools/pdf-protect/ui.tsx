import { cn } from "cn";
import { LockIcon } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { PasswordField } from "~/components/password-field";
import { PdfHeader } from "~/components/pdf-pages";
import { Button } from "~/components/ui/button";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { faultOf } from "~/lib/mupdf/client";
import { PdfEngineStatus, usePdfEngine } from "~/lib/mupdf/engine";
import type { PdfFault } from "~/lib/mupdf/types";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { pdfBlob } from "~/lib/pdf-edit";
import { checkPasswords, protectedName } from "./logic";

type Source = { id: string; file: File; pages?: number; problem?: PdfFault };

const texts = {
  es: {
    pages: (pages: number) => (pages === 1 ? "1 página" : `${pages} páginas`),
    reading: "Leyendo…",
    password: "Contraseña",
    confirmation: "Repite la contraseña",
    hint: "Guárdala bien: si la olvidas, no se puede recuperar.",
    mismatch: "Las contraseñas no coinciden.",
    apply: "Proteger y descargar",
    done: "Listo: ahora pide la contraseña para abrirse.",
    problems: {
      password: "Este PDF ya tiene contraseña.",
      broken: "No se pudo abrir: el archivo está dañado.",
      failed: "No se pudo proteger este archivo.",
    },
  },
  pt: {
    pages: (pages: number) => (pages === 1 ? "1 página" : `${pages} páginas`),
    reading: "Lendo…",
    password: "Senha",
    confirmation: "Repita a senha",
    hint: "Guarde-a bem: se você esquecer, não tem como recuperar.",
    mismatch: "As senhas não coincidem.",
    apply: "Proteger e baixar",
    done: "Pronto: agora ele pede a senha para abrir.",
    problems: {
      password: "Este PDF já tem senha.",
      broken: "Não foi possível abrir: o arquivo está danificado.",
      failed: "Não foi possível proteger este arquivo.",
    },
  },
  en: {
    pages: (pages: number) => (pages === 1 ? "1 page" : `${pages} pages`),
    reading: "Reading…",
    password: "Password",
    confirmation: "Repeat the password",
    hint: "Keep it safe: if you forget it, there is no way to recover it.",
    mismatch: "The passwords don’t match.",
    apply: "Protect and download",
    done: "Done: it now asks for the password to open.",
    problems: {
      password: "This PDF already has a password.",
      broken: "It could not be opened: the file is damaged.",
      failed: "This file could not be protected.",
    },
  },
} satisfies Record<Lang, unknown>;

function problemText(lang: Lang, fault: PdfFault) {
  const problems = texts[lang].problems;
  return fault === "wrong-password" ? problems.password : problems[fault];
}

export default function PdfProtect({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const [source, setSource] = useState<Source | null>(null);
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
    const settle = (patch: Partial<Source>) => {
      if (!cancelled) setSource((current) => (current?.id === source.id ? { ...current, ...patch } : current));
    };
    pdf.inspect(source.file).then(
      (info) => settle(info.pages === null ? { problem: "password" } : { pages: info.pages }),
      (error: unknown) => settle({ problem: faultOf(error) }),
    );
    return () => {
      cancelled = true;
    };
  }, [ready, source?.id]);

  function choose(files: File[]) {
    const file = files[0];
    if (!file) return;
    setSource({ id: crypto.randomUUID(), file });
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
      const file = new File([pdfBlob(bytes)], protectedName(source.file.name, lang), { type: "application/pdf" });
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
          source.problem ? (
            <span className="text-destructive">{problemText(lang, source.problem)}</span>
          ) : source.pages === undefined ? (
            t.reading
          ) : (
            `${t.pages(source.pages)} · ${formatBytes(source.file.size, locale)}`
          )
        }
      />
      <PdfEngineStatus lang={lang} engine={engine} />
      {source.pages !== undefined && (
        <form className="grid gap-5" onSubmit={protect}>
          <div className="grid gap-2">
            <label htmlFor={`${id}-password`} className="text-sm font-medium">
              {t.password}
            </label>
            <PasswordField
              id={`${id}-password`}
              lang={lang}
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
              lang={lang}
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
