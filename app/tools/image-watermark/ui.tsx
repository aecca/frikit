import { DownloadIcon, ImageOffIcon, LoaderCircleIcon, XIcon } from "lucide-react";
import { type CSSProperties, useEffect, useEffectEvent, useId, useMemo, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { ThumbStrip } from "~/components/thumb-strip";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Slider } from "~/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { usePreviews } from "~/lib/codecs/thumbnail";
import { saveFiles } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { type ImageFormat, imageFormats } from "~/lib/image";
import { mapLimit } from "~/lib/limit";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { isPosition, type Kind, outputFormat, outputName, type Position, positions, rotationWhenTiled } from "./logic";
import { drawPicture, type Ink, type Look, loadFont, loadLogo, type Mark, previewImage, textMark, watermark } from "./render";

type Result = { key: string; blob: Blob; name: string; format: ImageFormat };
type Item = { id: string; file: File; preview?: string; size?: Size; result?: Result; unreadable?: boolean };
type Done = Item & { result: Result };
type Logo = { id: string; file: File; url: string; image: CanvasImageSource; width: number; height: number };
type Sample = { bitmap: ImageBitmap; size: Size };
type Words = { kind: Kind; text: string; ink: Ink };
type Style = { position: Position; tiled: boolean; scale: number; opacity: number; rotation: number };

const logoTypes = "image/png,image/webp,image/jpeg,image/svg+xml,.png,.webp,.jpg,.jpeg,.svg";

function release(source: CanvasImageSource) {
  if (source instanceof ImageBitmap) source.close();
}

export default function ImageWatermark({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["image-watermark"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const [items, setItems] = useState<Item[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [words, setWords] = useState<Words>({ kind: "text", text: "", ink: "white" });
  const [logo, setLogo] = useState<Logo>();
  const [logoWrong, setLogoWrong] = useState(false);
  const [style, setStyle] = useState<Style>({ position: "bottom-right", tiled: false, scale: 25, opacity: 60, rotation: 0 });
  const [fontReady, setFontReady] = useState(false);
  const previews = usePreviews();

  const mark = useMemo<Mark | undefined>(() => {
    if (words.kind === "logo") return logo && { kind: "logo", image: logo.image, width: logo.width, height: logo.height };
    return fontReady ? textMark(words.text, words.ink) : undefined;
  }, [words, logo, fontReady]);
  const look = useMemo<Look>(() => ({ ...style, scale: style.scale / 100, opacity: style.opacity / 100 }), [style]);
  const key = mark
    ? [mark.kind === "text" ? `text:${mark.text}:${mark.ink}` : `logo:${logo?.id}`, ...Object.values(style)].join("|")
    : "";

  useEffect(() => {
    if (!logo) return;
    return () => {
      URL.revokeObjectURL(logo.url);
      release(logo.image);
    };
  }, [logo]);

  const stamp = useEffectEvent(async (signal: AbortSignal) => {
    if (!mark) return;
    const pending = items.filter((item) => !item.unreadable && item.result?.key !== key);
    await mapLimit(pending, 1, async (item) => {
      signal.throwIfAborted();
      try {
        const made = await watermark(item.file, mark, look, outputFormat(item.file.type, item.file.name));
        signal.throwIfAborted();
        const name = outputName(item.file.name, made.format, t.suffix);
        update(item.id, { result: { key, name, ...made }, preview: item.preview ?? previews.track(made.blob) });
      } catch (error) {
        if (signal.aborted) throw error;
        update(item.id, { unreadable: true });
      }
    }).catch(() => undefined);
  });

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timer = setTimeout(() => stamp(controller.signal), 300);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, items.length]);

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  function add(files: File[]) {
    if (!fontReady) void loadFont().then(() => setFontReady(true));
    const added = files.map((file) => ({ id: crypto.randomUUID(), file, preview: previews.direct(file) }));
    setItems((current) => [...current, ...added]);
    setSelectedId(added[0]?.id ?? null);
  }

  function remove(item: Item) {
    previews.release(item.preview);
    const index = items.findIndex((other) => other.id === item.id);
    const rest = items.filter((other) => other.id !== item.id);
    setItems(rest);
    setSelectedId(rest[Math.min(index, rest.length - 1)]?.id ?? null);
  }

  async function chooseLogo(file: File) {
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

  function changeStyle(patch: Partial<Style>) {
    setStyle((current) => ({ ...current, ...patch }));
  }

  const readable = items.filter((item) => !item.unreadable);
  const done = readable.filter((item): item is Done => key !== "" && item.result?.key === key);
  const busy = Boolean(mark) && readable.some((item) => item.result?.key !== key);
  const selected = items.find((item) => item.id === selectedId) ?? items[0];

  function note(item: Item) {
    if (item.unreadable) return "—";
    if (!mark) return undefined;
    return item.result?.key === key ? formatBytes(item.result.blob.size, locale) : "…";
  }

  function meta(item: Item) {
    const bytes = formatBytes(item.file.size, locale);
    if (!item.size) return bytes;
    return `${formatNumber(item.size.width, locale)} × ${formatNumber(item.size.height, locale)} px · ${bytes}`;
  }

  if (!selected) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="image" multiple onFiles={add} />
      </WorkspaceEmpty>
    );
  }

  return (
    <Workspace>
      <Canvas aria-label={selected.file.name}>
        <CanvasBar title={selected.file.name} meta={meta(selected)}>
          <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${selected.file.name}`} onClick={() => remove(selected)}>
            <XIcon />
          </Button>
          <FileDrop lang={lang} kind="image" multiple compact onFiles={add} />
        </CanvasBar>
        {selected.unreadable ? (
          <CanvasProblem icon={<ImageOffIcon />}>{t.unreadable}</CanvasProblem>
        ) : (
          <Preview
            key={selected.id}
            item={selected}
            mark={mark}
            look={look}
            onRead={(size) => update(selected.id, size ? { size } : { unreadable: true })}
          />
        )}
        {items.length > 1 && (
          <ThumbStrip
            items={items.map((item) => ({ id: item.id, name: item.file.name, preview: item.preview, failed: item.unreadable, note: note(item) }))}
            selectedId={selected.id}
            onSelect={setSelectedId}
          />
        )}
      </Canvas>
      <Panel aria-label={texts.name}>
        <MarkGroup
          words={words}
          onWords={(patch) => setWords((current) => ({ ...current, ...patch }))}
          logo={logo}
          logoWrong={logoWrong}
          onLogo={chooseLogo}
        />
        <Placement style={style} onChange={changeStyle} />
        <SliderGroup label={t.size} value={style.scale} shown={`${style.scale} %`} min={5} max={60} onChange={(scale) => changeStyle({ scale })} />
        <SliderGroup
          label={t.opacity}
          value={style.opacity}
          shown={`${style.opacity} %`}
          min={10}
          max={100}
          onChange={(opacity) => changeStyle({ opacity })}
        />
        <SliderGroup
          label={t.rotation}
          value={style.rotation}
          shown={`${formatNumber(style.rotation, locale)}°`}
          min={-90}
          max={90}
          onChange={(rotation) => changeStyle({ rotation })}
        />
        <PanelResult>
          <div aria-live="polite" className="grid min-h-11 content-center">
            <Outcome marked={Boolean(mark)} busy={busy} done={done} locale={locale} />
          </div>
          <Button size="lg" className="w-full" disabled={busy || done.length === 0} onClick={() => saveFiles(done.map((item) => item.result), t.zipName)}>
            <DownloadIcon />
            {done.length > 1 ? t.downloadAll : t.download}
          </Button>
          {!busy && done.length > 0 && (
            <ContinueWith
              className="w-full justify-center"
              files={() => done.map(({ result }) => new File([result.blob], result.name, { type: result.blob.type }))}
            />
          )}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function Preview({ item, mark, look, onRead }: { item: Item; mark?: Mark; look: Look; onRead: (size: Size | null) => void }) {
  const t = useMessages().tools["image-watermark"].ui;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [sample, setSample] = useState<Sample>();
  const read = useEffectEvent(onRead);

  useEffect(() => {
    let active = true;
    let made: ImageBitmap | undefined;
    previewImage(item.file).then(
      (next) => {
        if (!active) {
          next.bitmap.close();
          return;
        }
        made = next.bitmap;
        setSample(next);
        read(next.source);
      },
      () => {
        if (active) read(null);
      },
    );
    return () => {
      active = false;
      made?.close();
    };
  }, [item.file]);

  useEffect(() => {
    if (sample && canvas.current) drawPicture(canvas.current, sample.bitmap, sample.size, mark, look);
  }, [sample, mark, look]);

  const ratio = sample ? sample.size.width / sample.size.height : 4 / 3;
  return (
    <div
      className="relative grid min-h-[min(55dvh,26rem)] flex-1 place-items-center [container-type:size] @max-2xl/main:aspect-(--ratio) @max-2xl/main:max-h-[65dvh] @max-2xl/main:min-h-0 @max-2xl/main:flex-none"
      style={{ "--ratio": ratio } as CSSProperties}
    >
      {sample ? (
        <canvas
          ref={canvas}
          role="img"
          aria-label={t.preview(item.file.name)}
          className="rounded-md shadow-[0_1px_3px_oklch(0_0_0/12%)]"
          style={{ width: `min(100cqw, 100cqh * ${ratio})`, aspectRatio: ratio }}
        />
      ) : (
        <div aria-hidden className="size-full animate-pulse rounded-md bg-muted" />
      )}
    </div>
  );
}

function MarkGroup({
  words,
  onWords,
  logo,
  logoWrong,
  onLogo,
}: {
  words: Words;
  onWords: (patch: Partial<Words>) => void;
  logo?: Logo;
  logoWrong: boolean;
  onLogo: (file: File) => void;
}) {
  const t = useMessages().tools["image-watermark"].ui;
  const id = useId();
  return (
    <PanelGroup label={t.mark} labelId={`${id}-kind`}>
      <SegmentedControl
        aria-labelledby={`${id}-kind`}
        value={words.kind}
        onValueChange={(kind) => onWords({ kind })}
        options={[
          { value: "text", label: t.kinds.text },
          { value: "logo", label: t.kinds.logo },
        ]}
      />
      {words.kind === "text" ? (
        <>
          <Input
            aria-label={t.text}
            value={words.text}
            onChange={(event) => onWords({ text: event.target.value })}
            placeholder={t.placeholder}
            autoComplete="off"
            autoFocus
          />
          <div className="flex items-center justify-between gap-3">
            <span id={`${id}-ink`} className="text-sm text-muted-foreground">
              {t.ink}
            </span>
            <SegmentedControl
              aria-labelledby={`${id}-ink`}
              value={words.ink}
              onValueChange={(ink) => onWords({ ink })}
              options={[
                { value: "white", label: t.inks.white },
                { value: "black", label: t.inks.black },
              ]}
            />
          </div>
        </>
      ) : (
        <LogoPicker logo={logo} wrong={logoWrong} onChoose={onLogo} />
      )}
    </PanelGroup>
  );
}

function LogoPicker({ logo, wrong, onChoose }: { logo?: Logo; wrong: boolean; onChoose: (file: File) => void }) {
  const t = useMessages().tools["image-watermark"].ui;
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <div className="flex min-w-0 items-center gap-3">
        {logo && (
          <>
            <img src={logo.url} alt="" className="size-9 shrink-0 rounded-md bg-muted object-contain p-1" />
            <span className="min-w-0 flex-1 truncate text-sm" title={logo.file.name}>
              {logo.file.name}
            </span>
          </>
        )}
        <Button variant="outline" onClick={() => input.current?.click()}>
          {logo ? t.changeLogo : t.chooseLogo}
        </Button>
      </div>
      {wrong && (
        <p role="alert" className="text-sm text-destructive">
          {t.logoWrong}
        </p>
      )}
      <input
        ref={input}
        type="file"
        accept={logoTypes}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onChoose(file);
          event.target.value = "";
        }}
      />
    </>
  );
}

function Placement({ style, onChange }: { style: Style; onChange: (patch: Partial<Style>) => void }) {
  const t = useMessages().tools["image-watermark"].ui;
  const id = useId();
  return (
    <PanelGroup label={t.position} labelId={id}>
      <div className="flex items-center gap-4">
        <ToggleGroup
          aria-labelledby={id}
          value={[style.position]}
          onValueChange={(value) => {
            const [next] = value;
            if (isPosition(next)) onChange({ position: next });
          }}
          deselectable={false}
          disabled={style.tiled}
          variant="outline"
          spacing={1}
          className="grid shrink-0 grid-cols-3"
        >
          {positions.map((value) => (
            <ToggleGroupItem key={value} value={value} aria-label={t.positions[value]} className="size-8 min-w-0 p-0">
              <span className="size-2.5 rounded-[3px] bg-foreground/15 group-aria-pressed/toggle:bg-foreground" />
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Label className="flex items-center gap-2 font-normal">
          <Checkbox
            checked={style.tiled}
            onCheckedChange={(checked) => {
              const tiled = checked === true;
              onChange({ tiled, rotation: rotationWhenTiled(tiled, style.rotation) });
            }}
          />
          {t.tiled}
        </Label>
      </div>
    </PanelGroup>
  );
}

function SliderGroup({
  label,
  value,
  shown,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  shown: string;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <PanelGroup label={label} labelId={id} value={shown}>
      <Slider
        aria-labelledby={id}
        min={min}
        max={max}
        step={1}
        value={[value]}
        onValueChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
        className="flex h-6 items-center"
      />
    </PanelGroup>
  );
}

function Outcome({ marked, busy, done, locale }: { marked: boolean; busy: boolean; done: Done[]; locale: string }) {
  const t = useMessages().tools["image-watermark"].ui;
  if (!marked) return <p className="text-sm text-pretty text-muted-foreground">{t.empty}</p>;
  if (busy) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircleIcon aria-hidden className="size-4 animate-spin" />
        {t.working}
      </p>
    );
  }
  if (done.length === 0) return null;
  const bytes = formatBytes(
    done.reduce((sum, item) => sum + item.result.blob.size, 0),
    locale,
  );
  const what = done.length === 1 ? imageFormats[done[0].result.format].label : t.count(done.length);
  return (
    <p className="text-[15px] font-medium tabular-nums">
      {what} · {bytes}
    </p>
  );
}
