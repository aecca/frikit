import { cn } from "cn";
import { BarcodeIcon, DownloadIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { CopyButton } from "~/components/copy-button";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Textarea } from "~/components/ui/textarea";
import { saveBlob } from "~/lib/download";
import { ui } from "~/lib/i18n";
import { encodeCanvas } from "~/lib/image";
import type { Lang } from "~/lib/paths";
import {
  type Barcode,
  createBarcode,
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

const texts = {
  es: {
    format: "Formato",
    uses: {
      code128: "Uso general",
      ean13: "Productos en tiendas",
      ean8: "Productos pequeños",
      upca: "Productos en EE. UU.",
      code39: "Industria e inventario",
      itf14: "Cajas para envíos",
      datamatrix: "Mucho texto en poco espacio",
      pdf417: "Documentos y credenciales",
    },
    content: "Contenido",
    write: "Escribe un texto o un enlace",
    length: (digits: number) => `Lleva ${digits - 1} dígitos, o ${digits} con el dígito verificador.`,
    digits: "Solo puede llevar números.",
    checkDigit: (expected: string) => `El dígito verificador no coincide: debería ser ${expected}.`,
    code39: "Code 39 solo acepta letras sin tilde, números, espacios y - . $ / + %.",
    characters: (label: string, characters: string) =>
      characters
        ? `${label} no puede guardar ${characters}. Data Matrix acepta cualquier texto.`
        : `${label} no puede guardar algunos de estos caracteres.`,
    tooLong: "Es demasiado contenido para este formato.",
    tooLongLinear: "Es demasiado contenido para este formato. Data Matrix guarda mucho más.",
    failed: "No se pudo crear el código. Revisa el contenido.",
    added: "Con dígito verificador:",
    correct: "El dígito verificador es correcto.",
    capitals: "Code 39 se escribe en mayúsculas.",
    empty: "Tu código aparecerá aquí",
    unavailable: "No se pudo preparar el generador. Revisa tu conexión.",
    alt: (label: string, value: string) => `Código ${label}: ${value}`,
    size: "Tamaño del PNG",
    sizes: { 300: "Pequeño", 600: "Mediano", 1200: "Grande" },
    download: "Descargar PNG",
    copy: "Copiar SVG",
    name: "codigo-de-barras",
  },
  pt: {
    format: "Formato",
    uses: {
      code128: "Uso geral",
      ean13: "Produtos no varejo",
      ean8: "Produtos pequenos",
      upca: "Produtos nos EUA",
      code39: "Indústria e estoque",
      itf14: "Caixas para envio",
      datamatrix: "Muito texto em pouco espaço",
      pdf417: "Documentos e credenciais",
    },
    content: "Conteúdo",
    write: "Digite um texto ou um link",
    length: (digits: number) => `Tem ${digits - 1} dígitos, ou ${digits} com o dígito verificador.`,
    digits: "Só pode ter números.",
    checkDigit: (expected: string) => `O dígito verificador não confere: deveria ser ${expected}.`,
    code39: "O Code 39 só aceita letras sem acento, números, espaços e - . $ / + %.",
    characters: (label: string, characters: string) =>
      characters
        ? `O ${label} não consegue guardar ${characters}. O Data Matrix aceita qualquer texto.`
        : `O ${label} não consegue guardar alguns desses caracteres.`,
    tooLong: "É conteúdo demais para este formato.",
    tooLongLinear: "É conteúdo demais para este formato. O Data Matrix guarda muito mais.",
    failed: "Não foi possível criar o código. Confira o conteúdo.",
    added: "Com dígito verificador:",
    correct: "O dígito verificador está correto.",
    capitals: "O Code 39 é escrito em maiúsculas.",
    empty: "Seu código aparece aqui",
    unavailable: "Não foi possível preparar o gerador. Verifique sua conexão.",
    alt: (label: string, value: string) => `Código ${label}: ${value}`,
    size: "Tamanho do PNG",
    sizes: { 300: "Pequeno", 600: "Médio", 1200: "Grande" },
    download: "Baixar PNG",
    copy: "Copiar SVG",
    name: "codigo-de-barras",
  },
  en: {
    format: "Format",
    uses: {
      code128: "General use",
      ean13: "Retail products",
      ean8: "Small products",
      upca: "US retail products",
      code39: "Industry and inventory",
      itf14: "Shipping boxes",
      datamatrix: "Lots of text in little space",
      pdf417: "Documents and IDs",
    },
    content: "Content",
    write: "Type some text or a link",
    length: (digits: number) => `It takes ${digits - 1} digits, or ${digits} with the check digit.`,
    digits: "It can only have numbers.",
    checkDigit: (expected: string) => `The check digit doesn't match: it should be ${expected}.`,
    code39: "Code 39 only takes unaccented letters, numbers, spaces and - . $ / + %.",
    characters: (label: string, characters: string) =>
      characters ? `${label} can't hold ${characters}. Data Matrix takes any text.` : `${label} can't hold some of these characters.`,
    tooLong: "That's too much content for this format.",
    tooLongLinear: "That's too much content for this format. Data Matrix holds much more.",
    failed: "The code couldn't be made. Check the content.",
    added: "With check digit:",
    correct: "The check digit is right.",
    capitals: "Code 39 is written in capital letters.",
    empty: "Your code will show up here",
    unavailable: "The generator couldn't be prepared. Check your connection.",
    alt: (label: string, value: string) => `${label} code: ${value}`,
    size: "PNG size",
    sizes: { 300: "Small", 600: "Medium", 1200: "Large" },
    download: "Download PNG",
    copy: "Copy SVG",
    name: "barcode",
  },
};

type Texts = (typeof texts)[Lang];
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

async function renderPng(svg: string, width: number, height: number) {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  const canvas = document.createElement("canvas");
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is not available");
    context.drawImage(image, 0, 0, width, height);
    return await encodeCanvas(canvas, "png");
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = 0;
  }
}

function svgUrl(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export default function BarcodeGenerator({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const [format, setFormat] = useState<Format>("code128");
  const [text, setText] = useState("");
  const [target, setTarget] = useState<PngTarget>(600);
  const [made, setMade] = useState<Made>();
  const [png, setPng] = useState<Png>();
  const [attempt, setAttempt] = useState(0);
  const key = `${format}\n${text}`;
  const prepared = prepareValue(format, text);

  useEffect(() => {
    loadWriter().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!prepared.ok) return;
    let current = true;
    createBarcode(write, format, text).then(
      (barcode) => {
        if (current) setMade({ key, barcode });
      },
      () => {
        if (current) setMade({ key, unavailable: true });
      },
    );
    return () => {
      current = false;
    };
  }, [key, prepared.ok, attempt]);

  const fresh = made?.key === key;
  const last = made && "barcode" in made ? made.barcode : undefined;
  const drawing = prepared.ok && last?.ok ? last.drawing : undefined;
  const barcode = fresh && last?.ok ? last : undefined;
  const scale = drawing ? pngScale(drawing.width, target) : 1;
  const pngKey = `${key}\n${scale}`;
  const name = barcode ? fileName(barcode.value, t.name) : t.name;
  const svg = barcode ? svgMarkup(barcode.drawing, scale) : "";
  const pngReady = png?.key === pngKey ? png.blob : undefined;
  const unavailable = prepared.ok && fresh && made !== undefined && "unavailable" in made;
  const problem = !prepared.ok ? prepared.problem : fresh && last && !last.ok ? last.problem : undefined;
  const { label, matrix, digits } = specs[format];

  useEffect(() => {
    if (!barcode) return;
    let current = true;
    const { drawing: shown } = barcode;
    renderPng(svgMarkup(shown, scale), shown.width * scale, shown.height * scale).then(
      (blob) => {
        if (current) setPng({ key: pngKey, blob });
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [barcode, pngKey]);

  function note() {
    if (problem) {
      const message = problemText(t, format, problem);
      if (!message) return null;
      return (
        <p className={cn("text-sm", problem.kind === "length" ? "text-muted-foreground" : "text-destructive")}>{message}</p>
      );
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
    if (digits) return <p className="text-sm text-muted-foreground">{t.correct}</p>;
    if (format === "code39" && text !== text.toUpperCase()) return <p className="text-sm text-muted-foreground">{t.capitals}</p>;
    return null;
  }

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
            {note()}
          </div>
        </div>
      </div>
      <div className="grid min-h-56 place-items-center rounded-xl bg-muted p-6 sm:p-8">
        {drawing ? (
          <img
            src={svgUrl(svgMarkup(drawing, 1))}
            alt={barcode ? t.alt(label, barcode.value) : ""}
            width={format === "datamatrix" ? 200 : 420}
            className="h-auto max-w-full"
          />
        ) : unavailable ? (
          <div role="alert" className="grid justify-items-center gap-3 text-center text-sm">
            <p className="text-destructive">{t.unavailable}</p>
            <Button variant="outline" onClick={() => setAttempt((count) => count + 1)}>
              {ui[lang].retry}
            </Button>
          </div>
        ) : (
          <div className="grid justify-items-center gap-3 text-center text-sm text-muted-foreground">
            <BarcodeIcon className="size-8 stroke-[1.5]" />
            <p>{t.empty}</p>
          </div>
        )}
      </div>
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
            {drawing && (
              <span className="text-sm text-muted-foreground tabular-nums">
                {drawing.width * scale} × {drawing.height * scale} px
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!pngReady} onClick={() => pngReady && saveBlob(pngReady, `${name}.png`)}>
            <DownloadIcon />
            {t.download}
          </Button>
          <Button
            variant="outline"
            disabled={!svg}
            onClick={() => saveBlob(new Blob([svg], { type: "image/svg+xml" }), `${name}.svg`)}
          >
            SVG
          </Button>
          <CopyButton lang={lang} value={svg} label={t.copy} />
        </div>
      </div>
      {pngReady && <ContinueWith files={() => [new File([pngReady], `${name}.png`, { type: "image/png" })]} />}
    </div>
  );
}
