import { HardDriveIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState } from "react";
import { ExternalLink } from "~/components/external-link";
import { GitHubMark } from "~/components/github-mark";
import { PetMark } from "~/components/logo";
import { Button } from "~/components/ui/button";
import { buttonVariants } from "~/components/ui/button-variants";
import { allMessages } from "~/i18n/all.server";
import { useLang, useMessages } from "~/i18n/context";
import { creditGroups } from "~/lib/credits";
import { formatBytes } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import { byLang, creditsPath, langFromRequest } from "~/lib/paths";
import { author, repoUrl } from "~/lib/project";
import { pageMeta } from "~/lib/seo.server";
import { clearOfflineCaches, inspectLocalStorage, type StorageSnapshot } from "~/lib/storage";
import type { Route } from "./+types/credits";

export function loader({ request }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const messages = allMessages[lang];
  return {
    meta: pageMeta({
      lang,
      title: `${messages.app.credits} · frikit`,
      description: messages.credits.description,
      alternates: byLang(creditsPath),
    }),
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return loaderData.meta;
}

export default function Credits() {
  const messages = useMessages();
  const own = messages.credits;
  return (
    <div className="mx-auto w-full max-w-5xl px-5 pt-10 pb-16 sm:px-8 sm:pt-14">
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.02em] text-balance sm:text-[2rem]">{messages.app.credits}</h1>
      <p className="mt-3 max-w-2xl text-pretty text-muted-foreground sm:text-lg">
        {own.intro[0]}
        <ExternalLink href="https://www.gnu.org/licenses/agpl-3.0.html">AGPL-3.0</ExternalLink>
        {own.intro[1]}
      </p>

      <MadeBy />

      <LocalStorageCard />

      {creditGroups.map((group) => (
        <section key={group.id} className="mt-12">
          <h2 className="mb-1 text-lg font-semibold tracking-tight">{own.groups[group.id]}</h2>
          <ul className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
            {group.credits.map((credit) => (
              <li key={credit.name} className="flex items-baseline justify-between gap-4 border-b py-3 text-[15px]">
                <ExternalLink href={credit.url}>{credit.name}</ExternalLink>
                <span className="shrink-0 text-sm text-muted-foreground">{credit.license}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function MadeBy() {
  const messages = useMessages();
  const t = messages.credits.author;
  return (
    <section className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border bg-card p-4 sm:p-5">
      <PetMark className="size-11 shrink-0" />
      <div className="grid min-w-0 flex-1 gap-0.5">
        <p className="text-sm text-muted-foreground">{t.madeBy}</p>
        <a
          href={author.url}
          target="_blank"
          rel="noreferrer"
          className="w-fit text-lg font-semibold tracking-tight underline decoration-transparent underline-offset-4 transition-colors hover:decoration-foreground"
        >
          {author.name}
          <span className="sr-only"> {messages.app.newTab}</span>
        </a>
      </div>
      <a href={repoUrl} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "secondary" })}>
        <GitHubMark className="size-4" />
        {t.code}
        <span className="sr-only">{messages.app.newTab}</span>
      </a>
    </section>
  );
}

function LocalStorageCard() {
  const lang = useLang();
  const locale = useNumberLocale(lang);
  const t = useMessages().credits.storage;
  const [snapshot, setSnapshot] = useState<StorageSnapshot | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [cleared, setCleared] = useState(false);

  useEffect(() => {
    let active = true;
    void inspectLocalStorage().then((data) => {
      if (active) setSnapshot(data);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!snapshot || !snapshot.supported) return null;

  const hasData = snapshot.caches.length > 0 || snapshot.hasPdfDraft || (snapshot.usageBytes ?? 0) > 0;
  const totalFiles = snapshot.caches.reduce((sum, item) => sum + item.entries, 0);

  async function handleClear() {
    setClearing(true);
    try {
      await clearOfflineCaches();
      setSnapshot(await inspectLocalStorage());
      setConfirming(false);
      setCleared(true);
    } finally {
      setClearing(false);
    }
  }

  return (
    <section aria-labelledby="local-storage-heading" className="mt-8 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-1">
          <h2 id="local-storage-heading" className="flex items-center gap-2 text-[15px] font-semibold">
            <HardDriveIcon aria-hidden className="size-4 text-muted-foreground" />
            {t.title}
          </h2>
          <p className="text-sm text-pretty text-muted-foreground">{t.subtitle}</p>
        </div>
        {snapshot.usageBytes !== undefined && (
          <span className="rounded-full border bg-muted/60 px-3 py-1 text-xs font-medium tabular-nums">
            {t.used(formatBytes(snapshot.usageBytes, locale))}
          </span>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {snapshot.caches.map((bucket) => (
          <span key={bucket.name} className="rounded-lg border bg-background px-2.5 py-1 tabular-nums">
            {t.buckets[bucket.group]} · {t.files(bucket.entries)}
          </span>
        ))}
        {snapshot.hasPdfDraft && (
          <span className="rounded-lg border bg-background px-2.5 py-1">{t.pdfDraft}</span>
        )}
        {totalFiles === 0 && !snapshot.hasPdfDraft && (
          <span>{cleared ? t.cleared : t.empty}</span>
        )}
      </div>

      {hasData && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
          {confirming ? (
            <>
              <p className="mr-auto text-xs text-pretty text-muted-foreground">{t.confirmNote}</p>
              <Button variant="destructive" size="sm" disabled={clearing} onClick={handleClear}>
                {clearing ? t.clearing : t.confirm}
              </Button>
              <Button variant="ghost" size="sm" disabled={clearing} onClick={() => setConfirming(false)}>
                {t.cancel}
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setConfirming(true)} className="gap-1.5">
              <Trash2Icon className="size-3.5" />
              {t.clear}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
