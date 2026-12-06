import { DownloadIcon, ImageIcon, XIcon } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Slider } from "~/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { thumbnail, usePreviews } from "~/lib/codecs/thumbnail";
import { saveBlob, saveFiles } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { decodeImage, fitWithin } from "~/lib/image";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { isPosition, type Kind, outputFormat, outputName, type Position, positions } from "./logic";
import { drawPicture, type Ink, type Look, loadFont, loadLogo, type Mark, textMark, watermark } from "./render";

type Result = { key: string; blob: Blob; name: string };
type Item = { id: string; file: File; preview?: string; result?: Result; unreadable?: boolean };
type Done = Item & { result: Result };
type Logo = { id: string; file: File; url: string; image: CanvasImageSource; width: number; height: number };
type Sample = { id: string; bitmap: ImageBitmap; size: Size };

const previewSide = 1600;

const texts = {
  es: {
    mark: "Marca",
    kinds: { text: "Texto", logo: "Logo" },
    text: "Texto de la marca",
    placeholder: "© Mi tienda",
    ink: "Color",
    inks: { white: "Blanco", black: "Negro" },
    chooseLogo: "Elegir logo",
    changeLogo: "Cambiar logo",
    logoHint: "Mejor un PNG con fondo transparente.",
    logoWrong: "No se pudo abrir ese logo. Usa un PNG, WebP, JPG o SVG.",
    position: "Posición",
    positions: {
      "top-left": "Arriba a la izquierda",
      "top-center": "Arriba al centro",
      "top-right": "Arriba a la derecha",
      "middle-left": "Al centro a la izquierda",
      "middle-center": "En el centro",
      "middle-right": "Al centro a la derecha",
      "bottom-left": "Abajo a la izquierda",
      "bottom-center": "Abajo al centro",
      "bottom-right": "Abajo a la derecha",
    },
    tiled: "Repetir en toda la imagen",
    size: "Tamaño",
    opacity: "Opacidad",
    empty: "Escribe un texto o elige un logo para ver la marca.",
    preview: (name: string) => `Vista previa de ${name}`,
    working: "Preparando…",
    unreadable: "No se pudo abrir esta imagen.",
    download: "Descargar",
    downloadAll: "Descargar todo",
    remove: "Quitar",
    suffix: "marca",
    zipName: "imagenes-con-marca.zip",
  },
  pt: {
    mark: "Marca",
    kinds: { text: "Texto", logo: "Logo" },
    text: "Texto da marca",
    placeholder: "© Minha loja",
    ink: "Cor",
    inks: { white: "Branco", black: "Preto" },
    chooseLogo: "Escolher logo",
    changeLogo: "Trocar logo",
    logoHint: "De preferência um PNG com fundo transparente.",
    logoWrong: "Não foi possível abrir esse logo. Use um PNG, WebP, JPG ou SVG.",
    position: "Posição",
    positions: {
      "top-left": "No alto à esquerda",
      "top-center": "No alto ao centro",
      "top-right": "No alto à direita",
      "middle-left": "No meio à esquerda",
      "middle-center": "No centro",
      "middle-right": "No meio à direita",
      "bottom-left": "Embaixo à esquerda",
      "bottom-center": "Embaixo ao centro",
      "bottom-right": "Embaixo à direita",
    },
    tiled: "Repetir em toda a imagem",
    size: "Tamanho",
    opacity: "Opacidade",
    empty: "Digite um texto ou escolha um logo para ver a marca.",
    preview: (name: string) => `Prévia de ${name}`,
    working: "Preparando…",
    unreadable: "Não foi possível abrir esta imagem.",
    download: "Baixar",
    downloadAll: "Baixar tudo",
    remove: "Remover",
    suffix: "marca",
    zipName: "imagens-com-marca.zip",
  },
  en: {
    mark: "Watermark",
    kinds: { text: "Text", logo: "Logo" },
    text: "Watermark text",
    placeholder: "© My shop",
    ink: "Color",
    inks: { white: "White", black: "Black" },
    chooseLogo: "Choose logo",
    changeLogo: "Change logo",
    logoHint: "A PNG with a transparent background works best.",
    logoWrong: "That logo couldn't be opened. Use a PNG, WebP, JPG or SVG.",
    position: "Position",
    positions: {
      "top-left": "Top left",
      "top-center": "Top center",
      "top-right": "Top right",
      "middle-left": "Middle left",
      "middle-center": "Center",
      "middle-right": "Middle right",
      "bottom-left": "Bottom left",
      "bottom-center": "Bottom center",
      "bottom-right": "Bottom right",
    },
    tiled: "Repeat across the image",
    size: "Size",
    opacity: "Opacity",
    empty: "Type a text or choose a logo to see the watermark.",
    preview: (name: string) => `Preview of ${name}`,
    working: "Preparing…",
    unreadable: "This image couldn't be opened.",
    download: "Download",
    downloadAll: "Download all",
    remove: "Remove",
    suffix: "watermarked",
    zipName: "watermarked-images.zip",
  },
};

function release(source: CanvasImageSource) {
  if (source instanceof ImageBitmap) source.close();
}

function SliderField({
  id,
  label,
  value,
  shown,
  min,
  max,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  shown?: string;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between text-sm">
        <span id={id} className="font-medium">
          {label}
        </span>
        {shown && <span className="text-muted-foreground tabular-nums">{shown}</span>}
      </div>
      <Slider
        aria-labelledby={id}
        min={min}
        max={max}
        step={1}
        value={[value]}
        onValueChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
        className="flex h-6 items-center"
      />
    </div>
  );
}

export default function ImageWatermark({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [kind, setKind] = useState<Kind>("text");
  const [text, setText] = useState("");
  const [ink, setInk] = useState<Ink>("white");
  const [logo, setLogo] = useState<Logo>();
  const [logoWrong, setLogoWrong] = useState(false);
  const [position, setPosition] = useState<Position>("bottom-right");
  const [tiled, setTiled] = useState(false);
  const [scale, setScale] = useState(25);
  const [opacity, setOpacity] = useState(60);
  const [fontReady, setFontReady] = useState(false);
  const [sample, setSample] = useState<Sample>();
  const latest = useRef(items);
  const previews = usePreviews();
  const canvas = useRef<HTMLCanvasElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);

  const mark = useMemo<Mark | undefined>(() => {
    if (kind === "logo") return logo && { kind: "logo", image: logo.image, width: logo.width, height: logo.height };
    return fontReady ? textMark(text, ink) : undefined;
  }, [kind, logo, text, ink, fontReady]);
  const look: Look = useMemo(
    () => ({ position, tiled, scale: scale / 100, opacity: opacity / 100 }),
    [position, tiled, scale, opacity],
  );
  const key = mark
    ? [mark.kind === "text" ? `text:${mark.text}:${mark.ink}` : `logo:${logo?.id}`, position, tiled, scale, opacity].join("|")
    : "";
  const readable = items.filter((item) => !item.unreadable);
  const first = readable.at(0);

  useEffect(() => {
    latest.current = items;
  }, [items]);

  useEffect(() => {
    let current = true;
    loadFont().then(() => current && setFontReady(true));
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    if (!logo) return;
    return () => {
      URL.revokeObjectURL(logo.url);
      release(logo.image);
    };
  }, [logo]);

  useEffect(() => {
    if (!first || sample?.id === first.id) return;
    let current = true;
    decodeImage(first.file).then(
      async (bitmap) => {
        const size = fitWithin(bitmap.width, bitmap.height, previewSide, previewSide);
        const small = await createImageBitmap(bitmap, { resizeWidth: size.width, resizeHeight: size.height, resizeQuality: "high" });
        bitmap.close();
        if (!current) {
          small.close();
          return;
        }
        setSample((previous) => {
          previous?.bitmap.close();
          return { id: first.id, bitmap: small, size };
        });
      },
      () => current && update(first.id, { unreadable: true }),
    );
    return () => {
      current = false;
    };
  }, [first?.id]);

  useEffect(() => {
    if (!sample || !canvas.current) return;
    drawPicture(canvas.current, sample.bitmap, sample.size, mark, look);
  }, [sample, mark, look]);

  useEffect(() => {
    if (!mark) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      for (const item of latest.current) {
        if (cancelled) return;
        if (item.unreadable || item.result?.key === key) continue;
        try {
          const made = await watermark(item.file, mark, look, outputFormat(item.file.type, item.file.name));
          if (cancelled) return;
          update(item.id, {
            result: { key, blob: made.blob, name: outputName(item.file.name, made.format, t.suffix) },
            ...(item.preview ? {} : { preview: previews.track(made.blob) }),
          });
        } catch {
          if (cancelled) return;
          update(item.id, { unreadable: true });
        }
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key, items.length, t.suffix]);

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  function add(files: File[]) {
    const added = files.map((file) => ({ id: crypto.randomUUID(), file, preview: previews.direct(file) }));
    setItems((current) => [...current, ...added]);
  }

  function remove(item: Item) {
    previews.release(item.preview);
    setItems((current) => current.filter((other) => other.id !== item.id));
  }

  async function chooseLogo(file: File | undefined) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const loaded = await loadLogo(file, url);
      setLogoWrong(false);
      setLogo({ id: crypto.randomUUID(), file, url, ...loaded });
    } catch {
      URL.revokeObjectURL(url);
      setLogoWrong(true);
    }
  }

  const done = readable.filter((item): item is Done => item.result?.key === key && key !== "");
  const busy = Boolean(mark) && readable.some((item) => item.result?.key !== key);

  function downloadAll() {
    return saveFiles(done.map((item) => item.result), t.zipName);
  }

  if (items.length === 0) return <FileDrop lang={lang} kind="image" multiple onFiles={add} />;

  return (
    <div className="grid gap-8">
      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_17rem] md:gap-10">
        <div className="grid content-start gap-3">
          <div className="grid min-h-64 place-items-center rounded-xl bg-muted p-4 sm:p-6">
            {sample && first ? (
              <canvas
                ref={canvas}
                role="img"
                aria-label={t.preview(first.file.name)}
                className="h-auto max-h-[26rem] w-auto max-w-full"
              />
            ) : (
              <ImageIcon className="size-8 stroke-[1.5] text-muted-foreground" />
            )}
          </div>
          {!mark && <p className="text-sm text-muted-foreground">{t.empty}</p>}
        </div>
        <div className="grid content-start gap-6">
          <div className="grid gap-3">
            <span id={`${id}-kind`} className="text-sm font-medium">
              {t.mark}
            </span>
            <SegmentedControl
              aria-labelledby={`${id}-kind`}
              value={kind}
              onValueChange={setKind}
              options={[
                { value: "text", label: t.kinds.text },
                { value: "logo", label: t.kinds.logo },
              ]}
            />
            {kind === "text" ? (
              <div className="grid gap-3">
                <Label htmlFor={`${id}-text`} className="sr-only">
                  {t.text}
                </Label>
                <Input
                  id={`${id}-text`}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  placeholder={t.placeholder}
                  autoComplete="off"
                  autoFocus
                />
                <div className="flex items-center gap-3">
                  <span id={`${id}-ink`} className="text-sm">
                    {t.ink}
                  </span>
                  <SegmentedControl
                    aria-labelledby={`${id}-ink`}
                    value={ink}
                    onValueChange={setInk}
                    options={[
                      { value: "white", label: t.inks.white },
                      { value: "black", label: t.inks.black },
                    ]}
                  />
                </div>
              </div>
            ) : (
              <div className="grid gap-2">
                {logo && (
                  <div className="flex min-w-0 items-center gap-3">
                    <img src={logo.url} alt="" className="size-10 shrink-0 rounded-md bg-muted object-contain p-1" />
                    <span className="min-w-0 truncate text-sm" title={logo.file.name}>
                      {logo.file.name}
                    </span>
                  </div>
                )}
                <div>
                  <Button variant="outline" onClick={() => logoInput.current?.click()}>
                    {logo ? t.changeLogo : t.chooseLogo}
                  </Button>
                </div>
                <p className={logoWrong ? "text-sm text-destructive" : "text-sm text-muted-foreground"} role={logoWrong ? "alert" : undefined}>
                  {logoWrong ? t.logoWrong : t.logoHint}
                </p>
                <input
                  ref={logoInput}
                  type="file"
                  accept="image/png,image/webp,image/jpeg,image/svg+xml,.png,.webp,.jpg,.jpeg,.svg"
                  className="hidden"
                  onChange={(event) => {
                    void chooseLogo(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
              </div>
            )}
          </div>
          <div className="grid gap-3">
            <span id={`${id}-position`} className="text-sm font-medium">
              {t.position}
            </span>
            <ToggleGroup
              aria-labelledby={`${id}-position`}
              value={[position]}
              onValueChange={(value) => {
                const [next] = value;
                if (isPosition(next)) setPosition(next);
              }}
              deselectable={false}
              disabled={tiled}
              variant="outline"
              spacing={1}
              className="grid grid-cols-3"
            >
              {positions.map((value) => (
                <ToggleGroupItem key={value} value={value} aria-label={t.positions[value]} className="size-8 min-w-0 p-0">
                  <span className="size-2.5 rounded-[3px] bg-foreground/15 group-aria-pressed/toggle:bg-foreground" />
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Label className="flex w-fit items-center gap-2 font-normal">
              <Checkbox checked={tiled} onCheckedChange={(checked) => setTiled(checked === true)} />
              {t.tiled}
            </Label>
          </div>
          <SliderField id={`${id}-size`} label={t.size} value={scale} min={5} max={60} onChange={setScale} />
          <SliderField
            id={`${id}-opacity`}
            label={t.opacity}
            value={opacity}
            shown={`${opacity} %`}
            min={10}
            max={100}
            onChange={setOpacity}
          />
        </div>
      </div>
      <div className="grid gap-2">
        <div className="flex justify-end">
          <FileDrop lang={lang} kind="image" multiple compact onFiles={add} />
        </div>
        <FileList>
          {items.map((item) => {
            const result = item.result?.key === key && key !== "" ? item.result : undefined;
            return (
              <FileRow
                key={item.id}
                {...thumbnail(item.preview, item.unreadable)}
                name={item.file.name}
                meta={
                  item.unreadable ? (
                    <span className="text-destructive">{t.unreadable}</span>
                  ) : mark && !result ? (
                    t.working
                  ) : result ? (
                    `${result.name} · ${formatBytes(result.blob.size, locale)}`
                  ) : (
                    formatBytes(item.file.size, locale)
                  )
                }
              >
                {result && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`${t.download}: ${result.name}`}
                    onClick={() => saveBlob(result.blob, result.name)}
                  >
                    <DownloadIcon />
                  </Button>
                )}
                <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${item.file.name}`} onClick={() => remove(item)}>
                  <XIcon />
                </Button>
              </FileRow>
            );
          })}
        </FileList>
      </div>
      <div className="grid gap-5">
        <div>
          <Button size="lg" disabled={busy || done.length === 0} onClick={downloadAll}>
            <DownloadIcon />
            {readable.length > 1 ? t.downloadAll : t.download}
          </Button>
        </div>
        {!busy && done.length > 0 && (
          <ContinueWith files={() => done.map(({ result }) => new File([result.blob], result.name, { type: result.blob.type }))} />
        )}
      </div>
    </div>
  );
}
