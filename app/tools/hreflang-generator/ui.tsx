import { cn } from "cn";
import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { PlusIcon, Trash2Icon } from "~/components/icons";
import { SeverityMark } from "~/components/severity-mark";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { xDefault } from "~/lib/hreflang";
import type { Lang } from "~/lib/paths";
import { alternatesOf, checkRows, codeName, displayName, type Outputs, outputsOf, type Row, type RowCheck } from "./logic";

type Texts = Messages["tools"]["hreflang-generator"]["ui"];

type Version = Row & { key: string };

type Note = { tone: "error" | "warning" | "muted"; text: string };

const outputKinds = ["html", "sitemap", "header"] as const;

const firstVersions: Version[] = [
  { key: "first", code: "", url: "" },
  { key: "second", code: "", url: "" },
];

function noteOf(check: RowCheck, lang: Lang, t: Texts): Note | null {
  const { blank, code, url, duplicate } = check;
  if (blank) return null;
  if (!code.valid) return { tone: "error", text: t.problems[code.problem](code.suggestion) };
  if (duplicate) return { tone: "error", text: t.duplicate };
  if (!url.ok && url.problem === "invalid") return { tone: "error", text: t.badUrl };
  if (code.lookalike) {
    const country = displayName(code.lookalike.region, lang, "region");
    return { tone: "warning", text: t.lookalike(code.code, displayName(code.code, lang, "language"), country, code.lookalike.code) };
  }
  return { tone: "muted", text: code.code === xDefault ? t.fallbackName : codeName(code.code, lang) };
}

function NoteLine({ id, note }: { id: string; note: Note }) {
  const t = useMessages().tools["hreflang-generator"].ui;
  if (note.tone === "warning") {
    return (
      <p id={id} className="flex items-start gap-2 text-sm">
        <SeverityMark severity="warning" label={t.warning} />
        {note.text}
      </p>
    );
  }
  return (
    <p id={id} className={cn("text-sm", note.tone === "error" ? "text-destructive" : "text-muted-foreground")}>
      {note.text}
    </p>
  );
}

function VersionRow({
  index,
  version,
  check,
  lang,
  canRemove,
  onChange,
  onRemove,
}: {
  index: number;
  version: Version;
  check: RowCheck;
  lang: Lang;
  canRemove: boolean;
  onChange: (patch: Partial<Row>) => void;
  onRemove: () => void;
}) {
  const t = useMessages().tools["hreflang-generator"].ui;
  const noteId = useId();
  const note = noteOf(check, lang, t);
  const example = t.examples.at(index);
  return (
    <li className="grid gap-1.5">
      <div className="flex items-center gap-2">
        <Input
          aria-label={`${t.code} ${index + 1}`}
          aria-describedby={note ? noteId : undefined}
          aria-invalid={(!check.blank && (!check.code.valid || check.duplicate)) || undefined}
          value={version.code}
          onChange={(event) => onChange({ code: event.target.value })}
          placeholder={example?.code}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="w-28 shrink-0 sm:w-40"
        />
        <Input
          type="url"
          inputMode="url"
          aria-label={`${t.url} ${index + 1}`}
          aria-describedby={note ? noteId : undefined}
          aria-invalid={(!check.url.ok && check.url.problem === "invalid") || undefined}
          value={version.url}
          onChange={(event) => onChange({ url: event.target.value })}
          placeholder={example?.url}
          autoComplete="off"
          spellCheck={false}
        />
        {canRemove && (
          <Button type="button" variant="ghost" size="icon" aria-label={t.remove(index + 1)} onClick={onRemove}>
            <Trash2Icon />
          </Button>
        )}
      </div>
      {note && <NoteLine id={noteId} note={note} />}
    </li>
  );
}

function fallbackProblem(check: RowCheck | null, t: Texts) {
  if (check?.duplicate) return t.fallbackDuplicate;
  return check && !check.url.ok ? t.badUrl : null;
}

function Fallback({ value, check, urls, onChange }: { value: string; check: RowCheck | null; urls: string[]; onChange: (value: string) => void }) {
  const t = useMessages().tools["hreflang-generator"].ui;
  const id = useId();
  const problem = fallbackProblem(check, t);
  return (
    <div className="grid gap-2">
      <Label htmlFor={`${id}-input`}>
        {t.fallback}
        <span className="font-mono text-xs font-normal text-muted-foreground">{xDefault}</span>
        <span className="font-normal text-muted-foreground">({t.optional})</span>
      </Label>
      <Input
        id={`${id}-input`}
        type="url"
        inputMode="url"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t.fallbackPlaceholder}
        list={`${id}-urls`}
        aria-describedby={`${id}-hint`}
        aria-invalid={problem ? true : undefined}
        autoComplete="off"
        spellCheck={false}
      />
      <datalist id={`${id}-urls`}>
        {urls.map((url) => (
          <option key={url} value={url} />
        ))}
      </datalist>
      <p id={`${id}-hint`} className={cn("text-sm", problem ? "text-destructive" : "text-muted-foreground")}>
        {problem ?? t.fallbackHint}
      </p>
    </div>
  );
}

function Results({ outputs }: { outputs: Outputs }) {
  const t = useMessages().tools["hreflang-generator"].ui;
  return (
    <Tabs defaultValue="html">
      <TabsList variant="line" className="-ml-1.5">
        {outputKinds.map((kind) => (
          <TabsTrigger key={kind} value={kind} className="px-2 text-[15px]">
            {t.outputs[kind]}
          </TabsTrigger>
        ))}
      </TabsList>
      {outputKinds.map((kind) => (
        <TabsContent key={kind} value={kind} className="grid gap-3 pt-3">
          <div className="flex items-start justify-between gap-4">
            <p className="text-sm text-muted-foreground">{t.outputHints[kind]}</p>
            <CopyButton size="sm" value={outputs[kind]} />
          </div>
          <pre
            translate="no"
            className="max-h-96 overflow-auto rounded-lg border bg-card px-4 py-3 font-mono text-[13px] leading-relaxed whitespace-pre"
          >
            {outputs[kind]}
          </pre>
        </TabsContent>
      ))}
    </Tabs>
  );
}

export default function HreflangGenerator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["hreflang-generator"].ui;
  const id = useId();
  const [versions, setVersions] = useState(firstVersions);
  const [fallback, setFallback] = useState("");
  const withFallback = fallback.trim() !== "";
  const checks = useMemo(
    () => checkRows(withFallback ? [...versions, { code: xDefault, url: fallback }] : versions),
    [versions, fallback, withFallback],
  );
  const outputs = useMemo(() => outputsOf(alternatesOf(checks)), [checks]);
  const urls = [...new Set(checks.flatMap((check) => (check.url.ok ? [check.url.url] : [])))];

  function change(key: string, patch: Partial<Row>) {
    setVersions((current) => current.map((version) => (version.key === key ? { ...version, ...patch } : version)));
  }

  return (
    <div className="grid gap-6">
      <fieldset className="grid min-w-0 gap-3" aria-describedby={`${id}-code-hint`}>
        <legend className="mb-2 text-sm font-medium">{t.versions}</legend>
        <div aria-hidden className="flex gap-2 text-sm text-muted-foreground">
          <span className="w-28 shrink-0 sm:w-40">{t.code}</span>
          <span>{t.url}</span>
        </div>
        <ol className="grid gap-3">
          {versions.map((version, index) => (
            <VersionRow
              key={version.key}
              index={index}
              version={version}
              check={checks[index]}
              lang={lang}
              canRemove={versions.length > 1}
              onChange={(patch) => change(version.key, patch)}
              onRemove={() => setVersions((current) => current.filter((item) => item.key !== version.key))}
            />
          ))}
        </ol>
        <p id={`${id}-code-hint`} className="text-sm text-muted-foreground">
          {t.codeHint}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit"
          onClick={() => setVersions((current) => [...current, { key: crypto.randomUUID(), code: "", url: "" }])}
        >
          <PlusIcon />
          {t.add}
        </Button>
      </fieldset>
      <Fallback value={fallback} check={withFallback ? checks[versions.length] : null} urls={urls} onChange={setFallback} />
      {outputs ? <Results outputs={outputs} /> : <p className="text-sm text-muted-foreground">{t.empty}</p>}
    </div>
  );
}
