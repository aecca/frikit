import { useId, useMemo, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, ImageIcon, ImageOffIcon, LoaderCircleIcon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { ThumbStrip } from "~/components/thumb-strip";
import { Button } from "~/components/ui/button";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { decodePreview, usePreviews } from "~/lib/codecs/thumbnail";
import { saveFiles } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { mapLimit } from "~/lib/limit";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { cleanedName, cleanFile, type Photo, readPhoto } from "./logic";
import { describeMetadata, removal, removedCount, type Section } from "./tags";

type Texts = Messages["tools"]["image-metadata"];
type Cleaned = { blob: Blob; name: string };
type Item = { id: string; file: File; preview?: string; previewFailed?: boolean; photo?: Photo; cleaned?: Cleaned; failed?: boolean };
type Ready = Item & { photo: Extract<Photo, { status: "ready" }> };
type Done = { files: File[]; before: number };

async function photoOf(file: File): Promise<Photo> {
  try {
    return readPhoto(new Uint8Array(await file.arrayBuffer()), file.name);
  } catch {
    return { status: "broken" };
  }
}

async function cleanItem({ file, photo }: Ready): Promise<Cleaned | undefined> {
  const { kind } = photo.metadata;
  const blob = await cleanFile(file, kind).catch(() => undefined);
  return blob && { blob, name: cleanedName(file.name, kind) };
}

function describeItems(items: Item[], texts: Texts, locale: string) {
  const described = new Map<string, Section[]>();
  for (const item of items) {
    if (item.photo?.status === "ready") described.set(item.id, describeMetadata(item.photo.metadata, texts, locale));
  }
  return described;
}

function usePhotos() {
  const [items, setItems] = useState<Item[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const previews = usePreviews();

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  async function add(files: File[]) {
    const added: Item[] = files.map((file) => ({ id: crypto.randomUUID(), file, preview: previews.direct(file) }));
    setItems((current) => [...current, ...added]);
    setSelectedId(added[0]?.id ?? null);
    const photos = await mapLimit(added, 2, async (item) => {
      const photo = await photoOf(item.file);
      update(item.id, { photo });
      return photo;
    });
    const hidden = added.filter((item, index) => !item.preview && photos[index].status === "ready");
    await mapLimit(hidden, 1, async (item) => {
      const blob = await decodePreview(item.file).catch(() => undefined);
      update(item.id, blob ? { preview: previews.track(blob) } : { previewFailed: true });
    });
  }

  function remove(item: Item) {
    previews.release(item.preview);
    const index = items.findIndex((other) => other.id === item.id);
    const rest = items.filter((other) => other.id !== item.id);
    setItems(rest);
    setSelectedId(rest[Math.min(index, rest.length - 1)]?.id ?? null);
  }

  const selected = items.find((item) => item.id === selectedId) ?? items[0];
  return { items, selected, select: setSelectedId, add, remove, update };
}

function useCleaner(update: (itemId: string, patch: Partial<Item>) => void) {
  const [cleaning, setCleaning] = useState(false);
  const [done, setDone] = useState<Done>();

  async function clean(ready: Ready[], zipName: string) {
    setDone(undefined);
    setCleaning(true);
    try {
      const results = await mapLimit(ready, 1, async (item) => {
        const cleaned = item.cleaned ?? (await cleanItem(item));
        update(item.id, cleaned ? { cleaned, failed: false } : { failed: true });
        return cleaned && { item, cleaned };
      });
      const saved = results.filter((result) => result !== undefined);
      if (saved.length === 0) return;
      await saveFiles(
        saved.map(({ cleaned }) => cleaned),
        zipName,
      );
      setDone({
        files: saved.map(({ cleaned }) => new File([cleaned.blob], cleaned.name, { type: cleaned.blob.type })),
        before: saved.reduce((sum, { item }) => sum + item.file.size, 0),
      });
    } finally {
      setCleaning(false);
    }
  }

  return { cleaning, done, clean, reset: () => setDone(undefined) };
}

export default function ImageMetadata({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["image-metadata"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const photos = usePhotos();
  const cleaner = useCleaner(photos.update);
  const { items, selected } = photos;
  const described = useMemo(() => describeItems(items, texts, locale), [items, texts, locale]);
  const ready = items.filter((item): item is Ready => item.photo?.status === "ready");
  const reading = items.some((item) => !item.photo);

  function add(files: File[]) {
    cleaner.reset();
    return photos.add(files);
  }

  function remove(item: Item) {
    cleaner.reset();
    photos.remove(item);
  }

  if (!selected) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="image" multiple onFiles={add} />
      </WorkspaceEmpty>
    );
  }

  const sections = described.get(selected.id);

  return (
    <Workspace>
      <Canvas aria-label={selected.file.name}>
        <CanvasBar title={selected.file.name} meta={facts(selected, sections, t, locale)}>
          {items.length > 1 && (
            <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${selected.file.name}`} onClick={() => remove(selected)}>
              <XIcon />
            </Button>
          )}
          <FileDrop lang={lang} kind="image" multiple compact onFiles={add} />
        </CanvasBar>
        <PhotoView item={selected} />
        {items.length > 1 && (
          <ThumbStrip
            items={items.map((item) => ({ id: item.id, name: item.file.name, preview: item.preview, ...note(item, described.get(item.id), t) }))}
            selectedId={selected.id}
            onSelect={photos.select}
          />
        )}
        {sections && <TagList sections={sections} failed={selected.failed} />}
      </Canvas>
      <Panel aria-label={texts.name}>
        <RemovalGroup described={[...described.values()]} heif={ready.filter((item) => item.photo.metadata.kind === "heif").length} />
        <PanelResult>
          <div aria-live="polite" className="grid min-h-11 content-center gap-0.5">
            <Summary ready={ready} reading={reading} cleaning={cleaner.cleaning} done={cleaner.done} locale={locale} />
          </div>
          <MainButton
            size="lg"
            className="w-full"
            disabled={reading || cleaner.cleaning || ready.length === 0}
            onClick={() => cleaner.clean(ready, t.zipName)}
          >
            <DownloadIcon />
            {t.action}
          </MainButton>
          {cleaner.done && <ContinueWith className="w-full justify-center" files={() => cleaner.done?.files ?? []} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function facts(item: Item, sections: Section[] | undefined, t: Texts["ui"], locale: string) {
  const size = formatBytes(item.file.size, locale);
  return sections ? `${size} · ${t.tagCount(removedCount(sections))}` : size;
}

function note(item: Item, sections: Section[] | undefined, t: Texts["ui"]) {
  if (!item.photo) return { note: "…" };
  if (!sections) return { note: "—", failed: true };
  return { note: t.tagCount(removedCount(sections)), failed: item.failed };
}

function PhotoView({ item }: { item: Item }) {
  const t = useMessages().tools["image-metadata"].ui;
  const status = item.photo?.status;
  if (status === "unsupported" || status === "broken") return <CanvasProblem icon={<ImageOffIcon />}>{t[status]}</CanvasProblem>;
  return (
    <div className="grid min-h-[min(36dvh,16rem)] place-items-center">
      {item.preview ? (
        <img
          src={item.preview}
          alt=""
          draggable={false}
          className="max-h-[min(50dvh,28rem)] max-w-full rounded-md object-contain shadow-[0_1px_3px_oklch(0_0_0/12%)]"
        />
      ) : item.previewFailed ? (
        <ImageIcon aria-hidden className="size-8 stroke-[1.5] text-muted-foreground" />
      ) : (
        <LoaderCircleIcon aria-hidden className="size-6 animate-spin text-muted-foreground" />
      )}
    </div>
  );
}

function TagList({ sections, failed }: { sections: Section[]; failed?: boolean }) {
  const t = useMessages().tools["image-metadata"].ui;
  return (
    <div className="grid gap-6 pb-1">
      {failed && <p className="text-sm text-destructive">{t.failed}</p>}
      {sections.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.none}</p>
      ) : (
        sections.map((section) => <TagGroup key={section.group} section={section} />)
      )}
    </div>
  );
}

function TagGroup({ section }: { section: Section }) {
  const texts = useMessages().tools["image-metadata"];
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid gap-1">
      <h3 id={id} className="text-sm font-medium">
        {texts.groups[section.group]}
      </h3>
      <dl className="divide-y text-sm">
        {section.rows.map((row) => (
          <div
            key={`${row.name}\n${row.value}`}
            className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 py-1.5 @5xl/main:grid-cols-[13rem_minmax(0,1fr)]"
          >
            <dt className="text-muted-foreground">{row.name}</dt>
            <dd className="min-w-0 break-words tabular-nums">
              {row.value}
              {row.kept && <span className="text-muted-foreground"> · {texts.ui.kept}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function RemovalGroup({ described, heif }: { described: Section[][]; heif: number }) {
  const texts = useMessages().tools["image-metadata"];
  const t = texts.ui;
  const { groups, keeps } = removal(described);
  return (
    <PanelGroup label={t.willRemove}>
      {groups.length > 0 ? (
        <ul className="grid gap-1 text-sm">
          {groups.map((group) => (
            <li key={group}>{texts.groups[group]}</li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t.nothing}</p>
      )}
      {(keeps || heif > 0) && (
        <div className="grid gap-1 text-sm text-pretty text-muted-foreground">
          {keeps && <p>{t.keeps}</p>}
          {heif > 0 && <p>{t.asJpg(heif)}</p>}
        </div>
      )}
    </PanelGroup>
  );
}

function Summary({ ready, reading, cleaning, done, locale }: { ready: Ready[]; reading: boolean; cleaning: boolean; done?: Done; locale: string }) {
  const t = useMessages().tools["image-metadata"].ui;
  if (reading || cleaning) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircleIcon aria-hidden className="size-4 animate-spin" />
        {cleaning ? t.cleaning : t.reading}
      </p>
    );
  }
  if (done) {
    const after = done.files.reduce((sum, file) => sum + file.size, 0);
    return (
      <>
        <p className="text-[15px] font-medium text-pretty">{t.done(done.files.length)}</p>
        <p className="text-sm text-muted-foreground tabular-nums">
          {formatBytes(done.before, locale)} → {formatBytes(after, locale)}
        </p>
      </>
    );
  }
  if (ready.length === 0) return null;
  const size = ready.reduce((sum, item) => sum + item.file.size, 0);
  return <p className="text-sm text-muted-foreground tabular-nums">{t.photos(ready.length, formatBytes(size, locale))}</p>;
}
