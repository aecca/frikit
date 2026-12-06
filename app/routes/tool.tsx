import { LockKeyholeIcon } from "lucide-react";
import { data, Link } from "react-router";
import { Shell } from "~/components/shell";
import { ToolHost } from "~/components/tool-host";
import { ToolList } from "~/components/tool-list";
import { findTool, nextTools, relatedTools, toolAlternates } from "~/lib/catalog.server";
import { ui } from "~/lib/i18n";
import { homePath, langFromRequest } from "~/lib/paths";
import { pageMeta } from "~/lib/seo";
import { inputsOf } from "~/lib/types";
import type { Route } from "./+types/tool";

export function loader({ request, params }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const tool = findTool(lang, params.slug);
  if (!tool) throw data(null, { status: 404 });
  return {
    lang,
    id: tool.id,
    category: tool.category,
    takesFiles: inputsOf(tool.input).length > 0,
    name: tool.name[lang],
    description: tool.description[lang],
    alternates: toolAlternates(tool),
    related: relatedTools(tool, lang),
    next: nextTools(tool, lang),
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return pageMeta({
    lang: loaderData.lang,
    title: `${loaderData.name} · frikit`,
    description: loaderData.description,
    alternates: loaderData.alternates,
  });
}

export default function ToolPage({ loaderData }: Route.ComponentProps) {
  const { lang, id, category, takesFiles, name, description, alternates, related, next } = loaderData;
  const t = ui[lang];

  return (
    <Shell lang={lang} alternates={alternates} dropGuard={!takesFiles}>
      <Link
        to={`${homePath(lang)}#${category}`}
        className="text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        {t.categories[category]}
      </Link>
      <h1 className="mt-2 text-[1.75rem] leading-tight font-semibold tracking-[-0.02em] text-balance sm:text-[2rem]">{name}</h1>
      <p className="mt-2 max-w-2xl text-pretty text-muted-foreground sm:text-[17px]">{description}</p>
      <p className="mt-3 flex items-center gap-1.5 text-[13px] text-muted-foreground">
        <LockKeyholeIcon className="size-3.5 shrink-0" />
        {t.privacy}
      </p>
      <div className="mt-10">
        <ToolHost key={id} id={id} lang={lang} next={next} />
      </div>
      {related.length > 0 && (
        <section className="mt-24">
          <h2 className="mb-2 text-lg font-semibold tracking-tight">{t.related}</h2>
          <ToolList tools={related} />
        </section>
      )}
    </Shell>
  );
}
