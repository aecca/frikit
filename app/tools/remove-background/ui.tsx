import { useEffect, useEffectEvent, useId, useState } from "react";
import { CompareView } from "~/components/compare-view";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, ImageOffIcon, LoaderCircleIcon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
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
import { mapLimit } from "~/lib/limit";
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

function isDone(item: Item): item is Done {
  return item.status === "done" && item.cutout !== undefined;
}

function isPending(item: Item) {
  return item.status === "waiting" || item.status === "working";
}

function isBroken(item: Item) {
  return item.status === "unreadable" || item.status === "failed";
}

function useRemoval() {
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState<string>();
  const previews = usePreviews();
  const remover = useModel({ open: openRemover, size: downloadSize, needed: items.length > 0 });
  const working = items.some((item) => item.status === "working");
  const next = remover.model.state === "ready" && !working ? items.find((item) => item.status === "waiting")?.id : undefined;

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

  const current = items.find((item) => item.id === selected) ?? items[0];
  return { items, current, select: setSelected, remover, add, remove, cancel };
}

function useExports(items: Item[], background: Background, color: string) {
  const texts = useMessages().tools["remove-background"];
  const [saveFailed, setSaveFailed] = useState(false);
  const [results, setResults] = useState<{ key: string; files: File[] } | null>(null);
  const format = exportFormat(background, "jpeg");
  const done = items.filter(isDone);
  const busy = items.some(isPending);
  const resultsKey = busy ? "" : [background, format, background === "color" ? color : "", ...done.map((item) => item.id)].join(" ");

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
      const entries = await mapLimit(list, 1, async (item) => {
        const blob = await exported(item);
        return { name: outputName(item.file.name, format, texts.suffix), data: new Uint8Array(await blob.arrayBuffer()) };
      });
      saveBlob(zipFiles(entries), texts.ui.zipName);
    } catch {
      setSaveFailed(true);
    }
  }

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

  return {
    done,
    busy,
    saveFailed,
    resetFailure: () => setSaveFailed(false),
    save,
    files: results?.key === resultsKey ? results.files : null,
  };
}

export default function RemoveBackground({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["remove-background"];
  const t = texts.ui;
  const [background, setBackground] = useState<Background>("transparent");
  const [color, setColor] = useState("#d5e3f3");
  const { items, current, select, remover, add, remove, cancel } = useRemoval();
  const { done, busy, saveFailed, resetFailure, save, files } = useExports(items, background, color);
  const { model } = remover;

  if (!current) {
    return (
      <WorkspaceEmpty className="gap-3">
        <FileDrop lang={lang} kind="image" multiple onFiles={add} />
        <ModelStatus lang={lang} model={model} size={remover.size} onRetry={remover.retry} />
      </WorkspaceEmpty>
    );
  }

  return (
    <Workspace>
      <Canvas aria-label={current.file.name}>
        <CutoutBar lang={lang} item={current} many={items.length > 1} onSave={save} onRemove={remove} onAdd={add} />

        {model.state !== "ready" && (
          <ModelStatus lang={lang} model={model} size={remover.size} onRetry={remover.retry} onCancel={cancel} />
        )}

        <CutoutView item={current} surface={background === "transparent" ? "checkers" : fill(background, color)} />

        {items.length > 1 && (
          <ThumbStrip
            selectedId={current.id}
            onSelect={select}
            items={items.map((item) => ({
              id: item.id,
              name: item.file.name,
              preview: item.cutout?.url ?? item.preview,
              failed: isBroken(item),
              note: item.status === "done" ? "✓" : isPending(item) ? "…" : "—",
            }))}
          />
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        <BackgroundGroup
          background={background}
          color={color}
          onBackground={(next) => {
            setBackground(next);
            resetFailure();
          }}
          onColor={setColor}
        />

        <PanelResult>
          <p aria-live="polite" className="text-sm text-pretty text-muted-foreground">
            {saveFailed ? <span className="text-destructive">{t.saveFailed}</span> : t.formats[background]}
          </p>
          <MainButton size="lg" className="w-full" disabled={busy || done.length === 0} onClick={() => save(done)}>
            <DownloadIcon />
            {done.length > 1 ? t.downloadAll : t.download}
          </MainButton>
          {files && <ContinueWith className="w-full justify-center" files={() => files} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function CutoutBar({
  lang,
  item,
  many,
  onSave,
  onRemove,
  onAdd,
}: {
  lang: Lang;
  item: Item;
  many: boolean;
  onSave: (list: Done[]) => void;
  onRemove: (item: Item) => void;
  onAdd: (files: File[]) => void;
}) {
  const t = useMessages().tools["remove-background"].ui;
  const locale = useNumberLocale(lang);

  function meta() {
    if (item.status === "unreadable") return t.unreadable;
    if (item.status === "failed") return t.failed;
    if (item.status === "waiting") return t.waiting;
    if (item.status === "working" || !item.cutout) return t.working;
    const { width, height, reduced } = item.cutout;
    const dimensions = `${formatNumber(width, locale)} × ${formatNumber(height, locale)} px`;
    return reduced ? `${dimensions} · ${t.reduced}` : dimensions;
  }

  return (
    <CanvasBar title={item.file.name} meta={meta()}>
      {isDone(item) && many && (
        <Button variant="ghost" size="icon-sm" aria-label={`${t.download}: ${item.file.name}`} onClick={() => onSave([item])}>
          <DownloadIcon />
        </Button>
      )}
      <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${item.file.name}`} onClick={() => onRemove(item)}>
        <XIcon />
      </Button>
      <FileDrop lang={lang} kind="image" multiple compact onFiles={onAdd} />
    </CanvasBar>
  );
}

function CutoutView({ item, surface }: { item: Item; surface: string }) {
  const t = useMessages().tools["remove-background"].ui;

  if (isBroken(item)) {
    return <CanvasProblem icon={<ImageOffIcon />}>{item.status === "unreadable" ? t.unreadable : t.failed}</CanvasProblem>;
  }

  return (
    <div className="relative flex flex-1 flex-col">
      <CompareView
        key={item.id}
        before={item.preview}
        after={item.cutout?.url}
        afterSurface={surface}
        beforeLabel={t.before}
        afterLabel={t.after}
        label={t.compare}
      />
      {isPending(item) && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <span className="inline-flex items-center gap-2 rounded-full border bg-card/90 px-3 py-1 text-xs font-medium shadow-sm backdrop-blur-sm">
            <LoaderCircleIcon aria-hidden className="size-3.5 animate-spin" />
            {item.status === "working" ? t.working : t.waiting}
          </span>
        </div>
      )}
    </div>
  );
}

function BackgroundGroup({
  background,
  color,
  onBackground,
  onColor,
}: {
  background: Background;
  color: string;
  onBackground: (background: Background) => void;
  onColor: (color: string) => void;
}) {
  const t = useMessages().tools["remove-background"].ui;
  const id = useId();

  return (
    <PanelGroup label={t.background} labelId={`${id}-background`}>
      <SegmentedControl
        aria-labelledby={`${id}-background`}
        value={background}
        onValueChange={onBackground}
        options={backgrounds.map((value) => ({ value, label: t.backgrounds[value] }))}
      />
      {background === "color" && (
        <div className="flex items-center gap-2.5 pt-1">
          <input
            type="color"
            aria-label={t.pickColor}
            value={color}
            onChange={(event) => onColor(event.target.value)}
            className="h-9 w-12 cursor-pointer rounded-lg border border-input bg-card p-1 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 [&::-moz-color-swatch]:rounded-[5px] [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-[5px] [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
          />
          <span className="font-mono text-xs text-muted-foreground uppercase">{color}</span>
        </div>
      )}
    </PanelGroup>
  );
}
