import { cn } from "cn";
import { DownloadIcon, FileTextIcon, FileWarningIcon, LockIcon, LockOpenIcon } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { PasswordField } from "~/components/password-field";
import { usePdfPages } from "~/components/pdf-pages";
import { CanvasPageGrid, CanvasPages } from "~/components/pdf-workspace";
import { Button } from "~/components/ui/button";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { faultOf } from "~/lib/mupdf/client";
import { PdfEngineStatus, usePdfEngine } from "~/lib/mupdf/engine";
import type { PdfFault, PdfLock } from "~/lib/mupdf/types";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { pdfBlob, pdfName } from "~/lib/pdf-edit";

type Source = { id: string; file: File };
type Info = { lock: PdfLock; pages: number | null };
type Engine = ReturnType<typeof usePdfEngine>;
type PagesState = ReturnType<typeof usePdfPages>;
type BarProps = { lang: Lang; file: File; info: Info | null; done: File | null; onFiles: (files: File[]) => void };

export default function PdfUnlock({ lang }: { lang: Lang }) {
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
  return <Unlocker key={source.id} lang={lang} file={source.file} engine={engine} onFiles={choose} />;
}

function useLock(file: File, engine: Engine) {
  const { suffix } = useMessages().tools["pdf-unlock"].ui;
  const ready = engine.model.state === "ready";
  const [info, setInfo] = useState<Info | null>(null);
  const [problem, setProblem] = useState<PdfFault | null>(null);
  const [done, setDone] = useState<File | null>(null);

  useEffect(() => {
    const pdf = engine.engine.current;
    if (!ready || !pdf) return;
    let cancelled = false;
    pdf
      .inspect(file)
      .then(async (found) => {
        if (cancelled) return;
        setInfo(found);
        if (found.lock !== "restrictions") return;
        const bytes = await pdf.unlock(file);
        if (!cancelled) setDone(new File([pdfBlob(bytes)], pdfName(file.name, suffix), { type: "application/pdf" }));
      })
      .catch((error: unknown) => {
        if (!cancelled) setProblem(faultOf(error));
      });
    return () => {
      cancelled = true;
    };
  }, [ready, engine.engine, file, suffix]);

  return { info, problem, done, setProblem, setDone };
}

function Unlocker({ lang, file, engine, onFiles }: { lang: Lang; file: File; engine: Engine; onFiles: (files: File[]) => void }) {
  const texts = useMessages().tools["pdf-unlock"];
  const { info, problem, done, setProblem, setDone } = useLock(file, engine);

  return (
    <Workspace>
      <UnlockCanvas lang={lang} file={file} info={info} problem={problem} done={done} onFiles={onFiles} />
      {!problem && (
        <Panel aria-label={texts.name}>
          {info?.lock === "password" ? (
            <PasswordForm file={file} engine={engine} done={done} onDone={setDone} onProblem={setProblem} />
          ) : (
            <UnlockResult info={info} engine={engine} done={done} />
          )}
        </Panel>
      )}
    </Workspace>
  );
}

function UnlockCanvas({ problem, ...bar }: BarProps & { problem: PdfFault | null }) {
  const t = useMessages().tools["pdf-unlock"].ui;
  const shown = bar.info?.lock === "password" ? bar.done : bar.file;
  return (
    <Canvas aria-label={bar.file.name} className={problem ? "@2xl/main:col-span-2" : undefined}>
      {shown && !problem ? (
        <OpenFile key={shown === bar.file ? "source" : "unlocked"} shown={shown} bar={bar} />
      ) : (
        <>
          <UnlockBar {...bar} />
          {problem ? (
            <CanvasProblem icon={<FileWarningIcon />}>{problem === "broken" ? t.problems.broken : t.problems.failed}</CanvasProblem>
          ) : (
            <ClosedFile icon={<LockIcon />} />
          )}
        </>
      )}
    </Canvas>
  );
}

function UnlockBar({ lang, file, info, done, pages, onFiles }: BarProps & { pages?: number }) {
  const t = useMessages().tools["pdf-unlock"].ui;
  const locale = useNumberLocale(lang);
  const count = info?.pages ?? pages;
  const lock = done ? null : info?.lock === "password" ? t.locked : info?.lock === "restrictions" ? t.restricted : null;
  const meta = [count ? t.pages(count) : null, formatBytes(file.size, locale), lock].filter(Boolean).join(" · ");
  return (
    <CanvasBar title={file.name} meta={meta}>
      <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
    </CanvasBar>
  );
}

function OpenFile({ shown, bar }: { shown: File; bar: BarProps }) {
  const state = usePdfPages(shown);
  return (
    <>
      <UnlockBar {...bar} pages={state.status === "ready" ? state.pages.sizes.length : undefined} />
      <OpenPages state={state} />
    </>
  );
}

function ClosedFile({ icon }: { icon: ReactNode }) {
  return (
    <div className="grid flex-1 place-items-center py-8 @2xl/main:min-h-[min(55dvh,26rem)]">
      <div className="grid aspect-[3/4] w-36 place-items-center rounded-sm border bg-background text-muted-foreground [&>svg]:size-8 [&>svg]:stroke-[1.5]">
        {icon}
      </div>
    </div>
  );
}

function OpenPages({ state }: { state: PagesState }) {
  if (state.status === "problem") return <ClosedFile icon={state.problem === "protected" ? <LockIcon /> : <FileTextIcon />} />;
  if (state.status === "loading") {
    return (
      <CanvasPageGrid aria-busy>
        {Array.from({ length: 2 }, (_, index) => (
          <li key={index} className="aspect-[3/4] animate-pulse rounded-sm bg-muted" />
        ))}
      </CanvasPageGrid>
    );
  }
  return <CanvasPages pages={state.pages} limit={6} narrowRow />;
}

function UnlockResult({ info, engine, done }: { info: Info | null; engine: Engine; done: File | null }) {
  const t = useMessages().tools["pdf-unlock"].ui;
  const reading = engine.model.state === "ready" && !info;
  const note = reading ? t.reading : info?.lock === "none" ? t.open : done ? t.removed : null;
  return (
    <PanelResult className="border-t-0 pt-0">
      <PdfEngineStatus engine={engine} />
      <p aria-live="polite" className="min-h-5 text-sm text-pretty text-muted-foreground">
        {note}
      </p>
      {info?.lock === "restrictions" && (
        <Button size="lg" className="w-full" disabled={!done} onClick={() => done && saveBlob(done, done.name)}>
          <DownloadIcon />
          {t.download}
        </Button>
      )}
      {done && <ContinueWith className="w-full justify-center" files={() => [done]} />}
    </PanelResult>
  );
}

type PasswordFormProps = {
  file: File;
  engine: Engine;
  done: File | null;
  onDone: (file: File) => void;
  onProblem: (problem: PdfFault) => void;
};

function PasswordForm({ file, engine, done, onDone, onProblem }: PasswordFormProps) {
  const t = useMessages().tools["pdf-unlock"].ui;
  const id = useId();
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [working, setWorking] = useState(false);
  const [wrong, setWrong] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  async function unlock(event: FormEvent) {
    event.preventDefault();
    if (done) return saveBlob(done, done.name);
    const pdf = engine.engine.current;
    if (!pdf || !password || working) return;
    setWorking(true);
    try {
      const bytes = await pdf.unlock(file, password);
      const output = new File([pdfBlob(bytes)], pdfName(file.name, t.suffix), { type: "application/pdf" });
      saveBlob(output, output.name);
      onDone(output);
    } catch (error) {
      const fault = faultOf(error);
      if (fault === "wrong-password") {
        setWrong(true);
        field.current?.select();
      } else {
        onProblem(fault);
      }
    } finally {
      setWorking(false);
    }
  }

  return (
    <form className="grid gap-6" onSubmit={unlock}>
      <PanelGroup label={<label htmlFor={`${id}-password`}>{t.password}</label>}>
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
      </PanelGroup>
      <PanelResult>
        <p id={`${id}-note`} aria-live="polite" className={cn("min-h-5 text-sm text-pretty", wrong ? "text-destructive" : "text-muted-foreground")}>
          {wrong ? t.wrong : done ? t.unlocked : t.local}
        </p>
        <Button type="submit" size="lg" className="w-full" disabled={!done && (!password || working)}>
          {done ? <DownloadIcon /> : <LockOpenIcon />}
          {done ? t.download : t.apply}
        </Button>
        {done && <ContinueWith className="w-full justify-center" files={() => [done]} />}
      </PanelResult>
    </form>
  );
}
