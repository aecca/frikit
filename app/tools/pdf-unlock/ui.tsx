import { cn } from "cn";
import { DownloadIcon, LockOpenIcon } from "lucide-react";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { PasswordField } from "~/components/password-field";
import { PdfHeader } from "~/components/pdf-pages";
import { Button } from "~/components/ui/button";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { faultOf } from "~/lib/mupdf/client";
import { PdfEngineStatus, usePdfEngine } from "~/lib/mupdf/engine";
import type { PdfFault, PdfLock } from "~/lib/mupdf/types";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { pdfBlob } from "~/lib/pdf-edit";
import { unlockedName } from "./logic";

type Source = { id: string; file: File; lock?: PdfLock; pages?: number | null; problem?: PdfFault };

const texts = {
  es: {
    pages: (pages: number) => (pages === 1 ? "1 página" : `${pages} páginas`),
    reading: "Leyendo…",
    locked: "Pide contraseña para abrirse",
    restricted: "Tiene restricciones",
    open: "Este PDF no tiene contraseña ni restricciones: no hay nada que quitar.",
    password: "Contraseña del PDF",
    apply: "Desbloquear y descargar",
    wrong: "Esa contraseña no es correcta. Revísala e inténtalo de nuevo.",
    download: "Descargar",
    removed: "Listo: se quitaron las restricciones para imprimir, copiar y editar.",
    unlocked: "Listo: ya no pide contraseña.",
    problems: {
      broken: "No se pudo abrir: el archivo está dañado.",
      failed: "No se pudo desbloquear este archivo.",
    },
  },
  pt: {
    pages: (pages: number) => (pages === 1 ? "1 página" : `${pages} páginas`),
    reading: "Lendo…",
    locked: "Pede senha para abrir",
    restricted: "Tem restrições",
    open: "Este PDF não tem senha nem restrições: não há nada para remover.",
    password: "Senha do PDF",
    apply: "Desbloquear e baixar",
    wrong: "Essa senha não está correta. Confira e tente de novo.",
    download: "Baixar",
    removed: "Pronto: as restrições para imprimir, copiar e editar foram removidas.",
    unlocked: "Pronto: ele não pede mais senha.",
    problems: {
      broken: "Não foi possível abrir: o arquivo está danificado.",
      failed: "Não foi possível desbloquear este arquivo.",
    },
  },
  en: {
    pages: (pages: number) => (pages === 1 ? "1 page" : `${pages} pages`),
    reading: "Reading…",
    locked: "Asks for a password to open",
    restricted: "Has restrictions",
    open: "This PDF has no password or restrictions: there is nothing to remove.",
    password: "PDF password",
    apply: "Unlock and download",
    wrong: "That password is not right. Check it and try again.",
    download: "Download",
    removed: "Done: the printing, copying and editing restrictions are gone.",
    unlocked: "Done: it no longer asks for a password.",
    problems: {
      broken: "It could not be opened: the file is damaged.",
      failed: "This file could not be unlocked.",
    },
  },
} satisfies Record<Lang, unknown>;

function problemText(lang: Lang, fault: PdfFault) {
  return fault === "broken" ? texts[lang].problems.broken : texts[lang].problems.failed;
}

export default function PdfUnlock({ lang }: { lang: Lang }) {
  const t = texts[lang];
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

  useEffect(() => {
    const pdf = engine.engine.current;
    if (!ready || !pdf || !source) return;
    let cancelled = false;
    const settle = (patch: Partial<Source>) => {
      if (!cancelled) setSource((current) => (current?.id === source.id ? { ...current, ...patch } : current));
    };
    pdf
      .inspect(source.file)
      .then(async (info) => {
        settle(info);
        if (info.lock !== "restrictions") return;
        const bytes = await pdf.unlock(source.file);
        if (!cancelled) setDone(new File([pdfBlob(bytes)], unlockedName(source.file.name, lang), { type: "application/pdf" }));
      })
      .catch((error: unknown) => settle({ problem: faultOf(error) }));
    return () => {
      cancelled = true;
    };
  }, [ready, source?.id]);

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
      const file = new File([pdfBlob(bytes)], unlockedName(source.file.name, lang), { type: "application/pdf" });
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
    <span className="text-destructive">{problemText(lang, source.problem)}</span>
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
      <PdfEngineStatus lang={lang} engine={engine} />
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
              lang={lang}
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
