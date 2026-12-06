import { ExternalLink } from "~/components/external-link";
import { useMessages } from "~/i18n/context";
import { allMessages } from "~/i18n/all.server";
import { creditGroups } from "~/lib/credits";
import { byLang, creditsPath, langFromRequest } from "~/lib/paths";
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
