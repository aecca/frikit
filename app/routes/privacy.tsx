import { useEffect, useId, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { ExternalLink } from "~/components/external-link";
import { GitHubMark } from "~/components/github-mark";
import { ArrowRightIcon, CoffeeIcon } from "~/components/icons";
import { buttonVariants } from "~/components/ui/button-variants";
import { XMark } from "~/components/x-mark";
import { allMessages } from "~/i18n/all.server";
import { useLang, useMessages } from "~/i18n/context";
import { formatBytes } from "~/lib/files";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { byLang, langFromRequest, privacyPath, settingsPath } from "~/lib/paths";
import { author, coffeeUrl, repoUrl } from "~/lib/project";
import { pageMeta } from "~/lib/seo.server";
import { inspectLocalStorage, onStorageChange, shownBytes } from "~/lib/storage";
import { shownSiteUses, useUsageSummary } from "~/lib/usage";
import type { Route } from "./+types/privacy";

export function loader({ request }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const messages = allMessages[lang];
  return {
    meta: pageMeta({
      lang,
      title: `${messages.app.privacyShort} · frikit`,
      description: messages.privacy.description,
      alternates: byLang(privacyPath),
    }),
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return loaderData.meta;
}

export default function Privacy() {
  const messages = useMessages();
  const t = messages.privacy;
  return (
    <article className="mx-auto w-full max-w-3xl px-5 pt-10 pb-16 sm:px-8 sm:pt-14">
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.02em] text-balance sm:text-[2rem]">{messages.app.privacyShort}</h1>
      <p className="mt-3 text-pretty text-muted-foreground sm:text-lg">{t.intro}</p>

      <Part title={t.files.title}>
        {t.files.body.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </Part>

      <Network />

      <Stored />

      <Offline />

      <Check />

      <Part title={t.limits.title}>
        {t.limits.body.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </Part>

      <Counts />

      {coffeeUrl && (
        <Part title={t.support.title}>
          <p>{t.support.body}</p>
          <a href={coffeeUrl} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "secondary", className: "w-fit" })}>
            <CoffeeIcon aria-hidden />
            {messages.app.coffee}
            <span className="sr-only"> {messages.app.newTab}</span>
          </a>
        </Part>
      )}

      <Part title={t.questions.title}>
        <p>{t.questions.body}</p>
        <div className="flex flex-wrap gap-2">
          <a href={`${repoUrl}/issues`} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "secondary" })}>
            <GitHubMark className="size-4" />
            {t.questions.github}
            <span className="sr-only"> {messages.app.newTab}</span>
          </a>
          <a href={author.x.url} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "secondary" })}>
            <XMark className="size-3.5" />
            {author.x.handle}
            <span className="sr-only"> {messages.app.newTab}</span>
          </a>
        </div>
      </Part>
    </article>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="mt-10 grid gap-3 text-[15px] leading-relaxed text-pretty">
      <h2 id={id} className="text-lg font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Network() {
  const messages = useMessages();
  const t = messages.privacy.network;
  const tools = messages.tools;
  return (
    <Part title={t.title}>
      <ul className="grid list-disc gap-2 pl-5 marker:text-muted-foreground">
        <li>{t.code}</li>
        <li>{t.rates(tools["currency-converter"].name, tools["invoice-xml"].name)}</li>
        <li>{t.sites(tools["site-inspector"].name, tools["seo-preview"].name)}</li>
        <li>{t.authority(tools["invoice-xml"].name)}</li>
        <li>{t.counts}</li>
      </ul>
      <p className="text-muted-foreground">{t.host}</p>
    </Part>
  );
}

function useShownBytes() {
  const [bytes, setBytes] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    const inspect = () => {
      void inspectLocalStorage().then((snapshot) => {
        if (active && snapshot) setBytes(shownBytes(snapshot));
      });
    };
    inspect();
    const stop = onStorageChange(inspect);
    return () => {
      active = false;
      stop();
    };
  }, []);
  return bytes;
}

function Stored() {
  const lang = useLang();
  const locale = useNumberLocale(lang);
  const t = useMessages().privacy.stored;
  const bytes = useShownBytes();
  return (
    <Part title={t.title}>
      <p>{t.intro}</p>
      <ul className="grid list-disc gap-2 pl-5 marker:text-muted-foreground">
        {t.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p>{t.links}</p>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border bg-card px-4 py-3">
        <p className="min-h-6 flex-1 tabular-nums">{bytes !== null && bytes > 0 ? t.used(formatBytes(bytes, locale)) : null}</p>
        <Link viewTransition to={settingsPath(lang)} className={buttonVariants({ variant: "outline", size: "sm" })}>
          {t.manage}
          <ArrowRightIcon aria-hidden />
        </Link>
      </div>
      <p className="text-muted-foreground">{t.clear}</p>
    </Part>
  );
}

type OfflineState = "ready" | "pending" | "unsupported";

function useOfflineState() {
  const [state, setState] = useState<OfflineState | null>(null);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      setState("unsupported");
      return;
    }
    const container = navigator.serviceWorker;
    const read = () => setState(container.controller ? "ready" : "pending");
    read();
    container.addEventListener("controllerchange", read);
    return () => container.removeEventListener("controllerchange", read);
  }, []);
  return state;
}

function Offline() {
  const t = useMessages().privacy.offline;
  const state = useOfflineState();
  return (
    <Part title={t.title}>
      <p role="status" className="min-h-6">
        {state ? t[state] : null}
      </p>
    </Part>
  );
}

function Check() {
  const t = useMessages().privacy;
  return (
    <Part title={t.check.title}>
      <ol className="grid list-decimal gap-2 pl-5 marker:text-muted-foreground">
        <li>{t.check.offline}</li>
        <li>{t.check.requests(t.network.title)}</li>
        <li>{t.check.policy}</li>
        <li>
          {t.check.code} <ExternalLink href={repoUrl}>{t.check.source}</ExternalLink>
        </li>
      </ol>
    </Part>
  );
}

function Counts() {
  const lang = useLang();
  const locale = useNumberLocale(lang);
  const t = useMessages().privacy.counts;
  const summary = useUsageSummary();
  return (
    <Part title={t.title}>
      {t.body.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      <p>{t.beacon}</p>
      {summary && summary.uses >= shownSiteUses && <p className="tabular-nums">{t.total(formatNumber(summary.uses, locale, 0), summary.days)}</p>}
    </Part>
  );
}
