import { cn } from "cn";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { DownloadIcon, FileCodeIcon, FileImageIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Slider } from "~/components/ui/slider";
import { WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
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

type Texts = Messages["tools"]["favicon-generator"]["ui"];

const encoder = new TextEncoder();

function appleKeyOf(id: string, padding: number, background: string) {
  return `${id}:${padding}:${background}`;
}

function outputsOf(t: Texts, svg: string | undefined, icons: Icons, apple: Apple): Output[] {
  return [
    { name: "favicon.ico", data: icons.ico, type: "image/x-icon", meta: `${t.uses.ico} · ${t.icoSizes}`, icon: "image" },
    ...(svg
      ? [
          {
            name: "icon.svg",
            data: encoder.encode(svg),
            type: "image/svg+xml",
            meta: `${t.uses.svg} · ${t.vector}`,
            icon: "code" as const,
          },
        ]
      : []),
    {
      name: "apple-touch-icon.png",
      data: apple.png,
      type: "image/png",
      meta: `${t.uses.apple} · ${appleSize} px`,
      icon: "image",
    },
    ...appSizes.map((size) => ({
      name: `icon-${size}.png`,
      data: icons.pngs[size],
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
  ];
}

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
        <span style={{ width: size, height: size }} className={cn("animate-pulse bg-muted motion-reduce:animate-none", size < 64 ? "rounded-sm" : "rounded-[22.5%]")} />
      )}
      <figcaption className="text-[13px] whitespace-nowrap text-muted-foreground tabular-nums">{label}</figcaption>
    </figure>
  );
}

function notesOf(t: Texts, loaded: Loaded) {
  const size = loaded.size;
  return [
    size && !loaded.svg && Math.max(size.width, size.height) < smallest
      ? t.small(`${size.width} × ${size.height}`)
      : undefined,
    size && !isSquare(size) ? t.notSquare : undefined,
  ].filter((note) => note !== undefined);
}

function useOutputs(t: Texts, loaded?: Loaded, icons?: Icons, apple?: Apple, appleKey?: string) {
  const current = icons && icons.id === loaded?.id ? icons : undefined;
  const shownApple = apple && apple.id === loaded?.id ? apple : undefined;
  const freshApple = shownApple?.key === appleKey ? shownApple : undefined;
  const url16 = usePngUrl(current?.pngs[16]);
  const url32 = usePngUrl(current?.pngs[32]);
  const url180 = usePngUrl(shownApple?.png);
  const url192 = usePngUrl(loaded && !loaded.preview ? current?.pngs[192] : undefined);
  const outputs = loaded && current && freshApple ? outputsOf(t, loaded.svg, current, freshApple) : [];
  return { url16, url32, url180, url192, outputs };
}

function SourceRow({
  lang,
  locale,
  loaded,
  url192,
  ready,
  onFiles,
}: {
  lang: Lang;
  locale: string;
  loaded: Loaded;
  url192?: string;
  ready: boolean;
  onFiles: (files: File[]) => void;
}) {
  const t = useMessages().tools["favicon-generator"].ui;
  const size = loaded.size;
  const source = loaded.problem ? undefined : (loaded.preview ?? url192);
  return (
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
          ) : !size || !ready ? (
            t.working
          ) : loaded.svg ? (
            `${t.vector} · ${formatBytes(loaded.file.size, locale)}`
          ) : (
            `${size.width} × ${size.height} px · ${formatBytes(loaded.file.size, locale)}`
          )
        }
      >
        <FileDrop lang={lang} kind="any" compact onFiles={onFiles} />
      </FileRow>
    </FileList>
  );
}

export default function FaviconGenerator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["favicon-generator"].ui;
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
  const readyId = loaded?.size && !loaded.problem ? loaded.id : undefined;
  const appleKey = readyId ? appleKeyOf(readyId, padding, background) : undefined;

  useEffect(() => () => maker.close(), [maker]);

  useEffect(() => {
    if (!readyId) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      maker
        .get()
        .render(appleSize, padding / 100, background)
        .then((png) => {
          if (!cancelled) setApple({ key: appleKeyOf(readyId, padding, background), id: readyId, png });
        })
        .catch(() => {
          if (!cancelled) setLoaded((current) => (current?.id === readyId ? { ...current, problem: "failed" } : current));
        });
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [maker, readyId, padding, background]);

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

  const { url16, url32, url180, url192, outputs } = useOutputs(t, loaded, icons, apple, appleKey);

  const wrongNote = wrong && (
    <p role="alert" className="text-sm text-destructive">
      {t.notImage}
    </p>
  );

  if (!loaded) {
    return (
      <WorkspaceEmpty className="gap-3">
        <FileDrop lang={lang} kind="any" onFiles={choose} />
        {wrongNote || <p className="text-sm text-muted-foreground">{t.hint}</p>}
      </WorkspaceEmpty>
    );
  }

  const notes = notesOf(t, loaded);
  const creating = icons?.id !== loaded.id || apple?.id !== loaded.id;
  const metaText = loaded.problem
    ? t[loaded.problem]
    : !loaded.size || outputs.length === 0
      ? t.working
      : loaded.svg
        ? `${t.vector} · ${formatBytes(loaded.file.size, locale)}`
        : `${loaded.size.width} × ${loaded.size.height} px · ${formatBytes(loaded.file.size, locale)}`;

  return (
    <Workspace>
      <Canvas aria-label={loaded.file.name}>
        <CanvasBar title={loaded.file.name} meta={metaText}>
          <FileDrop lang={lang} kind="any" compact onFiles={choose} />
        </CanvasBar>
        {wrongNote}
        {notes.map((note) => (
          <p key={note} className="text-sm text-muted-foreground">
            {note}
          </p>
        ))}
        {loaded.problem ? (
          <CanvasProblem icon={<FileImageIcon />}>{t[loaded.problem]}</CanvasProblem>
        ) : (
          <div className="grid content-start gap-5">
            <div className="flex flex-wrap items-end gap-x-8 gap-y-4 rounded-xl border bg-card p-5 sm:p-6">
              <Preview src={url16} size={16} label="16 px" />
              <Preview src={url32} size={32} label="32 px" />
              <Preview src={url180} size={appleSize} label={`${appleSize} px · ${t.iphone}`} />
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
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">{t.paste}</p>
                <CopyButton value={linkTags(Boolean(loaded.svg))} />
              </div>
              <pre className="overflow-x-auto rounded-lg border bg-card px-4 py-3 font-mono text-xs leading-relaxed">
                {linkTags(Boolean(loaded.svg))}
              </pre>
            </div>
          </div>
        )}
      </Canvas>
      {!loaded.problem && (
        <Panel aria-label={t.apple}>
          <PanelGroup label={t.apple} labelId={`${id}-apple`}>
            <ColorField label={t.background} value={background} onChange={setBackground} />
          </PanelGroup>
          <PanelGroup label={t.padding} labelId={`${id}-padding`} value={`${padding} %`}>
            <Slider
              aria-labelledby={`${id}-padding`}
              min={0}
              max={25}
              step={1}
              value={[padding]}
              onValueChange={(value) => setPadding(Array.isArray(value) ? value[0] : value)}
              className="flex h-6 items-center"
            />
          </PanelGroup>
          <PanelResult>
            {creating ? (
              <WorkingButton className="w-full" label={t.working} />
            ) : (
              <MainButton
                size="lg"
                className="w-full"
                disabled={outputs.length === 0}
                onClick={() => saveBlob(zipFiles(outputs.map(({ name, data }) => ({ name, data }))), "favicon.zip")}
              >
                <DownloadIcon />
                {t.download}
              </MainButton>
            )}
          </PanelResult>
        </Panel>
      )}
    </Workspace>
  );
}
