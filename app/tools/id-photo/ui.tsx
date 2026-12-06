import { DownloadIcon, FileTextIcon, LayoutGridIcon, SquareUserIcon } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { NumberField } from "~/components/number-field";
import { PhotoCropper } from "~/components/photo-cropper";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { type Crop, openImage } from "~/lib/crop";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import {
  a4Grid,
  convertLength,
  customSize,
  guideArea,
  isBlurry,
  type LengthUnit,
  millimetersPer,
  type Output,
  outputName,
  photoPixels,
  photoSheetGrid,
  type PresetId,
  presetIds,
  presets,
  presetSize,
  readLength,
  sideLimits,
  sourceRegion,
} from "./logic";
import { makeFile, warmUp } from "./render";

type Picture = { id: string; file: File; url?: string; source?: Size; preview?: Size; unreadable?: boolean };
type Choice = PresetId | "custom";
type Custom = { width: string; height: string; unit: LengthUnit };
type Status = { file: File } | "failed";

const outputs: Output[] = ["sheet", "a4", "single"];
const units: LengthUnit[] = ["cm", "mm"];

const outputIcons: Record<Output, ReactNode> = {
  sheet: <LayoutGridIcon />,
  a4: <FileTextIcon />,
  single: <SquareUserIcon />,
};

const texts = {
  es: {
    size: "Tamaño",
    purposes: {
      "30x40": "Brasil, Chile y Colombia",
      "25x30": "Infantil (México)",
      "35x45": "Visa Schengen",
      "40x40": "Argentina",
      "2x2in": "Visa de EE. UU.",
    },
    custom: "Otro tamaño",
    width: "Ancho",
    height: "Alto",
    unit: "Unidad",
    inches: "pulgadas",
    badSize: (min: string, max: string, unit: string) => `Escribe un ancho y un alto entre ${min} y ${max} ${unit}.`,
    unreadable: "No se pudo abrir esta imagen.",
    cropper: "Foto para recortar",
    selection: "Área de la foto",
    guide: "Ajusta el recorte hasta que la cabeza, del mentón a la coronilla, llene el óvalo.",
    outputs: { sheet: "Hoja de 10 × 15 cm", a4: "Hoja A4", single: "Solo la foto" },
    copies: (count: number, shown: string) => (count === 1 ? "1 foto" : `${shown} fotos`),
    noRoom: "No cabe en esta hoja",
    download: "Descargar",
    print: (percent: string) =>
      `Imprime la hoja de 10 × 15 cm en papel de ese tamaño y la hoja A4 al ${percent} (tamaño real), sin ajustar a la página.`,
    done: (name: string, bytes: string) => `Listo: ${name}, ${bytes}.`,
    failed: "No se pudo crear el archivo. Inténtalo de nuevo.",
    blurry: "Puede salir borrosa al imprimir: agranda el recorte o usa una foto de mejor calidad.",
  },
  pt: {
    size: "Tamanho",
    purposes: {
      "30x40": "Brasil, Chile e Colômbia",
      "25x30": "Infantil (México)",
      "35x45": "Visto Schengen",
      "40x40": "Argentina",
      "2x2in": "Visto dos EUA",
    },
    custom: "Outro tamanho",
    width: "Largura",
    height: "Altura",
    unit: "Unidade",
    inches: "polegadas",
    badSize: (min: string, max: string, unit: string) =>
      `Digite uma largura e uma altura entre ${min} e ${max} ${unit}.`,
    unreadable: "Não foi possível abrir esta imagem.",
    cropper: "Foto para recortar",
    selection: "Área da foto",
    guide: "Ajuste o corte até que a cabeça, do queixo ao topo, preencha o oval.",
    outputs: { sheet: "Folha 10 × 15 cm", a4: "Folha A4", single: "Só a foto" },
    copies: (count: number, shown: string) => (count === 1 ? "1 foto" : `${shown} fotos`),
    noRoom: "Não cabe nesta folha",
    download: "Baixar",
    print: (percent: string) =>
      `Imprima a folha 10 × 15 cm em papel desse tamanho e a folha A4 em ${percent} (tamanho real), sem ajustar à página.`,
    done: (name: string, bytes: string) => `Pronto: ${name}, ${bytes}.`,
    failed: "Não foi possível criar o arquivo. Tente de novo.",
    blurry: "Pode sair borrada na impressão: aumente o corte ou use uma foto de melhor qualidade.",
  },
  en: {
    size: "Size",
    purposes: {
      "30x40": "Brazil, Chile, Colombia",
      "25x30": "Children (Mexico)",
      "35x45": "Schengen visa",
      "40x40": "Argentina",
      "2x2in": "US visa and passport",
    },
    custom: "Custom size",
    width: "Width",
    height: "Height",
    unit: "Unit",
    inches: "in",
    badSize: (min: string, max: string, unit: string) => `Type a width and a height between ${min} and ${max} ${unit}.`,
    unreadable: "This image could not be opened.",
    cropper: "Photo to crop",
    selection: "Photo area",
    guide: "Adjust the crop until the head, from chin to crown, fills the oval.",
    outputs: { sheet: "10 × 15 cm sheet", a4: "A4 sheet", single: "Just the photo" },
    copies: (count: number, shown: string) => (count === 1 ? "1 photo" : `${shown} photos`),
    noRoom: "Doesn't fit on this sheet",
    download: "Download",
    print: (percent: string) =>
      `Print the 10 × 15 cm (4 × 6 in) sheet on paper of that size and the A4 sheet at ${percent} (actual size), without fitting to the page.`,
    done: (name: string, bytes: string) => `Done: ${name}, ${bytes}.`,
    failed: "The file could not be created. Try again.",
    blurry: "It may print blurry: make the crop larger or use a better photo.",
  },
};

export default function IdPhoto({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const [picture, setPicture] = useState<Picture>();
  const [choice, setChoice] = useState<Choice>(lang === "en" ? "2x2in" : "30x40");
  const [custom, setCustom] = useState<Custom>({ width: "", height: "", unit: "cm" });
  const [lastCustom, setLastCustom] = useState<Size>(() => presetSize("30x40"));
  const [crop, setCrop] = useState<Crop>();
  const [status, setStatus] = useState<Status>();
  const latest = useRef<string | undefined>(undefined);
  const url = picture?.url;

  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  useEffect(() => {
    return () => {
      latest.current = undefined;
    };
  }, []);

  const size = choice === "custom" ? customSize(custom.width, custom.height, custom.unit, locale) : presetSize(choice);
  const frame = size ?? lastCustom;
  const ratio = frame.width / frame.height;
  const guide = choice === "custom" ? undefined : presets[choice].guide;
  const oval = guide && guideArea(guide, frame);
  const region =
    crop && picture?.preview && picture.source ? sourceRegion(crop, picture.preview, picture.source, ratio) : undefined;
  const blurry = region !== undefined && size !== null && isBlurry(region, size);
  const ready = Boolean(picture?.preview && crop && size);
  const counts = size && { sheet: photoSheetGrid(size).count, a4: a4Grid(size).count, single: 1 };
  const number = (value: number) => formatNumber(value, locale);
  const photo = status !== undefined && status !== "failed" && status.file.type.startsWith("image/") ? status.file : undefined;
  const percent = new Intl.NumberFormat(locale, { style: "percent" }).format(1);

  function sizeText(preset: PresetId) {
    const { width, height, unit } = presets[preset];
    return `${number(width)} × ${number(height)} ${unit === "in" ? t.inches : "cm"}`;
  }

  function choiceLabel(value: Choice) {
    if (value === "custom") return <span>{t.custom}</span>;
    return (
      <>
        <span>{sizeText(value)}</span>
        <span className="min-w-0 truncate text-muted-foreground">{t.purposes[value]}</span>
      </>
    );
  }

  const items = [
    ...presetIds.map((value) => ({ value, label: `${sizeText(value)}, ${t.purposes[value]}` })),
    { value: "custom" as const, label: t.custom },
  ];

  async function choose(files: File[]) {
    const file = files[0];
    if (!file) return;
    const pictureId = crypto.randomUUID();
    latest.current = pictureId;
    setPicture({ id: pictureId, file });
    setCrop(undefined);
    setStatus(undefined);
    warmUp();
    try {
      const opened = await openImage(file);
      if (latest.current !== pictureId) return;
      setPicture({
        id: pictureId,
        file,
        url: URL.createObjectURL(opened.blob),
        source: opened.source,
        preview: opened.preview,
      });
    } catch {
      if (latest.current === pictureId) setPicture({ id: pictureId, file, unreadable: true });
    }
  }

  function changeCrop(next: Crop) {
    setCrop(next);
    setStatus(undefined);
  }

  function changeCustom(next: Custom) {
    setCustom(next);
    setStatus(undefined);
    const typed = customSize(next.width, next.height, next.unit, locale);
    if (typed) setLastCustom(typed);
  }

  function chooseSize(next: Choice) {
    setStatus(undefined);
    if (next === "custom" && !custom.width.trim() && !custom.height.trim()) {
      const factor = millimetersPer[custom.unit];
      setCustom({ ...custom, width: number(frame.width / factor), height: number(frame.height / factor) });
      setLastCustom(frame);
    }
    setChoice(next);
  }

  function changeUnit(unit: LengthUnit) {
    const convert = (text: string) => {
      const value = convertLength(text, custom.unit, unit, locale);
      return value === null ? text : number(value);
    };
    changeCustom({ width: convert(custom.width), height: convert(custom.height), unit });
  }

  async function download(output: Output) {
    if (!picture?.preview || !crop || !size) return;
    const pictureId = picture.id;
    setStatus(undefined);
    try {
      const blob = await makeFile(output, picture.file, crop, picture.preview, size);
      const file = new File([blob], outputName(output, size, lang), { type: blob.type });
      saveBlob(file, file.name);
      if (latest.current === pictureId) setStatus({ file });
    } catch {
      if (latest.current === pictureId) setStatus("failed");
    }
  }

  function meta(output: Output) {
    if (!size || !counts) return null;
    if (output === "single") {
      const { width, height } = photoPixels(size);
      return `JPG · ${number(width)} × ${number(height)} px`;
    }
    const count = counts[output];
    if (count === 0) return t.noRoom;
    return `${t.copies(count, number(count))} · ${output === "sheet" ? "JPG" : "PDF"}`;
  }

  if (!picture) return <FileDrop lang={lang} kind="image" onFiles={choose} />;

  if (picture.unreadable) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="alert" className="text-destructive">
          {t.unreadable}
        </p>
        <FileDrop lang={lang} kind="image" compact onFiles={choose} />
      </div>
    );
  }

  const unitFactor = millimetersPer[custom.unit];
  const badWidth = readLength(custom.width, custom.unit, locale) === null;
  const badHeight = readLength(custom.height, custom.unit, locale) === null;

  return (
    <div className="grid gap-6">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
          <div className="grid w-full gap-2 sm:w-80">
            <Label htmlFor={`${id}-size`}>{t.size}</Label>
            <Select items={items} value={choice} onValueChange={(value: Choice | null) => value && chooseSize(value)}>
              <SelectTrigger id={`${id}-size`} className="w-full">
                <SelectValue className="min-w-0">{choiceLabel(choice)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {items.map((item) => (
                  <SelectItem key={item.value} value={item.value} label={item.label}>
                    {() => choiceLabel(item.value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {choice === "custom" && (
            <div className="flex items-end gap-3">
              <div className="grid gap-2">
                <Label htmlFor={`${id}-width`}>{t.width}</Label>
                <NumberField
                  id={`${id}-width`}
                  value={custom.width}
                  aria-invalid={badWidth || undefined}
                  onChange={(width) => changeCustom({ ...custom, width })}
                  className="w-24"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`${id}-height`}>{t.height}</Label>
                <NumberField
                  id={`${id}-height`}
                  value={custom.height}
                  aria-invalid={badHeight || undefined}
                  onChange={(height) => changeCustom({ ...custom, height })}
                  className="w-24"
                />
              </div>
              <SegmentedControl
                aria-label={t.unit}
                value={custom.unit}
                onValueChange={changeUnit}
                options={units.map((value) => ({ value, label: value }))}
              />
            </div>
          )}
          <div className="ml-auto">
            <FileDrop lang={lang} kind="image" compact onFiles={choose} />
          </div>
        </div>
        {choice === "custom" && (
          <p aria-live="polite" className="text-sm text-destructive tabular-nums">
            {size
              ? null
              : t.badSize(number(sideLimits.min / unitFactor), number(sideLimits.max / unitFactor), custom.unit)}
          </p>
        )}
      </div>
      <div className="grid gap-3">
        <PhotoCropper
          lang={lang}
          picture={{ id: picture.id, name: picture.file.name, url: picture.url, preview: picture.preview }}
          label={t.cropper}
          selectionLabel={t.selection}
          ratio={ratio}
          crop={crop}
          onCropChange={changeCrop}
          overlay={
            oval && (
              <span
                aria-hidden
                className="pointer-events-none absolute rounded-[50%] border border-white/90 shadow-[0_0_0_1px_rgb(0_0_0/0.25)]"
                style={{
                  left: `${oval.x * 100}%`,
                  top: `${oval.y * 100}%`,
                  width: `${oval.width * 100}%`,
                  height: `${oval.height * 100}%`,
                }}
              />
            )
          }
        />
        {oval && <p className="text-sm text-muted-foreground">{t.guide}</p>}
      </div>
      <div className="grid gap-3">
        <FileList>
          {outputs.map((output) => (
            <FileRow key={output} icon={outputIcons[output]} name={t.outputs[output]} meta={meta(output)}>
              <Button
                variant={output === "sheet" ? "default" : "outline"}
                disabled={!ready || counts?.[output] === 0}
                aria-label={`${t.download}: ${t.outputs[output]}`}
                onClick={() => download(output)}
              >
                <DownloadIcon />
                {t.download}
              </Button>
            </FileRow>
          ))}
        </FileList>
        <div className="grid gap-1 text-sm">
          <p className="text-muted-foreground">{t.print(percent)}</p>
          <p aria-live="polite" className="tabular-nums">
            {status === "failed" ? (
              <span className="text-destructive">{t.failed}</span>
            ) : status ? (
              <span className="text-muted-foreground">{t.done(status.file.name, formatBytes(status.file.size, locale))}</span>
            ) : blurry ? (
              t.blurry
            ) : null}
          </p>
        </div>
        {photo && <ContinueWith files={() => [photo]} />}
      </div>
    </div>
  );
}
