import { Link } from "react-router";
import { ExternalLink } from "~/components/external-link";
import { GitHubMark } from "~/components/github-mark";
import { UserIcon } from "~/components/icons";
import { buttonVariants } from "~/components/ui/button-variants";
import { XMark } from "~/components/x-mark";
import { allMessages } from "~/i18n/all.server";
import { useLang, useMessages } from "~/i18n/context";
import { creditGroups } from "~/lib/credits";
import { byLang, creditsPath, langFromRequest, settingsPath } from "~/lib/paths";
import { author, repoUrl, sponsor } from "~/lib/project";
import { pageMeta } from "~/lib/seo.server";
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

      <div className="mt-8 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
        <MadeBy />
        <Sponsor />
      </div>

      <Moved />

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
    <section className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border bg-card p-4 sm:p-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
        <UserIcon className="size-5" />
      </span>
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
      <div className="flex flex-wrap gap-2">
        <a href={author.x.url} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "secondary" })}>
          <XMark className="size-3.5" />
          {author.x.handle}
          <span className="sr-only">
            {" "}
            {t.onX} {messages.app.newTab}
          </span>
        </a>
        <a href={repoUrl} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "secondary" })}>
          <GitHubMark className="size-4" />
          {t.code}
          <span className="sr-only">{messages.app.newTab}</span>
        </a>
      </div>
    </section>
  );
}

function Sponsor() {
  const messages = useMessages();
  return (
    <a
      href={sponsor.url}
      target="_blank"
      rel="noopener"
      className="grid content-center gap-2 rounded-2xl border bg-card p-4 transition-colors outline-none hover:border-foreground/20 focus-visible:ring-3 focus-visible:ring-ring/20 sm:p-5"
    >
      <span className="text-sm text-muted-foreground">{messages.credits.sponsor}</span>
      <img src={sponsor.logo} alt={sponsor.name} width={104} height={28} className="h-7 w-auto dark:hidden" />
      <img src={sponsor.darkLogo} alt={sponsor.name} width={104} height={28} className="hidden h-7 w-auto dark:block" />
      <span className="sr-only">{messages.app.newTab}</span>
    </a>
  );
}

function Moved() {
  const lang = useLang();
  const t = useMessages().credits.moved;
  return (
    <p id="saved" className="mt-6 scroll-mt-20 text-sm text-pretty text-muted-foreground">
      {t.text}{" "}
      <Link
        viewTransition
        to={`${settingsPath(lang)}#saved`}
        className="text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
      >
        {t.link}
      </Link>
    </p>
  );
}
