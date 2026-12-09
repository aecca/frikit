import { cn } from "cn";
import { type ReactNode, useEffect, useEffectEvent, useId, useMemo, useState } from "react";
import { ExternalLink } from "~/components/external-link";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { CheckIcon, DownloadIcon, FileIcon, FileImageIcon, FileTextIcon, FileWarningIcon, FolderArchiveIcon, XIcon } from "~/components/icons";
import { JobProgress } from "~/components/job-progress";
import { MainButton } from "~/components/main-button";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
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
  blankCustom,
  type CustomInput,
  customLimits,
  type CustomProblem,
  defaultProcedure,
  formatAmount,
  formatNames,
  formatSize,
  type Issue,
  isMet,
  outputIssues,
  readCustom,
  type Rejection,
  type Requirement,
  requirementsOf,
  setIssues,
  sourceLabels,
} from "./logic";
import { build, type Built, type Change, fit, type Names, needsEngine, type Prepared, type Result, type Source } from "./prepare";
import { type ProcedureId, procedureIds, procedures, type Rules } from "./procedures";

export type Texts = {
  procedure: string;
  procedures: Record<ProcedureId, { office: string; name: string }>;
  custom: {
    group: string;
    name: string;
    format: string;
    weight: string;
    unit: string;
    size: string;
    sizeHint: string;
    width: string;
    height: string;
    measure: string;
    dpi: string;
    problems: {
      weight: string;
      size: string;
      pixels: (min: number, max: number) => string;
      dpi: (min: number, max: number) => string;
    };
  };
  requirements: string;
  requirement: {
    formats: (list: string) => string;
    photoPixels: (width: number, height: number) => string;
    photoRatio: (across: number, down: number) => string;
    photoSquare: (min: number, max: number) => string;
    photoWeight: (min: string | null, max: string) => string;
    compression: (ratio: number) => string;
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
    photoSquare: (min: number, max: number) => string;
    compression: (ratio: number) => string;
    name: string;
  };
  rejected: Record<Rejection["reason"], string>;
  names: Names;
};

type Choice = ProcedureId | "custom";

function choiceLabel(t: Texts, choice: Choice) {
  if (choice === "custom") return t.custom.name;
  const { office, name } = t.procedures[choice];
  return `${office} · ${name}`;
}

function sourcesOf(choice: Choice): readonly string[] {
  return choice === "custom" ? [] : procedures[choice].sources;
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
    case "photoSquare":
      return texts.photoSquare(requirement.min, requirement.max);
    case "photoWeight":
      return texts.photoWeight(requirement.min ? formatAmount(requirement.min, locale) : null, formatAmount(requirement.max, locale));
    case "compression":
      return texts.compression(requirement.ratio);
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
    case "photoSquare":
      return t.issues.photoSquare(issue.min, issue.max);
    case "compression":
      return t.issues.compression(issue.ratio);
    case "name":
      return t.issues.name;
  }
}

function problemText(t: Texts, problem: CustomProblem) {
  const texts = t.custom.problems;
  switch (problem) {
    case "weight":
      return texts.weight;
    case "size":
      return texts.size;
    case "pixels":
      return texts.pixels(customLimits.pixels.min, customLimits.pixels.max);
    case "dpi":
      return texts.dpi(customLimits.dpi.min, customLimits.dpi.max);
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

function usePrepared(rules: Rules | null, sources: readonly Source[], names: Names) {
  const [attempt, setAttempt] = useState(0);
  const key = rules ? `${JSON.stringify(rules)}|${attempt}|${sources.map((source) => source.id).join(",")}` : null;
  const [built, setBuilt] = useState<{ key: string; value: Built } | null>(null);
  const [result, setResult] = useState<{ key: string; value: Result } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const current = key !== null && built?.key === key ? built.value : null;
  const needed = current !== null && rules !== null && needsEngine(rules, current);
  const engine = usePdfEngine(needed);
  const engineState = engine.model.state;
  const settled = !needed || engineState === "ready" || engineState === "failed";
  const hasSources = sources.length > 0;

  const startBuild = useEffectEvent((signal: AbortSignal) => {
    if (!rules || key === null) return;
    setProgress(0);
    build(rules, sources, names, signal, (value) => {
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
    if (!hasSources || key === null) return;
    const controller = new AbortController();
    startBuild(controller.signal);
    return () => controller.abort();
  }, [key, hasSources]);

  const startFit = useEffectEvent((value: Built, signal: AbortSignal) => {
    if (!rules || key === null) return;
    const compressor = engineState === "ready" ? (engine.engine.current ?? null) : null;
    fit(rules, value, compressor, names, signal).then(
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
    result: key !== null && result?.key === key ? result.value : null,
    failed: key !== null && failed === key,
    building: current === null,
    waiting: current !== null && !settled,
    progress,
    engine,
    retry: () => setAttempt((value) => value + 1),
  };
}

export default function ReadyToSubmit({ lang }: { lang: Lang }) {
  const t = useMessages().tools["ready-to-submit"].ui;
  const locale = useNumberLocale(lang);
  const detected = useBrowserValue(() => defaultProcedure(visitorCountry(), lang), defaultProcedure(null, lang));
  const [chosen, setChosen] = useState<Choice | null>(null);
  const [custom, setCustom] = useState<CustomInput>(blankCustom);
  const [sources, setSources] = useState<Source[]>([]);
  const choice = chosen ?? detected;
  const read = choice === "custom" ? readCustom(custom, locale) : null;
  const rules = choice === "custom" ? (read?.rules ?? null) : procedures[choice];
  const problem = read?.problem ?? null;
  const photo = Boolean(rules?.photo);
  const prepared = usePrepared(rules, sources, t.names);

  function add(files: File[]) {
    const added = files.map((file) => ({ id: crypto.randomUUID(), file }));
    setSources((current) => (photo ? added : [...current, ...added]));
  }

  function remove(ids: readonly string[]) {
    setSources((current) => current.filter((source) => !ids.includes(source.id)));
  }

  const customFields = choice === "custom" ? <CustomFields value={custom} problem={problem} onChange={setCustom} /> : null;

  if (sources.length === 0) {
    return (
      <WorkspaceEmpty className="gap-5">
        <ProcedureIntro lang={lang} choice={choice} rules={rules} onChange={setChosen}>
          {customFields}
        </ProcedureIntro>
        <FileDrop key={photo ? "photo" : "files"} lang={lang} kind={photo ? "image" : "any"} multiple={!photo} onFiles={add} />
      </WorkspaceEmpty>
    );
  }

  return (
    <Workspace>
      <Outputs lang={lang} choice={choice} rules={rules} sources={sources} result={prepared.result} onAdd={add} onRemove={remove} />
      <Panel aria-label={choiceLabel(t, choice)}>
        <ProcedureField lang={lang} choice={choice} onChange={setChosen} />
        {customFields}
        {rules && <Requirements lang={lang} choice={choice} rules={rules} result={prepared.result} />}
        {choice !== "custom" && <Notes procedureId={choice} />}
        <Outcome lang={lang} choice={choice} rules={rules} prepared={prepared} />
      </Panel>
    </Workspace>
  );
}

function ProcedureField({ lang, choice, onChange }: { lang: Lang; choice: Choice; onChange: (choice: Choice) => void }) {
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
  const items: { value: Choice; label: string }[] = [
    ...procedureIds.map((procedure) => ({ value: procedure, label: choiceLabel(t, procedure) })),
    { value: "custom", label: choiceLabel(t, "custom") },
  ];
  return (
    <div className="grid gap-2.5">
      <Label htmlFor={id} className="leading-5">
        {t.procedure}
      </Label>
      <Select items={items} value={choice} onValueChange={(next) => next && onChange(next)}>
        <SelectTrigger id={id} className="w-full min-w-0 [&>span]:truncate">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="w-auto max-w-(--available-width) min-w-(--anchor-width)">
          {groups.map((group) => (
            <SelectGroup key={group.country}>
              <SelectLabel>{group.label}</SelectLabel>
              {group.ids.map((procedure) => (
                <SelectItem key={procedure} value={procedure}>
                  {choiceLabel(t, procedure)}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
          <SelectGroup>
            <SelectLabel>{t.custom.group}</SelectLabel>
            <SelectItem value="custom">{choiceLabel(t, "custom")}</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
}

function CustomFields({ value, problem, onChange }: { value: CustomInput; problem: CustomProblem | null; onChange: (next: CustomInput) => void }) {
  const t = useMessages().tools["ready-to-submit"].ui;
  const texts = t.custom;
  const id = useId();
  const change = (patch: Partial<CustomInput>) => onChange({ ...value, ...patch });
  const measured = value.width.trim() !== "" || value.height.trim() !== "";
  const wrongSize = problem === "size" || problem === "pixels";
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <span id={`${id}-format`} className="text-sm font-medium">
          {texts.format}
        </span>
        <SegmentedControl
          aria-labelledby={`${id}-format`}
          value={value.format}
          onValueChange={(format) => change({ format })}
          options={[
            { value: "pdf", label: "PDF" },
            { value: "jpg", label: "JPG" },
          ]}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-weight`}>{texts.weight}</Label>
        <div className="flex items-center gap-2">
          <NumberField
            id={`${id}-weight`}
            value={value.weight}
            aria-invalid={problem === "weight" || undefined}
            onChange={(weight) => change({ weight })}
            className="w-24"
          />
          <SegmentedControl
            aria-label={texts.unit}
            value={value.unit}
            onValueChange={(unit) => change({ unit })}
            options={[
              { value: "KB", label: "KB" },
              { value: "MB", label: "MB" },
            ]}
          />
        </div>
      </div>
      {value.format === "jpg" && (
        <div role="group" aria-labelledby={`${id}-size`} className="grid gap-2">
          <span id={`${id}-size`} className="text-sm font-medium">
            {texts.size}
          </span>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-width`} className="font-normal text-muted-foreground">
                {texts.width}
              </Label>
              <NumberField
                id={`${id}-width`}
                value={value.width}
                aria-invalid={wrongSize || undefined}
                onChange={(width) => change({ width })}
                className="w-full"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-height`} className="font-normal text-muted-foreground">
                {texts.height}
              </Label>
              <NumberField
                id={`${id}-height`}
                value={value.height}
                aria-invalid={wrongSize || undefined}
                onChange={(height) => change({ height })}
                className="w-full"
              />
            </div>
            <SegmentedControl
              aria-label={texts.measure}
              value={value.measure}
              onValueChange={(measure) => change({ measure })}
              options={[
                { value: "px", label: "px" },
                { value: "cm", label: "cm" },
              ]}
            />
          </div>
          <p className="text-sm text-pretty text-muted-foreground">{texts.sizeHint}</p>
        </div>
      )}
      {value.format === "jpg" && measured && (
        <div className="grid gap-2">
          <Label htmlFor={`${id}-dpi`}>{texts.dpi}</Label>
          <NumberField
            id={`${id}-dpi`}
            value={value.dpi}
            aria-invalid={problem === "dpi" || undefined}
            onChange={(dpi) => change({ dpi })}
            className="w-24"
          />
        </div>
      )}
      <p aria-live="polite" className="text-sm text-pretty text-destructive empty:hidden">
        {problem ? problemText(t, problem) : null}
      </p>
    </div>
  );
}

function Sources({ urls }: { urls: readonly string[] }) {
  const t = useMessages().tools["ready-to-submit"].ui;
  const labels = sourceLabels(urls);
  return (
    <span>
      {t.sources(urls.length)}{" "}
      {urls.map((url, index) => (
        <span key={url}>
          {index > 0 && " · "}
          <ExternalLink href={url}>{labels[index]}</ExternalLink>
        </span>
      ))}
    </span>
  );
}

type IntroProps = { lang: Lang; choice: Choice; rules: Rules | null; onChange: (choice: Choice) => void; children: ReactNode };

function ProcedureIntro({ lang, choice, rules, onChange, children }: IntroProps) {
  const t = useMessages().tools["ready-to-submit"].ui;
  const locale = useNumberLocale(lang);
  const texts = rules ? requirementsOf(rules).map((requirement) => requirementText(t, requirement, lang, locale)) : [];
  const urls = sourcesOf(choice);
  return (
    <div className="grid gap-x-8 gap-y-3 @4xl/main:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] @4xl/main:items-end">
      <ProcedureField lang={lang} choice={choice} onChange={onChange} />
      <p className="text-sm text-pretty text-muted-foreground @4xl/main:pb-2">
        {texts.join(" · ")}
        {texts.length > 0 && urls.length > 0 && " · "}
        {urls.length > 0 && <Sources urls={urls} />}
      </p>
      {children && <div className="pt-2 @4xl/main:col-start-1">{children}</div>}
    </div>
  );
}

function issuesOf(rules: Rules, result: Result) {
  const each = result.documents.map((document) => outputIssues(rules, document));
  return { each, all: each.flat(), set: setIssues(rules, result.documents) };
}

function Requirements({ lang, choice, rules, result }: { lang: Lang; choice: Choice; rules: Rules; result: Result | null }) {
  const t = useMessages().tools["ready-to-submit"].ui;
  const locale = useNumberLocale(lang);
  const checked = result && result.documents.length > 0 ? issuesOf(rules, result) : null;
  const urls = sourcesOf(choice);
  return (
    <PanelGroup label={t.requirements}>
      <ul className="grid gap-1.5 text-sm">
        {requirementsOf(rules).map((requirement) => {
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
      {urls.length > 0 && (
        <p className="text-sm text-muted-foreground">
          <Sources urls={urls} />
        </p>
      )}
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
  choice: Choice;
  rules: Rules | null;
  sources: readonly Source[];
  result: Result | null;
  onAdd: (files: File[]) => void;
  onRemove: (ids: readonly string[]) => void;
};

function Outputs({ lang, choice, rules, sources, result, onAdd, onRemove }: OutputsProps) {
  const t = useMessages().tools["ready-to-submit"].ui;
  const locale = useNumberLocale(lang);
  const documents = result?.documents ?? [];
  const checked = result && rules ? issuesOf(rules, result) : null;
  const photo = documents.find((document) => document.kind === "photo") ?? null;
  const single = Boolean(rules?.photo);
  const title = choiceLabel(t, choice);
  const meta = result ? t.summary(documents.length, formatSize(totalSize(documents), locale)) : rules ? t.preparing : undefined;

  const removeButton = (name: string, ids: readonly string[]) => (
    <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${name}`} onClick={() => onRemove(ids)}>
      <XIcon />
    </Button>
  );

  return (
    <Canvas aria-label={title}>
      <CanvasBar title={title} meta={meta}>
        <FileDrop key={single ? "photo" : "files"} lang={lang} kind={single ? "image" : "any"} multiple={!single} compact onFiles={onAdd} />
      </CanvasBar>
      {photo && <PhotoPreview document={photo} />}
      <FileList>
        {!result &&
          sources.map((source) => (
            <FileRow key={source.id} icon={<FileIcon />} name={source.file.name} meta={rules ? t.preparing : undefined}>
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

type OutcomeProps = { lang: Lang; choice: Choice; rules: Rules | null; prepared: ReturnType<typeof usePrepared> };

function Outcome({ lang, choice, rules, prepared }: OutcomeProps) {
  const t = useMessages().tools["ready-to-submit"].ui;
  const locale = useNumberLocale(lang);
  const { result } = prepared;
  const documents = result?.documents ?? [];
  const checked = result && rules ? issuesOf(rules, result) : null;
  const ready = checked !== null && documents.length > 0 && checked.all.length === 0 && checked.set.length === 0;

  async function download() {
    if (documents.length === 1) {
      saveBlob(documents[0].blob, documents[0].name);
      return;
    }
    const bundle = await zipBlobs(documents.map((document) => ({ name: document.name, blob: document.blob })));
    saveBlob(bundle, `${fileSlug(choiceLabel(t, choice).replace(" · ", " "))}.zip`);
  }

  let status: ReactNode;
  if (!rules) {
    status = null;
  } else if (prepared.failed) {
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
