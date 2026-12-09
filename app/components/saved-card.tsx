import { useEffect, useMemo, useRef, useState } from "react";
import { DownloadIcon, EraserIcon, UploadIcon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { useLang, useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import { backupName, backupOf, forgetSaved, largestBackup, restoreBackup, type SavedId, type SavedUse, savedUses, writtenIds } from "~/lib/saved";
import { shareDevice, useSharedDevice } from "~/lib/place";
import { onStorageChange } from "~/lib/storage";
import { setRemembering, useRemembering } from "~/lib/stored";

export function SavedCard() {
  const lang = useLang();
  const locale = useNumberLocale(lang);
  const messages = useMessages();
  const t = messages.settings.saved;
  const device = messages.settings.device;
  const shared = useSharedDevice();
  const remember = useRemembering();
  const list = useMemo(() => new Intl.ListFormat(lang, { type: "conjunction" }), [lang]);
  const [uses, setUses] = useState<SavedUse[] | null>(null);
  const [asking, setAsking] = useState(false);
  const [status, setStatus] = useState("");
  const [problem, setProblem] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    const read = () => {
      void savedUses().then((next) => {
        if (active) setUses(next);
      });
    };
    read();
    const stop = onStorageChange(read);
    return () => {
      active = false;
      stop();
    };
  }, []);

  const nameOf = (id: SavedId) => (id === "shelf" ? t.shelf : id === "profile" ? t.profile : messages.tools[id].name);
  const written = (uses ?? []).some((use) => writtenIds.includes(use.id));
  const backed = (uses ?? []).some((use) => use.id !== "pdf-editor");

  function say(next: { status?: string; problem?: string }) {
    setStatus(next.status ?? "");
    setProblem(next.problem ?? "");
  }

  async function forget(id: SavedId) {
    await forgetSaved([id]);
    setUses(await savedUses());
    say({ status: t.forgotten(nameOf(id)) });
  }

  function toggle(next: boolean) {
    say({});
    if (!next && written) setAsking(true);
    else setRemembering(next);
  }

  async function stop() {
    await forgetSaved(writtenIds);
    setRemembering(false);
    setAsking(false);
    setUses(await savedUses());
    say({ status: t.stopped });
  }

  async function restore(file: File | undefined) {
    if (!file) return;
    const result = file.size > largestBackup ? ({ ok: false, reason: "invalid" } as const) : restoreBackup(await file.text());
    if (!result.ok) {
      say({ problem: result.reason === "full" ? t.full : t.invalid });
      return;
    }
    setUses(await savedUses());
    say({ status: t.restored(list.format(result.ids.map(nameOf))) });
  }

  return (
    <section id="saved" aria-labelledby="saved-heading" className="mt-8 scroll-mt-20 rounded-2xl border bg-card p-5 sm:p-6">
      <div className="grid gap-1">
        <h2 id="saved-heading" className="text-[15px] font-semibold">
          {t.title}
        </h2>
        <p className="text-sm text-pretty text-muted-foreground">{t.subtitle}</p>
      </div>

      <div className="mt-5 grid gap-1">
        <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
          <Checkbox className="mt-0.5" checked={remember} onCheckedChange={(checked) => toggle(checked === true)} />
          {t.remember}
        </Label>
        <p className="pl-6 text-[13px] text-pretty text-muted-foreground">{remember ? t.rememberOn : t.rememberOff}</p>
      </div>

      <div className="mt-3 grid gap-1">
        <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
          <Checkbox className="mt-0.5" checked={shared} onCheckedChange={(checked) => shareDevice(checked === true)} />
          {device.title}
        </Label>
        <p className="pl-6 text-[13px] text-pretty text-muted-foreground">{shared ? device.on : device.hint}</p>
      </div>

      {asking && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border p-3">
          <p className="mr-auto text-[13px] text-pretty">{t.stopNote}</p>
          <Button variant="destructive" size="sm" onClick={() => void stop()}>
            {t.stop}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setAsking(false)}>
            {t.cancel}
          </Button>
        </div>
      )}

      {uses && uses.length === 0 && <p className="mt-4 border-t pt-4 text-sm text-muted-foreground">{t.empty}</p>}

      {uses && uses.length > 0 && (
        <ul className="mt-4 grid gap-1 border-t pt-3">
          {uses.map((use) => (
            <li key={use.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 py-1">
              <span className="min-w-0">
                <span className="block text-[14.5px]">{nameOf(use.id)}</span>
                <span className="block truncate text-[13px] text-muted-foreground">{t.details[use.id]}</span>
              </span>
              <span className="text-[14.5px] tabular-nums">{formatBytes(use.bytes, locale)}</span>
              <Button variant="ghost" size="sm" aria-label={t.forgetLabel(nameOf(use.id))} onClick={() => void forget(use.id)}>
                <EraserIcon aria-hidden />
                {t.forget}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 grid gap-2 border-t pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" disabled={!backed} onClick={() => saveBlob(new Blob([backupOf()], { type: "application/json" }), backupName(t.fileName, new Date()))}>
            <DownloadIcon aria-hidden />
            {t.download}
          </Button>
          <input
            ref={input}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(event) => {
              void restore(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <Button variant="outline" size="sm" disabled={!remember} onClick={() => input.current?.click()}>
            <UploadIcon aria-hidden />
            {t.restore}
          </Button>
        </div>
        <p className="text-[13px] text-pretty text-muted-foreground">{t.backupNote}</p>
        {status && (
          <p role="status" className="text-[13px] text-pretty">
            {status}
          </p>
        )}
        {problem && (
          <p role="alert" className="text-[13px] text-pretty text-destructive">
            {problem}
          </p>
        )}
      </div>
    </section>
  );
}
