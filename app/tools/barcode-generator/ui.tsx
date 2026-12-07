import { cn } from "cn";
import { useEffect, useId, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { CopyButton } from "~/components/copy-button";
import { BarcodeIcon, DownloadIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { saveBlob } from "~/lib/download";
import { encodeCanvas } from "~/lib/image";
import type { Lang } from "~/lib/paths";
import {
  type Barcode,
  createBarcode,
  type Drawing,
  fileName,
  type Format,
  formats,
  type PngTarget,
  pngScale,
  pngTargets,
  prepareValue,
  type Problem,
  specs,
  svgMarkup,
} from "./logic";
import { loadWriter, write } from "./writer";

const placeholders: Record<Format, string | null> = {
  code128: "PED-000123",
  ean13: "775012345678",
  ean8: "7751234",
  upca: "03600029145",
  code39: "ABC-123",
  itf14: "1775012345678",
  datamatrix: null,
  pdf417: null,
};

type Texts = Messages["tools"]["barcode-generator"]["ui"];
type Made = { key: string; barcode: Barcode } | { key: string; unavailable: true };
type Png = { key: string; blob: Blob };

function problemText(t: Texts, format: Format, problem: Problem) {
  const { label, matrix } = specs[format];
  switch (problem.kind) {
    case "empty":
      return "";
    case "length":
      return t.length(problem.digits);
    case "digits":
      return t.digits;
    case "checkDigit":
      return t.checkDigit(problem.expected);
    case "characters":
      return format === "code39" ? t.code39 : t.characters(label, problem.characters.join(" "));
    case "tooLong":
      return matrix ? t.tooLong : t.tooLongLinear;
    case "failed":
      return t.failed;
  }
}

function svgUrl(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function keyOf(format: Format, text: string) {
  return `${format}\n${text}`;
}

async function renderPng(svg: string, width: number, height: number) {
  const canvas = document.createElement("canvas");
  try {
    const image = new Image();
    image.src = svgUrl(svg);
    await image.decode();
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is not available");
    context.drawImage(image, 0, 0, width, height);
    return await encodeCanvas(canvas, "png");
  } finally {
    canvas.width = 0;
  }
}

function Note({
  t,
  format,
  text,
  problem,
  barcode,
}: {
  t: Texts;
  format: Format;
  text: string;
  problem?: Problem;
  barcode?: Extract<Barcode, { ok: true }>;
}) {
  if (problem) {
    const message = problemText(t, format, problem);
    if (!message) return null;
    return <p className={cn("text-sm", problem.kind === "length" ? "text-muted-foreground" : "text-destructive")}>{message}</p>;
  }
  if (!barcode) return null;
  if (barcode.added) {
    return (
      <p className="text-sm text-muted-foreground tabular-nums">
        {t.added} <span className="text-foreground">{barcode.value.slice(0, -1)}</span>
        <span className="font-semibold text-foreground">{barcode.value.slice(-1)}</span>
      </p>
    );
  }
  if (specs[format].digits) return <p className="text-sm text-muted-foreground">{t.correct}</p>;
  if (format === "code39" && text !== text.toUpperCase()) return <p className="text-sm text-muted-foreground">{t.capitals}</p>;
  return null;
}

function useBarcode(format: Format, text: string) {
  const [made, setMade] = useState<Made>();
  const [attempt, setAttempt] = useState(0);
  const key = keyOf(format, text);
  const prepared = prepareValue(format, text);

  useEffect(() => {
    loadWriter().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!prepareValue(format, text).ok) return;
    let current = true;
    const requested = keyOf(format, text);
    createBarcode(write, format, text)
      .then((barcode) => {
        if (current) setMade({ key: requested, barcode });
      })
      .catch(() => {
        if (current) setMade({ key: requested, unavailable: true });
      });
    return () => {
      current = false;
    };
  }, [format, text, attempt]);

  const fresh = made?.key === key;
  const last = made && "barcode" in made ? made.barcode : undefined;
  return {
    key,
    drawing: prepared.ok && last?.ok ? last.drawing : undefined,
    barcode: fresh && last?.ok ? last : undefined,
    unavailable: prepared.ok && fresh && made !== undefined && "unavailable" in made,
    problem: !prepared.ok ? prepared.problem : fresh && last && !last.ok ? last.problem : undefined,
    retry: () => setAttempt((count) => count + 1),
  };
}

function useShownBarcode(format: Format, text: string) {
  const sample = placeholders[format];
  const shown = !text && sample ? sample : text;
  const ghost = shown !== text;
  const made = useBarcode(format, shown);
  return {
    ...made,
    ghost,
    barcode: ghost ? undefined : made.barcode,
    problem: ghost ? undefined : made.problem,
  };
}

function Preview({
  format,
  drawing,
  barcode,
  ghost,
  unavailable,
  onRetry,
}: {
  format: Format;
  drawing?: Drawing;
  barcode?: Extract<Barcode, { ok: true }>;
  ghost: boolean;
  unavailable: boolean;
  onRetry: () => void;
}) {
  const { app, tools } = useMessages();
  const t = tools["barcode-generator"].ui;
  const { label } = specs[format];
  return (
    <div className="grid min-h-56 place-items-center rounded-xl bg-muted p-6 sm:p-8">
      {drawing ? (
        <img
          src={svgUrl(svgMarkup(drawing, 1))}
          alt={barcode ? t.alt(label, barcode.value) : ""}
          aria-hidden={ghost || undefined}
          width={format === "datamatrix" ? 200 : 420}
          className={cn("h-auto max-w-full transition-opacity duration-200", ghost && "opacity-25")}
        />
      ) : unavailable ? (
        <div role="alert" className="grid justify-items-center gap-3 text-center text-sm">
          <p className="text-destructive">{t.unavailable}</p>
          <Button variant="outline" onClick={onRetry}>
            {app.retry}
          </Button>
        </div>
      ) : (
        <div className="grid justify-items-center gap-3 text-center text-sm text-muted-foreground">
          <BarcodeIcon className="size-8 stroke-[1.5]" />
          <p>{t.empty}</p>
        </div>
      )}
    </div>
  );
}

export default function BarcodeGenerator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["barcode-generator"].ui;
  const id = useId();
  const [format, setFormat] = useState<Format>("code128");
  const [text, setText] = useState("");
  const [target, setTarget] = useState<PngTarget>(600);
  const [png, setPng] = useState<Png>();
  const { key, drawing, barcode, ghost, unavailable, problem, retry } = useShownBarcode(format, text);
  const scale = drawing ? pngScale(drawing.width, target) : 1;
  const pngKey = `${key}\n${scale}`;
  const name = barcode ? fileName(barcode.value, t.name) : t.name;
  const svg = barcode ? svgMarkup(barcode.drawing, scale) : "";
  const pngReady = png?.key === pngKey ? png.blob : undefined;
  const { matrix, digits } = specs[format];

  useEffect(() => {
    if (!barcode) return;
    let current = true;
    const { drawing: shown } = barcode;
    async function build() {
      try {
        const blob = await renderPng(svgMarkup(shown, scale), shown.width * scale, shown.height * scale);
        if (current) setPng({ key: pngKey, blob });
      } catch {
        // Preview PNG is optional; keep the SVG visible.
      }
    }
    void build();
    return () => {
      current = false;
    };
  }, [barcode, scale, pngKey]);

  const field = {
    id: `${id}-content`,
    value: text,
    autoComplete: "off",
    spellCheck: false,
    placeholder: placeholders[format] ?? t.write,
    "aria-invalid": problem && problem.kind !== "length" && problem.kind !== "empty" ? true : undefined,
    "aria-describedby": `${id}-note`,
  };

  return (
    <div className="grid gap-8">
      <div className="grid gap-5 sm:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="grid content-start gap-2">
          <Label htmlFor={`${id}-format`}>{t.format}</Label>
          <Select
            items={formats.map((value) => ({ value, label: specs[value].label }))}
            value={format}
            onValueChange={(next: Format | null) => next && setFormat(next)}
          >
            <SelectTrigger id={`${id}-format`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {formats.map((value) => (
                <SelectItem key={value} value={value} label={specs[value].label}>
                  {() => (
                    <span className="grid gap-0.5 py-0.5">
                      <span>{specs[value].label}</span>
                      <span className="text-[13px] text-muted-foreground">{t.uses[value]}</span>
                    </span>
                  )}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor={`${id}-content`}>{t.content}</Label>
          {matrix ? (
            <Textarea {...field} onChange={(event) => setText(event.target.value)} className="min-h-24" />
          ) : (
            <Input
              {...field}
              inputMode={digits ? "numeric" : undefined}
              onChange={(event) => setText(event.target.value)}
              className="tabular-nums"
            />
          )}
          <div id={`${id}-note`} aria-live="polite" className="min-h-5">
            <Note t={t} format={format} text={text} problem={problem} barcode={barcode} />
          </div>
        </div>
      </div>
      <Preview format={format} drawing={drawing} barcode={barcode} ghost={ghost} unavailable={unavailable} onRetry={retry} />
      <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
        <div className="grid gap-2">
          <span id={`${id}-size`} className="text-sm font-medium">
            {t.size}
          </span>
          <div className="flex items-center gap-3">
            <SegmentedControl
              aria-labelledby={`${id}-size`}
              value={String(target)}
              onValueChange={(next) => setTarget(pngTargets.find((option) => String(option) === next) ?? 600)}
              options={pngTargets.map((option) => ({ value: String(option), label: t.sizes[option] }))}
            />
            {drawing && !ghost && (
              <span className="text-sm text-muted-foreground tabular-nums">
                {drawing.width * scale} × {drawing.height * scale} px
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <MainButton disabled={!pngReady} onClick={() => pngReady && saveBlob(pngReady, `${name}.png`)}>
            <DownloadIcon />
            {t.download}
          </MainButton>
          <Button
            variant="outline"
            disabled={!svg}
            onClick={() => saveBlob(new Blob([svg], { type: "image/svg+xml" }), `${name}.svg`)}
          >
            SVG
          </Button>
          <CopyButton value={svg} label={t.copy} />
        </div>
      </div>
      {pngReady && <ContinueWith files={() => [new File([pngReady], `${name}.png`, { type: "image/png" })]} />}
    </div>
  );
}
