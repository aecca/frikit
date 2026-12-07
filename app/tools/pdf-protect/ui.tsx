import { cn } from "cn";
import { type FormEvent, useEffect, useId, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileWarningIcon, LockIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { PasswordField } from "~/components/password-field";
import { usePdfPages } from "~/components/pdf-pages";
import { CanvasPageGrid, CanvasPages } from "~/components/pdf-workspace";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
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
type Engine = ReturnType<typeof usePdfEngine>;
type PagesState = ReturnType<typeof usePdfPages>;

function problemKey(fault: PdfFault) {
  return fault === "wrong-password" ? "password" : fault;
}

export default function PdfProtect({ lang }: { lang: Lang }) {
  const [source, setSource] = useState<Source | null>(null);
  const engine = usePdfEngine(source !== null);

  function choose(files: File[]) {
    const file = files[0];
    if (file) setSource({ id: crypto.randomUUID(), file });
  }

  if (!source) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="pdf" onFiles={choose} />
      </WorkspaceEmpty>
    );
  }
  return <Protector key={source.id} lang={lang} file={source.file} engine={engine} onFiles={choose} />;
}

function useInspection(file: File, engine: Engine) {
  const ready = engine.model.state === "ready";
  const [inspection, setInspection] = useState<Inspection | null>(null);

  useEffect(() => {
    const pdf = engine.engine.current;
    if (!ready || !pdf) return;
    let cancelled = false;
    const settle = (result: Inspection) => {
      if (!cancelled) setInspection(result);
    };
    pdf.inspect(file).then(
      (info) => settle(info.pages === null ? { problem: "password" } : { pages: info.pages }),
      (error: unknown) => settle({ problem: faultOf(error) }),
    );
    return () => {
      cancelled = true;
    };
  }, [ready, engine.engine, file]);

  return inspection;
}

function Protector({ lang, file, engine, onFiles }: { lang: Lang; file: File; engine: Engine; onFiles: (files: File[]) => void }) {
  const t = useMessages().tools["pdf-protect"].ui;
  const locale = useNumberLocale(lang);
  const inspection = useInspection(file, engine);
  const pages = usePdfPages(file);
  const problem =
    inspection && "problem" in inspection
      ? problemKey(inspection.problem)
      : pages.status === "problem" && pages.problem === "protected"
        ? "password"
        : null;
  const count = inspection && "pages" in inspection ? inspection.pages : pages.status === "ready" ? pages.pages.sizes.length : null;
  const meta = [count === null ? null : t.pages(count), formatBytes(file.size, locale)].filter(Boolean).join(" · ");

  return (
    <Workspace>
      <Canvas aria-label={file.name} className={problem ? "@2xl/main:col-span-2" : undefined}>
        <CanvasBar title={file.name} meta={meta}>
          <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
        </CanvasBar>
        {problem ? <CanvasProblem icon={<FileWarningIcon />}>{t.problems[problem]}</CanvasProblem> : <FirstPages state={pages} />}
      </Canvas>
      {!problem && <ProtectPanel file={file} engine={engine} inspected={inspection !== null} />}
    </Workspace>
  );
}

function FirstPages({ state }: { state: PagesState }) {
  if (state.status !== "ready") {
    return (
      <CanvasPageGrid aria-busy={state.status === "loading"}>
        {Array.from({ length: 2 }, (_, index) => (
          <li key={index} className={cn("aspect-[3/4] rounded-sm bg-muted", state.status === "loading" && "animate-pulse")} />
        ))}
      </CanvasPageGrid>
    );
  }
  return <CanvasPages pages={state.pages} limit={6} narrowRow />;
}

function ProtectPanel({ file, engine, inspected }: { file: File; engine: Engine; inspected: boolean }) {
  const texts = useMessages().tools["pdf-protect"];
  const t = texts.ui;
  const id = useId();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [working, setWorking] = useState(false);
  const [done, setDone] = useState<File | null>(null);
  const [failure, setFailure] = useState<PdfFault | null>(null);
  const check = checkPasswords(password, confirmation);
  const mismatch = check === "mismatch" && confirmation.length >= password.length;
  const canProtect = inspected && check === "ok" && !working;

  function edit(set: (value: string) => void) {
    return (value: string) => {
      set(value);
      setDone(null);
      setFailure(null);
    };
  }

  async function protect(event: FormEvent) {
    event.preventDefault();
    const pdf = engine.engine.current;
    if (!pdf || !canProtect) return;
    setWorking(true);
    try {
      const bytes = await pdf.protect(file, password);
      const output = new File([pdfBlob(bytes)], pdfName(file.name, t.suffix), { type: "application/pdf" });
      saveBlob(output, output.name);
      setDone(output);
    } catch (error) {
      setFailure(faultOf(error));
    } finally {
      setWorking(false);
    }
  }

  const note = done ? t.done : failure ? t.problems[problemKey(failure)] : mismatch ? t.mismatch : t.hint;

  return (
    <Panel aria-label={texts.name}>
      <form className="grid gap-6" onSubmit={protect}>
        <PanelGroup label={<label htmlFor={`${id}-password`}>{t.password}</label>}>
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
        </PanelGroup>
        <PanelGroup label={<label htmlFor={`${id}-confirmation`}>{t.confirmation}</label>}>
          <PasswordField
            id={`${id}-confirmation`}
            value={confirmation}
            onValueChange={edit(setConfirmation)}
            visible={visible}
            autoComplete="new-password"
            aria-invalid={mismatch}
            aria-describedby={`${id}-note`}
          />
        </PanelGroup>
        <PanelResult>
          <PdfEngineStatus engine={engine} />
          <p
            id={`${id}-note`}
            aria-live="polite"
            className={cn("text-sm text-pretty", !done && (failure || mismatch) ? "text-destructive" : "text-muted-foreground")}
          >
            {note}
          </p>
          <MainButton type="submit" size="lg" className="w-full" disabled={!canProtect}>
            <LockIcon />
            {t.apply}
          </MainButton>
          {done && <ContinueWith className="w-full justify-center" files={() => [done]} />}
        </PanelResult>
      </form>
    </Panel>
  );
}
