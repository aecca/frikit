import { cn } from "cn";
import { DownloadIcon, FileCodeIcon, FileImageIcon } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { Button } from "~/components/ui/button";
import { Slider } from "~/components/ui/slider";
import { thumbnail, usePreviews } from "~/lib/codecs/thumbnail";
import { saveBlob } from "~/lib/download";
import { isKind } from "~/lib/file-kinds";
import { formatBytes, zipFiles } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { appleSize, appSizes, encodeIco, icoSizes, isSquare, isSvg, linkTags, manifest, smallest } from "./logic";
import { createMaker, MakeError, type Maker, type MakeProblem, rasterizeSvg } from "./maker";

type Loaded = { id: string; file: File; preview?: string; svg?: string; size?: Size; problem?: MakeProblem };
type Icons = { id: string; ico: Uint8Array<ArrayBuffer>; pngs: Record<number, Uint8Array<ArrayBuffer>> };
type Apple = { key: string; id: string; png: Uint8Array<ArrayBuffer> };
type Output = { name: string; data: Uint8Array<ArrayBuffer>; type: string; meta: string; icon: "image" | "code" };

const texts = {
  es: {
    hint: "PNG, JPG, WebP o SVG. Mejor si es cuadrada y de 512 px o más.",
    notImage: "Ese archivo no es una imagen. Usa un PNG, JPG, WebP o SVG.",
    unreadable: "No se pudo abrir esta imagen.",
    failed: "No se pudieron crear los íconos. Vuelve a intentarlo.",
    working: "Creando los íconos…",
    vector: "Vectorial",
    small: (size: string) => `Tu imagen mide ${size} px. Con 512 px o más, los íconos grandes se verán más nítidos.`,
    notSquare: "Tu imagen no es cuadrada: la centramos sobre un fondo transparente.",
    preview: "Así se verá, a tamaño real",
    iphone: "iPhone",
    apple: "Ícono para iPhone y iPad",
    background: "Fondo",
    padding: "Margen",
    download: "Descargar todo",
    downloadOne: "Descargar",
    uses: {
      ico: "Pestañas del navegador",
      svg: "Navegadores modernos",
      apple: "iPhone y iPad",
      app: "Android y apps instaladas",
      manifest: "Lista de íconos para Android",
    },
    icoSizes: "16, 32 y 48 px",
    paste: "Pega estas líneas en el <head> de tu sitio y sube los archivos a la raíz:",
  },
  pt: {
    hint: "PNG, JPG, WebP ou SVG. De preferência quadrada e com 512 px ou mais.",
    notImage: "Esse arquivo não é uma imagem. Use um PNG, JPG, WebP ou SVG.",
    unreadable: "Não foi possível abrir esta imagem.",
    failed: "Não foi possível criar os ícones. Tente de novo.",
    working: "Criando os ícones…",
    vector: "Vetorial",
    small: (size: string) => `Sua imagem tem ${size} px. Com 512 px ou mais, os ícones grandes ficam mais nítidos.`,
    notSquare: "Sua imagem não é quadrada: ela foi centralizada sobre um fundo transparente.",
    preview: "Assim vai ficar, em tamanho real",
    iphone: "iPhone",
    apple: "Ícone para iPhone e iPad",
    background: "Fundo",
    padding: "Margem",
    download: "Baixar tudo",
    downloadOne: "Baixar",
    uses: {
      ico: "Abas do navegador",
      svg: "Navegadores modernos",
      apple: "iPhone e iPad",
      app: "Android e apps instalados",
      manifest: "Lista de ícones para Android",
    },
    icoSizes: "16, 32 e 48 px",
    paste: "Cole estas linhas no <head> do seu site e envie os arquivos para a raiz:",
  },
  en: {
    hint: "PNG, JPG, WebP or SVG. Best if it's square and 512 px or larger.",
    notImage: "That file is not an image. Use a PNG, JPG, WebP or SVG.",
    unreadable: "This image couldn't be opened.",
    failed: "The icons couldn't be made. Try again.",
    working: "Making the icons…",
    vector: "Vector",
    small: (size: string) => `Your image is ${size} px. At 512 px or larger, the big icons will look sharper.`,
    notSquare: "Your image isn't square, so it's centered on a transparent background.",
    preview: "How it will look, at real size",
    iphone: "iPhone",
    apple: "Icon for iPhone and iPad",
    background: "Background",
    padding: "Padding",
    download: "Download all",
    downloadOne: "Download",
    uses: {
      ico: "Browser tabs",
      svg: "Modern browsers",
      apple: "iPhone and iPad",
      app: "Android and installed apps",
      manifest: "Icon list for Android",
    },
    icoSizes: "16, 32 and 48 px",
    paste: "Paste these lines into your site's <head> and put the files at its root:",
  },
};

const encoder = new TextEncoder();

function lazyMaker() {
  let maker: Maker | undefined;
  return {
    get: () => (maker ??= createMaker()),
    close: () => {
      maker?.close();
      maker = undefined;
    },
  };
}

function usePngUrl(data: Uint8Array<ArrayBuffer> | undefined) {
  const blob = useMemo(() => (data ? new Blob([data], { type: "image/png" }) : null), [data]);
  return useObjectUrl(blob) ?? undefined;
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input
        type="color"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="size-7 cursor-pointer appearance-none rounded-md border border-input bg-card p-0.5 [&::-moz-color-swatch]:rounded-[3px] [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-[3px] [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
      />
      {label}
    </label>
  );
}

function Preview({ src, size, label }: { src?: string; size: number; label: string }) {
  return (
    <figure className="grid justify-items-center gap-2">
      {src ? (
        <img
          src={src}
          alt=""
          width={size}
          height={size}
          className={cn(size < 64 ? "[image-rendering:pixelated]" : "rounded-[22.5%]")}
        />
      ) : (
        <span style={{ width: size, height: size }} className={cn("bg-background/60", size < 64 ? "rounded-sm" : "rounded-[22.5%]")} />
      )}
      <figcaption className="text-[13px] whitespace-nowrap text-muted-foreground tabular-nums">{label}</figcaption>
    </figure>
  );
}

export default function FaviconGenerator({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const [maker] = useState(lazyMaker);
  const [loaded, setLoaded] = useState<Loaded>();
  const [icons, setIcons] = useState<Icons>();
  const [apple, setApple] = useState<Apple>();
  const [wrong, setWrong] = useState(false);
  const [background, setBackground] = useState("#ffffff");
  const [padding, setPadding] = useState(10);
  const latest = useRef<string>(undefined);
  const previews = usePreviews();
  const ready = loaded?.size && !loaded.problem ? loaded : undefined;
  const appleKey = ready ? `${ready.id}:${padding}:${background}` : undefined;

  useEffect(() => () => maker.close(), [maker]);

  useEffect(() => {
    if (!ready || !appleKey) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      maker
        .get()
        .render(appleSize, padding / 100, background)
        .then(
          (png) => {
            if (!cancelled) setApple({ key: appleKey, id: ready.id, png });
          },
          () => {
            if (!cancelled) fail(ready.id, "failed");
          },
        );
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [appleKey]);

  function fail(itemId: string, problem: MakeProblem) {
    setLoaded((current) => (current?.id === itemId ? { ...current, problem } : current));
  }

  async function make(next: Loaded) {
    try {
      const svg = isSvg(next.file) ? await next.file.text() : undefined;
      const size = await maker.get().load(svg ? await rasterizeSvg(svg, 1024) : next.file);
      if (latest.current !== next.id) return;
      setLoaded((current) => (current?.id === next.id ? { ...current, svg, size } : current));
      const sizes = [...icoSizes, ...appSizes];
      const rendered = await Promise.all(sizes.map((size) => maker.get().render(size, 0, null)));
      if (latest.current !== next.id) return;
      const pngs = Object.fromEntries(sizes.map((size, index) => [size, rendered[index]]));
      setIcons({ id: next.id, pngs, ico: encodeIco(icoSizes.map((size) => ({ size, png: pngs[size] }))) });
    } catch (error) {
      fail(next.id, error instanceof MakeError ? error.problem : "failed");
    }
  }

  function choose(files: File[]) {
    const [file] = files;
    if (!file) return;
    if (!isSvg(file) && !isKind(file, "image")) {
      setWrong(true);
      return;
    }
    previews.release(loaded?.preview);
    const next = { id: crypto.randomUUID(), file, preview: previews.direct(file) };
    latest.current = next.id;
    setWrong(false);
    setLoaded(next);
    void make(next);
  }

  const current = icons && icons.id === loaded?.id ? icons : undefined;
  const shownApple = apple && apple.id === loaded?.id ? apple : undefined;
  const freshApple = shownApple?.key === appleKey ? shownApple : undefined;
  const url16 = usePngUrl(current?.pngs[16]);
  const url32 = usePngUrl(current?.pngs[32]);
  const url180 = usePngUrl(shownApple?.png);
  const url192 = usePngUrl(loaded && !loaded.preview ? current?.pngs[192] : undefined);
  const source = loaded?.problem ? undefined : (loaded?.preview ?? url192);

  const outputs: Output[] =
    loaded && current && freshApple
      ? [
          {
            name: "favicon.ico",
            data: current.ico,
            type: "image/x-icon",
            meta: `${t.uses.ico} · ${t.icoSizes}`,
            icon: "image",
          },
          ...(loaded.svg
            ? [
                {
                  name: "icon.svg",
                  data: encoder.encode(loaded.svg),
                  type: "image/svg+xml",
                  meta: `${t.uses.svg} · ${t.vector}`,
                  icon: "code" as const,
                },
              ]
            : []),
          {
            name: "apple-touch-icon.png",
            data: freshApple.png,
            type: "image/png",
            meta: `${t.uses.apple} · ${appleSize} px`,
            icon: "image",
          },
          ...appSizes.map((size) => ({
            name: `icon-${size}.png`,
            data: current.pngs[size],
            type: "image/png",
            meta: `${t.uses.app} · ${size} px`,
            icon: "image" as const,
          })),
          {
            name: "manifest.webmanifest",
            data: encoder.encode(manifest),
            type: "application/manifest+json",
            meta: t.uses.manifest,
            icon: "code",
          },
        ]
      : [];

  const wrongNote = wrong && (
    <p role="alert" className="text-sm text-destructive">
      {t.notImage}
    </p>
  );

  if (!loaded) {
    return (
      <div className="grid gap-3">
        <FileDrop lang={lang} kind="any" onFiles={choose} />
        {wrongNote || <p className="text-sm text-muted-foreground">{t.hint}</p>}
      </div>
    );
  }

  const size = loaded.size;
  const notes = [
    size && !loaded.svg && Math.max(size.width, size.height) < smallest
      ? t.small(`${size.width} × ${size.height}`)
      : undefined,
    size && !isSquare(size) ? t.notSquare : undefined,
  ].filter((note) => note !== undefined);

  return (
    <div className="grid gap-8">
      <div className="grid gap-3">
        <FileList>
          <FileRow
            icon={
              source ? (
                <img src={source} alt="" className="size-11 rounded-md bg-muted object-contain" />
              ) : (
                thumbnail(undefined, Boolean(loaded.problem)).icon
              )
            }
            name={loaded.file.name}
            meta={
              loaded.problem ? (
                <span className="text-destructive">{t[loaded.problem]}</span>
              ) : !size || outputs.length === 0 ? (
                t.working
              ) : loaded.svg ? (
                `${t.vector} · ${formatBytes(loaded.file.size, locale)}`
              ) : (
                `${size.width} × ${size.height} px · ${formatBytes(loaded.file.size, locale)}`
              )
            }
          >
            <FileDrop lang={lang} kind="any" compact onFiles={choose} />
          </FileRow>
        </FileList>
        {wrongNote}
        {notes.map((note) => (
          <p key={note} className="text-sm text-muted-foreground">
            {note}
          </p>
        ))}
      </div>
      {!loaded.problem && (
        <>
          <div className="grid gap-8 md:grid-cols-2 md:gap-10">
            <div className="grid content-start gap-6">
              <div className="grid gap-3">
                <span className="text-sm font-medium">{t.preview}</span>
                <div className="flex flex-wrap items-end gap-x-6 gap-y-4 rounded-xl bg-muted p-5 sm:gap-x-8 sm:p-6">
                  <Preview src={url16} size={16} label="16 px" />
                  <Preview src={url32} size={32} label="32 px" />
                  <Preview src={url180} size={appleSize} label={`${appleSize} px · ${t.iphone}`} />
                </div>
              </div>
              <div role="group" aria-labelledby={`${id}-apple`} className="grid gap-4">
                <span id={`${id}-apple`} className="text-sm font-medium">
                  {t.apple}
                </span>
                <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
                  <ColorField label={t.background} value={background} onChange={setBackground} />
                  <div className="grid w-full max-w-56 gap-2">
                    <div className="flex items-center justify-between text-sm">
                      <span id={`${id}-padding`}>{t.padding}</span>
                      <span className="text-muted-foreground tabular-nums">{padding} %</span>
                    </div>
                    <Slider
                      aria-labelledby={`${id}-padding`}
                      min={0}
                      max={25}
                      step={1}
                      value={[padding]}
                      onValueChange={(value) => setPadding(Array.isArray(value) ? value[0] : value)}
                      className="flex h-6 items-center"
                    />
                  </div>
                </div>
              </div>
            </div>
            <div className="grid content-start gap-4">
              <div>
                <Button
                  size="lg"
                  disabled={outputs.length === 0}
                  onClick={() => saveBlob(zipFiles(outputs.map(({ name, data }) => ({ name, data }))), "favicon.zip")}
                >
                  <DownloadIcon />
                  {t.download}
                </Button>
              </div>
              {outputs.length > 0 && (
                <FileList>
                  {outputs.map((output) => (
                    <FileRow
                      key={output.name}
                      icon={output.icon === "code" ? <FileCodeIcon /> : <FileImageIcon />}
                      name={output.name}
                      meta={`${output.meta} · ${formatBytes(output.data.length, locale)}`}
                    >
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`${t.downloadOne}: ${output.name}`}
                        onClick={() => saveBlob(new Blob([output.data], { type: output.type }), output.name)}
                      >
                        <DownloadIcon />
                      </Button>
                    </FileRow>
                  ))}
                </FileList>
              )}
            </div>
          </div>
          <div className="grid gap-3">
            <p className="text-sm font-medium">{t.paste}</p>
            <pre className="overflow-x-auto rounded-lg bg-muted px-4 py-3 font-mono text-[13px] leading-relaxed">
              {linkTags(Boolean(loaded.svg))}
            </pre>
            <div>
              <CopyButton lang={lang} value={linkTags(Boolean(loaded.svg))} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
