import { cn } from "cn";
import { ArrowRightIcon, ChevronRightIcon, LockKeyholeIcon, StarIcon } from "lucide-react";
import { useEffect } from "react";
import { data, Link } from "react-router";
import { ToolHost } from "~/components/tool-host";
import { ToolIcon } from "~/components/tool-icon";
import { allMessages } from "~/i18n/all.server";
import { useLang, useMessages } from "~/i18n/context";
import { categoryPath, homePath, langFromRequest } from "~/lib/paths";
import { findTool, groups, nextTools, toolAlternates, toolById, toolHref } from "~/lib/registry";
import { pageMeta, toolJsonLd } from "~/lib/seo.server";
import { rememberVisit, toggleStar, useShelf } from "~/lib/shelf";
import type { ToolId, ToolInfo } from "~/lib/types";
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
  const lang = useLang();
  const messages = useMessages();
  const tool = toolById(loaderData.id);
  const texts = messages.tools[tool.id];
  const group = groups.find((item) => item.category === tool.category);
  const related = group ? group.tools.filter((other) => other.id !== tool.id).slice(0, 6) : [];

  useEffect(() => rememberVisit(tool.id), [tool.id]);

  return (
    <>
      <header className="flex items-start gap-3 border-b px-5 py-3 sm:px-6">
        <div className="min-w-0 flex-1">
          <nav aria-label={messages.app.nav.breadcrumb} className="mb-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            <Link to={homePath(lang)} className="transition-colors hover:text-foreground">
              {messages.app.nav.home}
            </Link>
            <ChevronRightIcon aria-hidden className="size-3 shrink-0" />
            <Link to={categoryPath(lang, tool.category)} className="transition-colors hover:text-foreground">
              {messages.app.categories[tool.category]}
            </Link>
          </nav>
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
      <div className={cn("flex flex-1 flex-col", tool.layout === "workspace" && "min-h-[calc(100dvh-6.25rem)]")}>
        <ToolHost key={tool.id} id={tool.id} next={nextTools(tool)} />
      </div>
      {related.length > 0 && <RelatedTools tool={tool} related={related} totalInCategory={group?.tools.length ?? related.length} />}
    </>
  );
}

function RelatedTools({ tool, related, totalInCategory }: { tool: ToolInfo; related: ToolInfo[]; totalInCategory: number }) {
  const lang = useLang();
  const messages = useMessages();
  const categoryName = messages.app.categories[tool.category];
  return (
    <section aria-labelledby="related-tools-heading" className="border-t px-5 py-8 sm:px-8">
      <div className="mx-auto grid max-w-5xl gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="related-tools-heading" className="text-sm font-semibold">
            {messages.app.nav.moreIn(categoryName)}
          </h2>
          <Link
            to={categoryPath(lang, tool.category)}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {messages.home.showAll(totalInCategory)}
            <ArrowRightIcon aria-hidden className="size-3.5" />
          </Link>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {related.map((other) => (
            <li key={other.id}>
              <Link
                to={toolHref(other, lang)}
                className="flex items-start gap-2.5 rounded-xl border bg-card p-3 transition-colors hover:border-foreground/20 hover:bg-muted/40"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                  <ToolIcon node={other.icon} className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{messages.tools[other.id].name}</span>
                  <span className="line-clamp-1 text-xs text-muted-foreground">{messages.tools[other.id].description}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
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
