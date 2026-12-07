import { cn } from "cn";
import { useEffect, useState } from "react";
import { Trash2Icon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { useLang, useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { formatBytes } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import { clearLocalStorage, inspectLocalStorage, onStorageChange, type StoragePart, type StorageSnapshot, type StorageUse } from "~/lib/storage";

type SliceKey = StoragePart | "other";

type Slice = { key: SliceKey; name: string; detail?: string; bytes: number };

const swatches: Record<SliceKey, string> = {
  offline: "bg-chart-1",
  models: "bg-chart-2",
  files: "bg-chart-3",
  draft: "bg-chart-4",
  other: "bg-muted-foreground/40",
};

const minOtherBytes = 256 * 1024;

const percentFormats = new Map<string, Intl.NumberFormat>();

function percentFormat(locale: string) {
  let format = percentFormats.get(locale);
  if (!format) {
    format = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 });
    percentFormats.set(locale, format);
  }
  return format;
}

function detailOf(use: StorageUse, messages: Messages) {
  const t = messages.credits.storage.details;
  if (use.part === "models") return use.tools.length > 0 ? use.tools.map((id) => messages.tools[id].name).join(" · ") : t.models;
  if (use.part === "files") return t.files(use.items);
  if (use.part === "draft") return use.names.length > 0 ? use.names.join(" · ") : t.draft;
  return t.offline;
}

function slicesOf(snapshot: StorageSnapshot, messages: Messages): Slice[] {
  const t = messages.credits.storage;
  const slices: Slice[] = snapshot.uses
    .filter((use) => use.bytes > 0)
    .map((use) => ({ key: use.part, name: t.parts[use.part], detail: detailOf(use, messages), bytes: use.bytes }));
  if (snapshot.otherBytes >= Math.max(minOtherBytes, snapshot.usageBytes * 0.01)) {
    slices.push({ key: "other", name: t.other, bytes: snapshot.otherBytes });
  }
  return slices;
}

function useSnapshot() {
  const [snapshot, setSnapshot] = useState<StorageSnapshot | null>(null);
  useEffect(() => {
    let active = true;
    const inspect = () => {
      void inspectLocalStorage().then((next) => {
        if (active) setSnapshot(next);
      });
    };
    inspect();
    const stop = onStorageChange(inspect);
    return () => {
      active = false;
      stop();
    };
  }, []);
  return [snapshot, setSnapshot] as const;
}

export function StorageCard() {
  const lang = useLang();
  const locale = useNumberLocale(lang);
  const messages = useMessages();
  const t = messages.credits.storage;
  const [snapshot, setSnapshot] = useSnapshot();
  const [step, setStep] = useState<"idle" | "confirm" | "clearing" | "cleared">("idle");
  const slices = snapshot ? slicesOf(snapshot, messages) : [];
  const total = slices.reduce((sum, slice) => sum + slice.bytes, 0);
  const percent = percentFormat(locale);
  const shareOf = (bytes: number) => (bytes / total < 0.01 ? `<${percent.format(0.01)}` : percent.format(bytes / total));
  const summary = slices.map((slice) => `${slice.name} ${formatBytes(slice.bytes, locale)} (${shareOf(slice.bytes)})`).join(", ");

  async function clear() {
    setStep("clearing");
    await clearLocalStorage();
    setSnapshot(await inspectLocalStorage());
    setStep("cleared");
  }

  return (
    <section aria-labelledby="storage-heading" className="mt-8 rounded-2xl border bg-card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="grid gap-1">
          <h2 id="storage-heading" className="text-[15px] font-semibold">
            {t.title}
          </h2>
          <p className="text-sm text-pretty text-muted-foreground">{t.subtitle}</p>
        </div>
        {snapshot && total > 0 && (
          <p className="shrink-0 text-2xl leading-none font-semibold tracking-[-0.02em]">{formatBytes(total, locale)}</p>
        )}
      </div>

      <div
        role="img"
        aria-label={total > 0 ? `${t.bar}: ${summary}` : t.empty}
        className={cn("mt-5 flex h-2 gap-0.5 overflow-hidden rounded-full", total === 0 && "bg-muted")}
      >
        {slices.map((slice) => (
          <span
            key={slice.key}
            title={`${slice.name} · ${formatBytes(slice.bytes, locale)} · ${shareOf(slice.bytes)}`}
            className={cn("h-full min-w-1 basis-0 transition-[flex-grow] duration-300", swatches[slice.key])}
            style={{ flexGrow: slice.bytes }}
          />
        ))}
      </div>

      {snapshot && total === 0 && (
        <p className="mt-4 text-sm text-muted-foreground">{step === "cleared" ? t.cleared : t.empty}</p>
      )}

      {slices.length > 0 && (
        <ul className="mt-4 grid gap-1">
          {slices.map((slice) => (
            <li key={slice.key} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 py-1.5">
              <span aria-hidden className={cn("size-2.5 rounded-[3px]", swatches[slice.key])} />
              <span className="min-w-0">
                <span className="block text-[14.5px]">{slice.name}</span>
                {slice.detail && <span className="block truncate text-[13px] text-muted-foreground">{slice.detail}</span>}
              </span>
              <span className="text-[14.5px] tabular-nums">{formatBytes(slice.bytes, locale)}</span>
            </li>
          ))}
        </ul>
      )}

      {total > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
          {step === "confirm" || step === "clearing" ? (
            <>
              <p className="mr-auto text-[13px] text-pretty text-muted-foreground">{t.confirmNote}</p>
              <Button variant="destructive" size="sm" disabled={step === "clearing"} onClick={clear}>
                {step === "clearing" ? t.clearing : t.confirm}
              </Button>
              <Button variant="ghost" size="sm" disabled={step === "clearing"} onClick={() => setStep("idle")}>
                {t.cancel}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={() => setStep("confirm")}>
                <Trash2Icon aria-hidden />
                {t.clear}
              </Button>
              {step === "cleared" && (
                <p role="status" className="text-[13px] text-muted-foreground">
                  {t.cleared}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
