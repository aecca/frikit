import { cn } from "cn";
import { LockKeyholeIcon, StarIcon } from "lucide-react";
import { useEffect } from "react";
import { data } from "react-router";
import { ToolHost } from "~/components/tool-host";
import { allMessages } from "~/i18n/all.server";
import { useMessages } from "~/i18n/context";
import { categoryPath, homePath, langFromRequest } from "~/lib/paths";
import { findTool, nextTools, toolAlternates, toolById, toolHref } from "~/lib/registry";
import { pageMeta, toolJsonLd } from "~/lib/seo.server";
import { rememberVisit, toggleStar, useShelf } from "~/lib/shelf";
import type { ToolId } from "~/lib/types";
import type { Route } from "./+types/tool";

export function loader({ request, params }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const tool = findTool(lang, params.slug);
  if (!tool) throw data(null, { status: 404 });
  const messages = allMessages[lang];
  const texts = messages.tools[tool.id];
  const t = messages.app;
  const metaDescription = `${texts.description} ${t.seoSuffix}`;
  return {
    id: tool.id,
    meta: pageMeta({
      lang,
      title: `${texts.name} · frikit`,
      description: metaDescription,
      alternates: toolAlternates(tool),
      jsonLd: toolJsonLd({
        lang,
        name: texts.name,
        description: metaDescription,
        path: toolHref(tool, lang),
        category: tool.category,
        categoryName: t.categories[tool.category],
        categoryUrlPath: categoryPath(lang, tool.category),
        homeName: t.nav.home,
        homeUrlPath: homePath(lang),
        keywords: texts.keywords,
      }),
    }),
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return loaderData.meta;
}

export default function ToolPage({ loaderData }: Route.ComponentProps) {
  const messages = useMessages();
  const tool = toolById(loaderData.id);
  const texts = messages.tools[tool.id];

  useEffect(() => rememberVisit(tool.id), [tool.id]);

  return (
    <>
      <header className="flex items-start gap-3 border-b px-5 py-3 sm:px-6">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-0.5">
            <h1 className="truncate text-[17px] leading-7 font-semibold tracking-[-0.01em]">{texts.name}</h1>
            <Star id={tool.id} />
          </div>
          <p className="line-clamp-2 text-[13.5px] text-pretty text-muted-foreground sm:line-clamp-1" title={texts.description}>
            {texts.description}
          </p>
        </div>
        <span className="mt-1 flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12.5px] text-muted-foreground max-sm:hidden">
          <LockKeyholeIcon aria-hidden className="size-3.5" />
          {messages.app.frame.local}
        </span>
      </header>
      <ToolHost key={tool.id} id={tool.id} next={nextTools(tool)} />
    </>
  );
}

function Star({ id }: { id: ToolId }) {
  const t = useMessages().app.frame;
  const starred = useShelf().starred.includes(id);
  return (
    <button
      type="button"
      aria-pressed={starred}
      aria-label={starred ? t.unstar : t.star}
      title={starred ? t.unstar : t.star}
      onClick={() => toggleStar(id)}
      className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    >
      <StarIcon className={cn("size-4", starred && "fill-brand text-brand")} />
    </button>
  );
}
