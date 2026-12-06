import { cn } from "cn";
import { ChevronRightIcon, LockKeyholeIcon, StarIcon } from "lucide-react";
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
  const lang = useLang();
  const messages = useMessages();
  const t = messages.app;
  const tool = toolById(loaderData.id);
  const texts = messages.tools[tool.id];
  const categoryName = t.categories[tool.category];
  const categoryHref = categoryPath(lang, tool.category);
  const siblings = (groups.find((group) => group.category === tool.category)?.tools ?? []).filter((other) => other.id !== tool.id);
  const related = siblings.slice(0, 6);

  useEffect(() => rememberVisit(tool.id), [tool.id]);

  return (
    <>
      <header className="flex min-h-14 items-center gap-3 border-b px-5 sm:px-6">
        <nav aria-label={t.nav.breadcrumb} className="flex min-w-0 items-center gap-1.5 text-[15px]">
          <Link
            to={homePath(lang)}
            className="shrink-0 text-muted-foreground transition-colors hover:text-foreground max-md:hidden"
          >
            {t.nav.home}
          </Link>
          <ChevronRightIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground max-md:hidden" />
          <Link
            to={categoryHref}
            className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
          >
            {categoryName}
          </Link>
          <ChevronRightIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          <h1 className="truncate font-semibold">{texts.name}</h1>
        </nav>
        <Star id={tool.id} />
        <span className="ml-auto flex shrink-0 items-center gap-1.5 text-[13px] text-muted-foreground max-sm:hidden">
          <LockKeyholeIcon aria-hidden className="size-3.5" />
          {t.frame.local}
        </span>
      </header>
      <div className="mx-auto w-full max-w-5xl px-5 pt-6 pb-16 sm:px-8 sm:pt-8">
        <p className="mb-8 max-w-2xl text-pretty text-muted-foreground sm:text-[17px]">{texts.description}</p>
        <ToolHost key={tool.id} id={tool.id} next={nextTools(tool)} />
        {related.length > 0 && (
          <section aria-labelledby="related-tools-heading" className="mt-14 border-t pt-8">
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h2 id="related-tools-heading" className="text-[15px] font-semibold tracking-[-0.01em]">
                {t.nav.moreIn(categoryName)}
              </h2>
              {siblings.length > related.length && (
                <Link
                  to={categoryHref}
                  prefetch="intent"
                  className="text-[13px] text-muted-foreground transition-colors hover:text-foreground"
                >
                  {messages.home.showAll(siblings.length + 1)}
                </Link>
              )}
            </div>
            <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((other) => {
                const otherTexts = messages.tools[other.id];
                return (
                  <li key={other.id}>
                    <Link
                      to={toolHref(other, lang)}
                      prefetch="intent"
                      className="flex h-full items-start gap-2.5 rounded-[12px] border bg-card p-3 transition-[border-color,box-shadow] hover:border-input hover:shadow-[0_6px_18px_-10px_oklch(0_0_0/25%)]"
                    >
                      <ToolIcon node={other.icon} className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-foreground">{otherTexts.name}</span>
                        <span className="mt-0.5 line-clamp-2 block text-[12.5px] leading-snug text-muted-foreground">
                          {otherTexts.description}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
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
      className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    >
      <StarIcon className={cn("size-4", starred && "fill-brand text-brand")} />
    </button>
  );
}
