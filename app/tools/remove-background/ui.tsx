import { DownloadIcon, ImageOffIcon, LoaderCircleIcon, XIcon } from "lucide-react";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { CompareView } from "~/components/compare-view";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { ModelStatus } from "~/components/model-status";
import { ThumbStrip } from "~/components/thumb-strip";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { downloadSize, flatten, openRemover } from "~/lib/background/remover";
import type { Cutout } from "~/lib/background/worker";
import { decodePreview, usePreviews } from "~/lib/codecs/thumbnail";
import { saveBlob } from "~/lib/download";
import { zipFiles } from "~/lib/files";
import { useModel } from "~/lib/model";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Background, exportFormat, outputName } from "./logic";

type Status = "waiting" | "working" | "done" | "unreadable" | "failed";
type Item = { id: string; file: File; preview?: string; status: Status; cutout?: Cutout & { url: string } };
type Done = Item & { cutout: Cutout & { url: string } };

const backgrounds: Background[] = ["transparent", "white", "color"];

function fill(background: Background, color: string) {
  return background === "white" ? "#ffffff" : color;
}

export default function RemoveBackground({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["remove-background"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [background, setBackground] = useState<Background>("transparent");
  const [color, setColor] = useState("#d5e3f3");
  const [selected, setSelected] = useState<string>();
  const [saveFailed, setSaveFailed] = useState(false);
  const [results, setResults] = useState<{ key: string; files: File[] } | null>(null);
  const previews = usePreviews();
  const hasItems = items.length > 0;
  const remover = useModel({ open: openRemover, size: downloadSize, needed: hasItems });
  const { model } = remover;
  const working = items.some((item) => item.status === "working");
  const next = model.state === "ready" && !working ? items.find((item) => item.status === "waiting")?.id : undefined;

  const cut = useEffectEvent(async (itemId: string) => {
    const engine = remover.engine.current;
    const item = items.find((other) => other.id === itemId);
    if (!engine || !item) return;
    update(item.id, { status: "working" });
    const result = await engine.cut(item.file);
    if ("cutout" in result) {
      update(item.id, { status: "done", cutout: { ...result.cutout, url: previews.track(result.cutout.blob) } });
    } else update(item.id, { status: result.problem });
  });

  useEffect(() => {
    if (next) void cut(next);
  }, [next]);

  function revoke(item: Item) {
    previews.release(item.preview);
    previews.release(item.cutout?.url);
  }

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  function add(files: File[]) {
    const added = files.map((file) => ({
      id: crypto.randomUUID(),
      file,
      preview: previews.direct(file),
      status: "waiting" as const,
    }));
    setItems((current) => [...current, ...added]);
    if (added[0]) setSelected(added[0].id);
    for (const item of added) {
      if (item.preview) continue;
      decodePreview(item.file).then(
        (blob) => update(item.id, { preview: previews.track(blob) }),
        () => undefined,
      );
    }
  }

  function remove(item: Item) {
    revoke(item);
    const index = items.findIndex((other) => other.id === item.id);
    const rest = items.filter((other) => other.id !== item.id);
    setItems(rest);
    setSelected(rest[Math.min(index, rest.length - 1)]?.id);
  }

  function cancel() {
    items.forEach(revoke);
    setItems([]);
    setSelected(undefined);
    remover.stop();
  }

  const format = exportFormat(background, "jpeg");

  function exported(item: Done) {
    return background === "transparent" ? Promise.resolve(item.cutout.blob) : flatten(item.cutout.blob, fill(background, color), format);
  }

  async function save(list: Done[]) {
    setSaveFailed(false);
    try {
      if (list.length === 1) {
        saveBlob(await exported(list[0]), outputName(list[0].file.name, format, texts.suffix));
        return;
      }
      const entries = [];
      for (const item of list) {
        const blob = await exported(item);
        entries.push({ name: outputName(item.file.name, format, texts.suffix), data: new Uint8Array(await blob.arrayBuffer()) });
      }
      saveBlob(zipFiles(entries), t.zipName);
    } catch {
      setSaveFailed(true);
    }
  }

  const done = items.filter((item): item is Done => item.status === "done" && item.cutout !== undefined);
  const busy = items.some((item) => item.status === "waiting" || item.status === "working");
  const resultsKey = busy ? "" : [background, format, background === "color" ? color : "", ...done.map((item) => item.id)].join(" ");
  const resultFiles = results?.key === resultsKey ? results.files : null;

  const exportAll = useEffectEvent(async (signal: AbortSignal) => {
    if (done.length === 0) return;
    try {
      const files = await Promise.all(
        done.map(async (item) => {
          const blob = await exported(item);
          return new File([blob], outputName(item.file.name, format, texts.suffix), { type: blob.type });
        }),
      );
      if (!signal.aborted) setResults({ key: resultsKey, files });
    } catch {
      if (!signal.aborted) setResults(null);
    }
  });

  useEffect(() => {
    if (!resultsKey) return;
    const controller = new AbortController();
    const timer = setTimeout(() => exportAll(controller.signal), 200);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [resultsKey]);

  if (!hasItems) {
    return (
      <WorkspaceEmpty className="gap-3">
        <FileDrop lang={lang} kind="image" multiple onFiles={add} />
        <ModelStatus lang={lang} model={model} size={remover.size} onRetry={remover.retry} />
      </WorkspaceEmpty>
    );
  }

  const current = items.find((item) => item.id === selected) ?? items[0];
  const afterSurface = background === "transparent" ? "checkers" : fill(background, color);

  function meta(item: Item) {
    if (item.status === "unreadable") return t.unreadable;
    if (item.status === "failed") return t.failed;
    if (item.status === "waiting") return t.waiting;
    if (item.status === "working" || !item.cutout) return t.working;
    const { width, height, reduced } = item.cutout;
    const dimensions = `${formatNumber(width, locale)} × ${formatNumber(height, locale)} px`;
    return reduced ? `${dimensions} · ${t.reduced}` : dimensions;
  }

  return (
    <Workspace>
      <Canvas aria-label={current.file.name}>
        <CanvasBar title={current.file.name} meta={meta(current)}>
          {current.status === "done" && current.cutout && items.length > 1 && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`${t.download}: ${current.file.name}`}
              onClick={() => save([current as Done])}
            >
              <DownloadIcon />
            </Button>
          )}
          <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${current.file.name}`} onClick={() => remove(current)}>
            <XIcon />
          </Button>
          <FileDrop lang={lang} kind="image" multiple compact onFiles={add} />
        </CanvasBar>

        {model.state !== "ready" && (
          <ModelStatus lang={lang} model={model} size={remover.size} onRetry={remover.retry} onCancel={cancel} />
        )}

        {current.status === "unreadable" || current.status === "failed" ? (
          <CanvasProblem icon={<ImageOffIcon />}>{current.status === "unreadable" ? t.unreadable : t.failed}</CanvasProblem>
        ) : (
          <div className="relative flex flex-1 flex-col">
            <CompareView
              key={current.id}
              before={current.preview}
              after={current.cutout?.url}
              afterSurface={afterSurface}
              beforeLabel={t.before}
              afterLabel={t.after}
              label={t.compare}
            />
            {(current.status === "waiting" || current.status === "working") && (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
                <span className="inline-flex items-center gap-2 rounded-full border bg-card/90 px-3 py-1 text-xs font-medium shadow-sm backdrop-blur-sm">
                  <LoaderCircleIcon aria-hidden className="size-3.5 animate-spin" />
                  {current.status === "working" ? t.working : t.waiting}
                </span>
              </div>
            )}
          </div>
        )}

        {items.length > 1 && (
          <ThumbStrip
            selectedId={current.id}
            onSelect={setSelected}
            items={items.map((item) => ({
              id: item.id,
              name: item.file.name,
              preview: item.cutout?.url ?? item.preview,
              failed: item.status === "unreadable" || item.status === "failed",
              note: item.status === "done" ? "✓" : item.status === "working" || item.status === "waiting" ? "…" : "—",
            }))}
          />
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.background} labelId={`${id}-background`}>
          <SegmentedControl
            aria-labelledby={`${id}-background`}
            value={background}
            onValueChange={(nextBg) => {
              setBackground(nextBg);
              setSaveFailed(false);
            }}
            options={backgrounds.map((value) => ({ value, label: t.backgrounds[value] }))}
          />
          {background === "color" && (
            <div className="flex items-center gap-2.5 pt-1">
              <input
                type="color"
                aria-label={t.pickColor}
                value={color}
                onChange={(event) => setColor(event.target.value)}
                className="h-9 w-12 cursor-pointer rounded-lg border border-input bg-card p-1 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 [&::-moz-color-swatch]:rounded-[5px] [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-[5px] [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
              />
              <span className="font-mono text-xs text-muted-foreground uppercase">{color}</span>
            </div>
          )}
        </PanelGroup>

        <PanelResult>
          <p aria-live="polite" className="text-sm text-pretty text-muted-foreground">
            {saveFailed ? <span className="text-destructive">{t.saveFailed}</span> : t.formats[background]}
          </p>
          <Button size="lg" className="w-full" disabled={busy || done.length === 0} onClick={() => save(done)}>
            <DownloadIcon />
            {done.length > 1 ? t.downloadAll : t.download}
          </Button>
          {resultFiles && <ContinueWith className="w-full justify-center" files={() => resultFiles} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
