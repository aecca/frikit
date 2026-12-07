import { cn } from "cn";
import { type ReactNode, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import {
  AlertTriangleIcon,
  ChevronDownIcon,
  DownloadIcon,
  FilePlus2Icon,
  FileUpIcon,
  RotateCcwIcon,
  RotateCwIcon,
  Trash2Icon,
} from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Slider } from "~/components/ui/slider";
import { Textarea } from "~/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { PanelGroup, PanelResult } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { PdfEngineStatus, type usePdfEngine } from "~/lib/mupdf/engine";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { useLostCharacters } from "~/lib/printable";
import { type AnnotationChange, type Look, lookOf, type Mode, type Outcome, resizedImage } from "./document";
import type { FormFieldValues, PdfFormField } from "./form";
import type { Annotation, CropMargins, EditorTool, ImageAnnotation, PdfMeta } from "./logic";

type Texts = Messages["tools"]["pdf-editor"]["ui"];
type Engine = ReturnType<typeof usePdfEngine>;
type Swatch = { color: string; name: keyof Texts["colors"] };

const inks: Swatch[] = [
  { color: "#111111", name: "black" },
  { color: "#dc2626", name: "red" },
  { color: "#2563eb", name: "blue" },
  { color: "#16a34a", name: "green" },
  { color: "#ffffff", name: "white" },
];

const marks: Swatch[] = [
  { color: "#fde047", name: "yellow" },
  { color: "#86efac", name: "green" },
  { color: "#f9a8d4", name: "pink" },
  { color: "#93c5fd", name: "blue" },
];

const edges = ["top", "bottom", "left", "right"] as const;
const fields = ["title", "author", "subject", "keywords"] as const;
const steps = new Map([
  ["ArrowUp", 1],
  ["ArrowDown", -1],
]);
const nonDigits = /[^\d-]/g;

function ptToMm(pt: number) {
  return Math.round((pt * 25.4) / 72);
}

function selectAll(node: HTMLTextAreaElement | null) {
  if (!node || matchMedia("(pointer: coarse)").matches) return;
  node.focus({ preventScroll: true });
  node.select();
}

function resultNote(t: Texts, outcome: Outcome, pages: number, notes: number, locale: string) {
  if (outcome.status === "done") return t.done(pages, formatBytes(outcome.size, locale));
  if (outcome.status === "failed") return t.failed;
  return t.summary(pages, notes);
}

function Fold({ title, defaultOpen = false, children }: { title: string; defaultOpen?: boolean; children: ReactNode }) {
  return (
    <details open={defaultOpen} className="group/fold">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium select-none [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDownIcon
          aria-hidden
          className="size-4 text-muted-foreground transition-transform duration-200 group-open/fold:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="grid gap-3 pt-3">{children}</div>
    </details>
  );
}

function DraftNumber({
  id,
  value,
  min,
  max,
  onCommit,
  className,
}: {
  id: string;
  value: number;
  min: number;
  max: number;
  onCommit: (value: number) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  function commit(text: string | null, step = 0) {
    setDraft(null);
    const parsed = text === null ? value : Number.parseInt(text.replace(nonDigits, ""), 10);
    if (!Number.isFinite(parsed)) return;
    const next = Math.min(max, Math.max(min, parsed + step));
    if (next !== value) onCommit(next);
  }

  return (
    <NumberField
      id={id}
      inputMode="numeric"
      value={draft ?? String(value)}
      onChange={setDraft}
      onBlur={() => commit(draft)}
      onKeyDown={(event) => {
        const step = steps.get(event.key);
        if (event.key === "Enter") commit(draft);
        else if (event.key === "Escape") setDraft(null);
        else if (step) {
          event.preventDefault();
          commit(draft, step * (event.shiftKey ? 10 : 1));
        }
      }}
      className={cn("h-8 w-16 md:text-sm", className)}
    />
  );
}

function ColorField({ swatches, value, onChange }: { swatches: Swatch[]; value: string; onChange: (color: string) => void }) {
  const t = useMessages().tools["pdf-editor"].ui;
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3">
      <span id={id} className="text-sm text-muted-foreground">
        {t.color}
      </span>
      <ToggleGroup
        aria-labelledby={id}
        value={[value]}
        onValueChange={(next) => {
          if (next[0]) onChange(next[0]);
        }}
        deselectable={false}
        spacing={0.5}
      >
        {swatches.map(({ color, name }) => (
          <ToggleGroupItem
            key={color}
            value={color}
            aria-label={t.colors[name]}
            title={t.colors[name]}
            className="size-7 min-w-0 rounded-full p-0 hover:bg-transparent aria-pressed:bg-transparent"
          >
            <span
              aria-hidden
              className="size-4.5 rounded-full shadow-[inset_0_0_0_1px_oklch(0_0_0/18%)] group-aria-pressed/toggle:outline-2 group-aria-pressed/toggle:outline-offset-2 group-aria-pressed/toggle:outline-foreground"
              style={{ backgroundColor: color }}
            />
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

function FontSize({ value, onChange }: { value: number; onChange: (size: number) => void }) {
  const t = useMessages().tools["pdf-editor"].ui;
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3">
      <Label htmlFor={id} className="font-normal text-muted-foreground">
        {t.fontSize}
      </Label>
      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <DraftNumber id={id} value={value} min={6} max={96} onCommit={onChange} />
        pt
      </span>
    </div>
  );
}

function CoverField({ checked, onChange }: { checked: boolean; onChange: (cover: boolean) => void }) {
  const t = useMessages().tools["pdf-editor"].ui;
  return (
    <div className="grid gap-1.5">
      <Label className="flex w-fit items-center gap-2 font-normal">
        <Checkbox checked={checked} onCheckedChange={(next) => onChange(next === true)} />
        {t.coverBackground}
      </Label>
      {checked && <p className="text-[13px] text-pretty text-muted-foreground">{t.coverNote}</p>}
    </div>
  );
}

function StyleFields({ kind, look, onChange }: { kind: Annotation["kind"]; look: Look; onChange: (change: Partial<Look>) => void }) {
  if (kind === "redact" || kind === "image") return null;
  return (
    <>
      {kind === "text" && <FontSize value={look.size} onChange={(size) => onChange({ size })} />}
      <ColorField swatches={kind === "highlight" ? marks : inks} value={look.color} onChange={(color) => onChange({ color })} />
      {kind === "text" && <CoverField checked={look.cover} onChange={(cover) => onChange({ cover })} />}
    </>
  );
}

function LostCharacters({ texts }: { texts: string[] }) {
  const t = useMessages().tools["pdf-editor"].ui;
  const lost = useLostCharacters(texts.join("\n"));
  if (lost.length === 0) return null;
  return (
    <p role="status" className="flex items-start gap-2 rounded-lg border border-brand/30 bg-brand/8 px-3 py-2 text-[13px] leading-snug text-pretty">
      <AlertTriangleIcon aria-hidden className="mt-0.5 size-3.5 shrink-0 text-brand" />
      <span>{t.lostCharacters(lost.join(" "))}</span>
    </p>
  );
}

function TextField({ value, fresh, onChange }: { value: string; fresh: boolean; onChange: (text: string, mode: Mode) => void }) {
  const t = useMessages().tools["pdf-editor"].ui;
  const typing = useRef(false);
  return (
    <Textarea
      ref={fresh ? selectAll : undefined}
      aria-label={t.tools.text}
      value={value}
      onFocus={() => {
        typing.current = false;
      }}
      onChange={(event) => {
        onChange(event.target.value, typing.current ? "patch" : "commit");
        typing.current = true;
      }}
      className="min-h-16 md:text-sm"
    />
  );
}

function ImageSize({ image, onChange }: { image: ImageAnnotation; onChange: (change: AnnotationChange, mode: Mode) => void }) {
  const t = useMessages().tools["pdf-editor"].ui;
  const sliding = useRef(false);
  const percent = Math.round(image.width * 100);
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
        <span>{t.imageSize}</span>
        <span className="tabular-nums">{percent}%</span>
      </div>
      <Slider
        aria-label={t.imageSize}
        min={5}
        max={100}
        value={[percent]}
        onValueChange={(value) => {
          const next = Array.isArray(value) ? value[0] : value;
          onChange(resizedImage(image, next), sliding.current ? "patch" : "commit");
          sliding.current = true;
        }}
        onValueCommit={() => {
          sliding.current = false;
        }}
      />
    </div>
  );
}

export function ItemOptions({
  item,
  fresh,
  onChange,
  onLook,
  onDelete,
}: {
  item: Annotation;
  fresh: boolean;
  onChange: (change: AnnotationChange, mode: Mode) => void;
  onLook: (change: Partial<Look>) => void;
  onDelete: () => void;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  return (
    <PanelGroup
      label={t.tools[item.kind]}
      value={
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t.deleteItem}
          title={t.deleteItem}
          onClick={onDelete}
          className="-my-1.5 -mr-1.5 hover:text-destructive"
        >
          <Trash2Icon />
        </Button>
      }
    >
      {item.kind === "text" && <TextField value={item.text} fresh={fresh} onChange={(text, mode) => onChange({ text }, mode)} />}
      {item.kind === "text" && <LostCharacters texts={[item.text]} />}
      {item.kind === "image" && <ImageSize image={item} onChange={onChange} />}
      <StyleFields kind={item.kind} look={lookOf(item)} onChange={onLook} />
    </PanelGroup>
  );
}

export function ToolOptions({ tool, look, onChange }: { tool: EditorTool; look: Look; onChange: (change: Partial<Look>) => void }) {
  const t = useMessages().tools["pdf-editor"].ui;
  if (tool === "select" || tool === "redact") return null;
  return (
    <PanelGroup label={t.tools[tool]}>
      <StyleFields kind={tool} look={look} onChange={onChange} />
    </PanelGroup>
  );
}

export function PageOptions({
  number,
  total,
  size,
  adding,
  failed,
  onRotate,
  onDelete,
  onBlank,
  onPdf,
}: {
  number: number;
  total: number;
  size: Size;
  adding: boolean;
  failed: boolean;
  onRotate: (delta: number) => void;
  onDelete: () => void;
  onBlank: () => void;
  onPdf: (file: File) => void;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  const input = useRef<HTMLInputElement>(null);
  return (
    <PanelGroup label={t.pageOf(number, total)} value={`${ptToMm(size.width)} × ${ptToMm(size.height)} mm`}>
      <div className="flex gap-1.5">
        <Button variant="outline" size="icon" aria-label={t.rotateLeft} title={t.rotateLeft} onClick={() => onRotate(-90)}>
          <RotateCcwIcon />
        </Button>
        <Button variant="outline" size="icon" aria-label={t.rotateRight} title={t.rotateRight} onClick={() => onRotate(90)}>
          <RotateCwIcon />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label={t.deletePage}
          title={t.deletePage}
          disabled={total <= 1}
          onClick={onDelete}
          className="ml-auto hover:text-destructive"
        >
          <Trash2Icon />
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button variant="outline" size="sm" onClick={onBlank} className="flex-1">
          <FilePlus2Icon />
          {t.addBlank}
        </Button>
        <Button variant="outline" size="sm" disabled={adding} onClick={() => input.current?.click()} className="flex-1">
          <FileUpIcon />
          {t.addPdf}
        </Button>
      </div>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        aria-label={t.addPdf}
        tabIndex={-1}
        className="hidden"
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = "";
          if (chosen) onPdf(chosen);
        }}
      />
      {failed && (
        <p role="alert" className="text-sm text-pretty text-destructive">
          {t.appendError}
        </p>
      )}
    </PanelGroup>
  );
}

export function CropOptions({
  crop,
  onEdge,
  onAll,
  onReset,
}: {
  crop: CropMargins;
  onEdge: (edge: keyof CropMargins, value: number) => void;
  onAll: () => void;
  onReset: () => void;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  const id = useId();
  return (
    <Fold title={t.cropTitle}>
      <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
        {edges.map((edge) => (
          <div key={edge} className="grid gap-1.5">
            <Label htmlFor={`${id}-${edge}`} className="font-normal text-muted-foreground">
              {t.crop[edge]}
            </Label>
            <DraftNumber id={`${id}-${edge}`} value={crop[edge]} min={0} max={5000} onCommit={(value) => onEdge(edge, value)} className="w-full" />
          </div>
        ))}
      </div>
      <div className="flex gap-1.5">
        <Button variant="outline" size="sm" onClick={onAll} className="flex-1">
          {t.applyAll}
        </Button>
        <Button variant="ghost" size="sm" onClick={onReset}>
          {t.reset}
        </Button>
      </div>
    </Fold>
  );
}

export function FormOptions({
  fields: formFields,
  values,
  flatten,
  onChange,
  onFlatten,
}: {
  fields: PdfFormField[];
  values: FormFieldValues;
  flatten: boolean;
  onChange: (name: string, value: string | boolean) => void;
  onFlatten: (flatten: boolean) => void;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  const id = useId();
  if (formFields.length === 0) return null;
  return (
    <Fold title={t.formTitle(formFields.length)} defaultOpen>
      <div className="grid max-h-72 gap-2.5 overflow-y-auto pr-1">
        {formFields.map((field, index) => {
          const fieldId = `${id}-f-${index}`;
          if (field.kind === "checkbox") {
            const checked = field.name in values ? Boolean(values[field.name]) : field.checked;
            return (
              <Label key={field.name} className="flex w-fit items-center gap-2 font-normal">
                <Checkbox checked={checked} onCheckedChange={(next) => onChange(field.name, next === true)} />
                <span className="text-pretty">{field.label}</span>
              </Label>
            );
          }
          if (field.kind === "select") {
            const current = field.name in values ? String(values[field.name]) : field.value;
            return (
              <div key={field.name} className="grid gap-1.5">
                <Label htmlFor={fieldId} className="truncate font-normal text-muted-foreground" title={field.label}>
                  {field.label}
                </Label>
                <select
                  id={fieldId}
                  value={current}
                  onChange={(event) => onChange(field.name, event.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  <option value="">—</option>
                  {field.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            );
          }
          const current = field.name in values ? String(values[field.name]) : field.value;
          return (
            <div key={field.name} className="grid gap-1.5">
              <Label htmlFor={fieldId} className="truncate font-normal text-muted-foreground" title={field.label}>
                {field.label}
              </Label>
              {field.multiline ? (
                <Textarea
                  id={fieldId}
                  rows={2}
                  maxLength={field.maxLength}
                  value={current}
                  onChange={(event) => onChange(field.name, event.target.value)}
                  className="min-h-14 md:text-sm"
                />
              ) : (
                <Input
                  id={fieldId}
                  maxLength={field.maxLength}
                  value={current}
                  onChange={(event) => onChange(field.name, event.target.value)}
                  className="h-9 md:text-sm"
                />
              )}
            </div>
          );
        })}
      </div>
      <LostCharacters texts={formFields.flatMap((field) => (field.kind === "text" && field.name in values ? [String(values[field.name])] : []))} />
      <div className="grid gap-1 border-t pt-2.5">
        <Label className="flex w-fit items-center gap-2 font-normal">
          <Checkbox checked={flatten} onCheckedChange={(next) => onFlatten(next === true)} />
          {t.flattenForm}
        </Label>
        <p className="text-[12.5px] text-pretty text-muted-foreground">{t.flattenHint}</p>
      </div>
    </Fold>
  );
}

export function MetaOptions({ meta, onChange, onClear }: { meta: PdfMeta; onChange: (meta: PdfMeta, mode: Mode) => void; onClear: () => void }) {
  const t = useMessages().tools["pdf-editor"].ui;
  const id = useId();
  const typing = useRef(false);
  return (
    <Fold title={t.metadata}>
      {fields.map((field) => (
        <div key={field} className="grid gap-1.5">
          <Label htmlFor={`${id}-${field}`} className="font-normal text-muted-foreground">
            {t.metaFields[field]}
          </Label>
          <Input
            id={`${id}-${field}`}
            value={meta[field]}
            onFocus={() => {
              typing.current = false;
            }}
            onChange={(event) => {
              onChange({ ...meta, [field]: event.target.value }, typing.current ? "patch" : "commit");
              typing.current = true;
            }}
            className="h-9 md:text-sm"
          />
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={onClear}>
        {t.clearMeta}
      </Button>
    </Fold>
  );
}

export function ExportResult({
  lang,
  outcome,
  pages,
  notes,
  redacted,
  engine,
  saved,
  ready,
  onExport,
}: {
  lang: Lang;
  outcome: Outcome;
  pages: number;
  notes: number;
  redacted: boolean;
  engine: Engine | null;
  saved: boolean;
  ready: boolean;
  onExport: () => void;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  const locale = useNumberLocale(lang);
  const working = outcome.status === "working";
  return (
    <PanelResult>
      <p
        aria-live="polite"
        className={cn("min-h-5 text-sm text-pretty tabular-nums", outcome.status === "failed" ? "text-destructive" : "text-muted-foreground")}
      >
        {resultNote(t, outcome, pages, notes, locale)}
      </p>
      {redacted && <p className="text-sm text-pretty text-muted-foreground">{t.redacted}</p>}
      {engine && <PdfEngineStatus engine={engine} />}
      <MainButton size="lg" className="w-full" disabled={!ready || working} onClick={onExport}>
        <DownloadIcon />
        {working ? t.exporting : t.export}
      </MainButton>
      {outcome.status === "done" && <ContinueWith className="w-full justify-center" files={() => [outcome.file]} />}
      {saved && <p className="text-xs text-muted-foreground">{t.draftSaved}</p>}
    </PanelResult>
  );
}
