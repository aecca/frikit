import { cn } from "cn";
import { type ReactNode, useEffect, useEffectEvent, useId, useMemo, useState } from "react";
import { ExternalLink } from "~/components/external-link";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { CheckIcon, DownloadIcon, FileIcon, FileImageIcon, FileTextIcon, FileWarningIcon, FolderArchiveIcon, XIcon } from "~/components/icons";
import { JobProgress } from "~/components/job-progress";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { useBrowserValue } from "~/lib/browser";
import { visitorCountry } from "~/lib/country";
import { saveBlob } from "~/lib/download";
import { fileSlug } from "~/lib/files";
import { PdfEngineStatus, usePdfEngine } from "~/lib/mupdf/engine";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { zipBlobs } from "~/lib/zip";
import {
  defaultProcedure,
  formatAmount,
  formatNames,
  formatSize,
  type Issue,
  isMet,
  outputIssues,
  type Rejection,
  type Requirement,
  requirementsOf,
  setIssues,
  sourceLabels,
} from "./logic";
import { build, type Built, type Change, fit, type Names, needsEngine, type Prepared, type Result, type Source } from "./prepare";
import { type ProcedureId, procedureIds, procedures } from "./procedures";

export type Texts = {
  procedure: string;
  procedures: Record<ProcedureId, { office: string; name: string }>;
  requirements: string;
  requirement: {
    formats: (list: string) => string;
    photoPixels: (width: number, height: number) => string;
    photoRatio: (across: number, down: number) => string;
    photoWeight: (min: string | null, max: string) => string;
    dpi: (dpi: number) => string;
    single: string;
    zip: (size: string) => string;
    perFile: (size: string) => string;
    files: (count: number) => string;
    total: (size: string) => string;
    plainNames: string;
  };
  met: string;
  unmet: string;
  alsoAsks: string;
  notes: Partial<Record<ProcedureId, string[]>>;
  sources: (count: number) => string;
  preparing: string;
  ready: (count: number) => string;
  notReady: string;
  nothing: string;
  failed: string;
  retry: string;
  summary: (count: number, size: string) => string;
  photo: string;
  download: string;
  downloadAll: string;
  remove: string;
  changes: {
    joined: (count: number) => string;
    scanned: (count: number) => string;
    converted: string;
    compressed: (size: string) => string;
    cropped: (width: number, height: number) => string;
    renamed: (name: string) => string;
    packed: (list: string) => string;
  };
  issues: {
    format: string;
    tooBig: (size: string) => string;
    tooSmall: (size: string) => string;
    photoSize: (width: number, height: number) => string;
    name: string;
  };
  rejected: Record<Rejection["reason"], string>;
  names: Names;
};

function procedureLabel(t: Texts, id: ProcedureId) {
  const { office, name } = t.procedures[id];
  return `${office} · ${name}`;
}

function requirementText(t: Texts, requirement: Requirement, lang: Lang, locale: string) {
  const texts = t.requirement;
  switch (requirement.kind) {
    case "formats":
      return texts.formats(new Intl.ListFormat(lang, { type: "disjunction" }).format(formatNames(requirement.formats)));
    case "photoPixels":
      return texts.photoPixels(requirement.width, requirement.height);
    case "photoRatio":
      return texts.photoRatio(...requirement.ratio);
    case "photoWeight":
      return texts.photoWeight(requirement.min ? formatAmount(requirement.min, locale) : null, formatAmount(requirement.max, locale));
    case "dpi":
      return texts.dpi(requirement.dpi);
    case "single":
      return texts.single;
    case "zip":
      return texts.zip(formatAmount(requirement.limit, locale));
    case "perFile":
      return texts.perFile(formatAmount(requirement.limit, locale));
    case "files":
      return texts.files(requirement.limit);
    case "total":
      return texts.total(formatAmount(requirement.limit, locale));
    case "plainNames":
      return texts.plainNames;
  }
}

function changeText(t: Texts, change: Change, lang: Lang, locale: string) {
  const texts = t.changes;
  switch (change.kind) {
    case "joined":
      return texts.joined(change.count);
    case "scanned":
      return texts.scanned(change.count);
    case "converted":
      return texts.converted;
    case "compressed":
      return texts.compressed(formatSize(change.from, locale));
    case "cropped":
      return texts.cropped(change.width, change.height);
    case "renamed":
      return texts.renamed(change.from);
    case "packed":
      return texts.packed(new Intl.ListFormat(lang, { type: "conjunction" }).format(change.names));
  }
}

function issueText(t: Texts, issue: Issue, locale: string) {
  switch (issue.kind) {
    case "format":
      return t.issues.format;
    case "perFile":
    case "zip":
    case "photoMax":
      return t.issues.tooBig(formatAmount(issue.limit, locale));
    case "photoMin":
      return t.issues.tooSmall(formatAmount(issue.limit, locale));
    case "photoSize":
      return t.issues.photoSize(issue.width, issue.height);
    case "name":
      return t.issues.name;
  }
}

function iconOf(document: Prepared) {
  if (document.kind === "pdf") return <FileTextIcon />;
  if (document.kind === "zip") return <FolderArchiveIcon />;
  if (document.kind === "file") return <FileIcon />;
  return <FileImageIcon />;
}

function totalSize(documents: readonly Prepared[]) {
  return documents.reduce((sum, document) => sum + document.size, 0);
}

function useObjectUrl(blob: Blob | null) {
  const [url, setUrl] = useState<{ blob: Blob; url: string } | null>(null);
  useEffect(() => {
    if (!blob) return;
    const created = URL.createObjectURL(blob);
    setUrl({ blob, url: created });
    return () => URL.revokeObjectURL(created);
  }, [blob]);
  return url && url.blob === blob ? url.url : null;
}

function usePrepared(procedureId: ProcedureId, sources: readonly Source[], names: Names) {
  const procedure = procedures[procedureId];
  const [attempt, setAttempt] = useState(0);
  const key = `${procedureId}|${attempt}|${sources.map((source) => source.id).join(",")}`;
  const [built, setBuilt] = useState<{ key: string; value: Built } | null>(null);
  const [result, setResult] = useState<{ key: string; value: Result } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const current = built?.key === key ? built.value : null;
  const needed = current !== null && needsEngine(procedure, current);
  const engine = usePdfEngine(needed);
  const engineState = engine.model.state;
  const settled = !needed || engineState === "ready" || engineState === "failed";
  const hasSources = sources.length > 0;

  const startBuild = useEffectEvent((signal: AbortSignal) => {
    setProgress(0);
    build(procedure, sources, names, signal, (value) => {
      if (!signal.aborted) setProgress(value);
    }).then(
      (value) => {
        if (!signal.aborted) setBuilt({ key, value });
      },
      () => {
        if (!signal.aborted) setFailed(key);
      },
    );
  });

  useEffect(() => {
    if (!hasSources) return;
    const controller = new AbortController();
    startBuild(controller.signal);
    return () => controller.abort();
  }, [key, hasSources]);

  const startFit = useEffectEvent((value: Built, signal: AbortSignal) => {
    const compressor = engineState === "ready" ? (engine.engine.current ?? null) : null;
    fit(procedure, value, compressor, names, signal).then(
      (fitted) => {
        if (!signal.aborted) setResult({ key, value: fitted });
      },
      () => {
        if (!signal.aborted) setFailed(key);
      },
    );
  });

  useEffect(() => {
    if (!current || !settled) return;
    const controller = new AbortController();
    startFit(current, controller.signal);
    return () => controller.abort();
  }, [current, settled]);

  return {
    result: result?.key === key ? result.value : null,
    failed: failed === key,
    building: current === null,
    waiting: current !== null && !settled,
    progress,
    engine,
    retry: () => setAttempt((value) => value + 1),
  };
}

export default function ReadyToSubmit({ lang }: { lang: Lang }) {
  const t = useMessages().tools["ready-to-submit"].ui;
  const detected = useBrowserValue(() => defaultProcedure(visitorCountry(), lang), defaultProcedure(null, lang));
  const [chosen, setChosen] = useState<ProcedureId | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const procedureId = chosen ?? detected;
  const procedure = procedures[procedureId];
  const prepared = usePrepared(procedureId, sources, t.names);

  function add(files: File[]) {
    const added = files.map((file) => ({ id: crypto.randomUUID(), file }));
    setSources((current) => (procedure.photo ? added : [...current, ...added]));
  }

  function remove(ids: readonly string[]) {
    setSources((current) => current.filter((source) => !ids.includes(source.id)));
  }

  if (sources.length === 0) {
    return (
      <WorkspaceEmpty className="gap-5">
        <ProcedureIntro lang={lang} procedureId={procedureId} onChange={setChosen} />
        <FileDrop
          key={procedure.photo ? "photo" : "files"}
          lang={lang}
          kind={procedure.photo ? "image" : "any"}
          multiple={!procedure.photo}
          onFiles={add}
        />
      </WorkspaceEmpty>
    );
  }

  return (
    <Workspace>
      <Outputs lang={lang} procedureId={procedureId} sources={sources} result={prepared.result} onAdd={add} onRemove={remove} />
      <Panel aria-label={procedureLabel(t, procedureId)}>
        <ProcedureField lang={lang} procedureId={procedureId} onChange={setChosen} />
        <Requirements lang={lang} procedureId={procedureId} result={prepared.result} />
        <Notes procedureId={procedureId} />
        <Outcome lang={lang} procedureId={procedureId} prepared={prepared} />
      </Panel>
    </Workspace>
  );
}

function ProcedureField({ lang, procedureId, onChange }: { lang: Lang; procedureId: ProcedureId; onChange: (id: ProcedureId) => void }) {
  const t = useMessages().tools["ready-to-submit"].ui;
  const id = useId();
  const groups = useMemo(() => {
    const regions = new Intl.DisplayNames([lang], { type: "region" });
    const countries = [...new Set(procedureIds.map((procedure) => procedures[procedure].country))];
    return countries
      .map((country) => ({
        country,
        label: regions.of(country) ?? country,
        ids: procedureIds.filter((procedure) => procedures[procedure].country === country),
      }))
      .sort((a, b) => a.label.localeCompare(b.label, lang));
  }, [lang]);
  const items = procedureIds.map((procedure) => ({ value: procedure, label: procedureLabel(t, procedure) }));
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{t.procedure}</Label>
      <Select items={items} value={procedureId} onValueChange={(next) => next && onChange(next)}>
        <SelectTrigger id={id} className="w-full min-w-0 [&>span]:truncate">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="w-auto max-w-(--available-width) min-w-(--anchor-width)">
          {groups.map((group) => (
            <SelectGroup key={group.country}>
              <SelectLabel>{group.label}</SelectLabel>
              {group.ids.map((procedure) => (
                <SelectItem key={procedure} value={procedure}>
                  {procedureLabel(t, procedure)}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function Sources({ procedureId }: { procedureId: ProcedureId }) {
  const t = useMessages().tools["ready-to-submit"].ui;
  const { sources } = procedures[procedureId];
  const labels = sourceLabels(sources);
  return (
    <span>
      {t.sources(sources.length)}{" "}
      {sources.map((url, index) => (
        <span key={url}>
          {index > 0 && " · "}
          <ExternalLink href={url}>{labels[index]}</ExternalLink>
        </span>
      ))}
    </span>
  );
}

function ProcedureIntro({ lang, procedureId, onChange }: { lang: Lang; procedureId: ProcedureId; onChange: (id: ProcedureId) => void }) {
  const t = useMessages().tools["ready-to-submit"].ui;
  const locale = useNumberLocale(lang);
  const texts = requirementsOf(procedures[procedureId]).map((requirement) => requirementText(t, requirement, lang, locale));
  return (
    <div className="grid gap-x-8 gap-y-3 @4xl/main:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] @4xl/main:items-end">
      <ProcedureField lang={lang} procedureId={procedureId} onChange={onChange} />
      <p className="text-sm text-pretty text-muted-foreground @4xl/main:pb-2">
        {texts.join(" · ")} · <Sources procedureId={procedureId} />
      </p>
    </div>
  );
}

function issuesOf(procedureId: ProcedureId, result: Result) {
  const procedure = procedures[procedureId];
  const each = result.documents.map((document) => outputIssues(procedure, document));
  return { each, all: each.flat(), set: setIssues(procedure, result.documents) };
}

function Requirements({ lang, procedureId, result }: { lang: Lang; procedureId: ProcedureId; result: Result | null }) {
  const t = useMessages().tools["ready-to-submit"].ui;
  const locale = useNumberLocale(lang);
  const checked = result && result.documents.length > 0 ? issuesOf(procedureId, result) : null;
  return (
    <PanelGroup label={t.requirements}>
      <ul className="grid gap-1.5 text-sm">
        {requirementsOf(procedures[procedureId]).map((requirement) => {
          const met = checked && result ? isMet(requirement, result.documents, checked.all, checked.set) : null;
          return (
            <li key={requirement.kind} className={cn("flex items-start gap-2 text-pretty", met === false && "text-destructive")}>
              {met === null ? (
                <span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-muted-foreground" />
              ) : met ? (
                <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
              ) : (
                <XIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
              )}
              <span>
                {requirementText(t, requirement, lang, locale)}
                {met !== null && <span className="sr-only">{` (${met ? t.met : t.unmet})`}</span>}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted-foreground">
        <Sources procedureId={procedureId} />
      </p>
    </PanelGroup>
  );
}

function Notes({ procedureId }: { procedureId: ProcedureId }) {
  const t = useMessages().tools["ready-to-submit"].ui;
  const notes = t.notes[procedureId];
  if (!notes || notes.length === 0) return null;
  return (
    <PanelGroup label={t.alsoAsks}>
      <ul className="grid gap-1.5 text-sm text-pretty text-muted-foreground">
        {notes.map((note) => (
          <li key={note} className="flex items-start gap-2">
            <span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-muted-foreground" />
            <span>{note}</span>
          </li>
        ))}
      </ul>
    </PanelGroup>
  );
}

type OutputsProps = {
  lang: Lang;
  procedureId: ProcedureId;
  sources: readonly Source[];
  result: Result | null;
  onAdd: (files: File[]) => void;
  onRemove: (ids: readonly string[]) => void;
};

function Outputs({ lang, procedureId, sources, result, onAdd, onRemove }: OutputsProps) {
  const t = useMessages().tools["ready-to-submit"].ui;
  const locale = useNumberLocale(lang);
  const procedure = procedures[procedureId];
  const documents = result?.documents ?? [];
  const checked = result ? issuesOf(procedureId, result) : null;
  const photo = documents.find((document) => document.kind === "photo") ?? null;
  const title = procedureLabel(t, procedureId);
  const meta = result ? t.summary(documents.length, formatSize(totalSize(documents), locale)) : t.preparing;

  const removeButton = (name: string, ids: readonly string[]) => (
    <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${name}`} onClick={() => onRemove(ids)}>
      <XIcon />
    </Button>
  );

  return (
    <Canvas aria-label={title}>
      <CanvasBar title={title} meta={meta}>
        <FileDrop
          key={procedure.photo ? "photo" : "files"}
          lang={lang}
          kind={procedure.photo ? "image" : "any"}
          multiple={!procedure.photo}
          compact
          onFiles={onAdd}
        />
      </CanvasBar>
      {photo && <PhotoPreview document={photo} />}
      <FileList>
        {!result &&
          sources.map((source) => (
            <FileRow key={source.id} icon={<FileIcon />} name={source.file.name} meta={t.preparing}>
              {removeButton(source.file.name, [source.id])}
            </FileRow>
          ))}
        {documents.map((document, index) => {
          const issues = checked?.each[index] ?? [];
          const details = [formatSize(document.size, locale), ...document.changes.map((change) => changeText(t, change, lang, locale))].join(" · ");
          return (
            <FileRow
              key={document.id}
              icon={iconOf(document)}
              name={document.name}
              meta={
                <>
                  <p>{details}</p>
                  {issues.length > 0 && <p className="text-destructive">{issues.map((issue) => issueText(t, issue, locale)).join(" · ")}</p>}
                </>
              }
            >
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`${t.download}: ${document.name}`}
                onClick={() => saveBlob(document.blob, document.name)}
              >
                <DownloadIcon />
              </Button>
              {removeButton(document.name, document.sources)}
            </FileRow>
          );
        })}
        {result?.rejected.map((rejection) => (
          <FileRow
            key={rejection.id}
            icon={<FileWarningIcon />}
            name={rejection.name}
            meta={<span className="text-destructive">{t.rejected[rejection.reason]}</span>}
          >
            {removeButton(rejection.name, [rejection.id])}
          </FileRow>
        ))}
      </FileList>
    </Canvas>
  );
}

function PhotoPreview({ document }: { document: Prepared }) {
  const t = useMessages().tools["ready-to-submit"].ui;
  const url = useObjectUrl(document.blob);
  const width = document.width ?? 0;
  const height = document.height ?? 0;
  if (!url || width === 0 || height === 0) return null;
  return (
    <div className="grid place-items-center border-b py-6">
      <img
        src={url}
        alt={t.photo}
        width={width}
        height={height}
        style={{ width: Math.min(width, 320) }}
        className="h-auto max-w-full rounded-sm bg-white shadow-sm ring-1 ring-foreground/10"
      />
    </div>
  );
}

type OutcomeProps = { lang: Lang; procedureId: ProcedureId; prepared: ReturnType<typeof usePrepared> };

function Outcome({ lang, procedureId, prepared }: OutcomeProps) {
  const t = useMessages().tools["ready-to-submit"].ui;
  const locale = useNumberLocale(lang);
  const { result } = prepared;
  const documents = result?.documents ?? [];
  const checked = result ? issuesOf(procedureId, result) : null;
  const ready = checked !== null && documents.length > 0 && checked.all.length === 0 && checked.set.length === 0;
  const { office, name } = t.procedures[procedureId];

  async function download() {
    if (documents.length === 1) {
      saveBlob(documents[0].blob, documents[0].name);
      return;
    }
    const bundle = await zipBlobs(documents.map((document) => ({ name: document.name, blob: document.blob })));
    saveBlob(bundle, `${fileSlug(`${office} ${name}`)}.zip`);
  }

  let status: ReactNode;
  if (prepared.failed) {
    status = (
      <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-sm text-destructive">{t.failed}</p>
        <Button variant="outline" onClick={prepared.retry}>
          {t.retry}
        </Button>
      </div>
    );
  } else if (prepared.waiting) {
    status = <PdfEngineStatus engine={prepared.engine} />;
  } else if (!result) {
    status = <JobProgress label={t.preparing} value={prepared.building ? prepared.progress : null} />;
  } else if (documents.length === 0) {
    status = <p className="text-sm text-pretty text-destructive">{t.nothing}</p>;
  } else {
    status = (
      <div className="grid gap-0.5">
        <p className={cn("text-[15px] font-medium", !ready && "text-destructive")}>{ready ? t.ready(documents.length) : t.notReady}</p>
        <p className="text-sm text-muted-foreground tabular-nums">{t.summary(documents.length, formatSize(totalSize(documents), locale))}</p>
      </div>
    );
  }

  return (
    <PanelResult>
      <div aria-live="polite" className="grid min-h-11 content-center">
        {status}
      </div>
      <MainButton size="lg" className="w-full" disabled={!result || documents.length === 0} onClick={download}>
        <DownloadIcon />
        {documents.length > 1 ? t.downloadAll : t.download}
      </MainButton>
    </PanelResult>
  );
}
