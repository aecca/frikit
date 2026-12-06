import { ChevronRightIcon, LockKeyholeIcon } from "lucide-react";
import { data, Link } from "react-router";
import { FaqSection } from "~/components/faq-section";
import { ToolIcon } from "~/components/tool-icon";
import { allMessages } from "~/i18n/all.server";
import { useLang, useMessages } from "~/i18n/context";
import { faqsForCategory } from "~/lib/faq";
import { categoryAlternates, categoryFromPath, categoryPath, homePath, langFromRequest } from "~/lib/paths";
import { groups, toolHref } from "~/lib/registry";
import { categoryJsonLd, pageMeta } from "~/lib/seo.server";
import type { Route } from "./+types/category";

export function loader({ request }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const category = categoryFromPath(lang, new URL(request.url).pathname);
  if (!category) throw data(null, { status: 404 });
  const group = groups.find((item) => item.category === category);
  if (!group) throw data(null, { status: 404 });
  const messages = allMessages[lang];
  const t = messages.app;
  const name = t.categories[category];
  const description = `${t.categoryDescriptions[category]} ${t.seoSuffix}`;
  const path = categoryPath(lang, category);
  const faqs = faqsForCategory(lang, category);
  return {
    category,
    meta: pageMeta({
      lang,
      title: `${name} · frikit`,
      description,
      alternates: categoryAlternates(category),
      imagePath: `/og/${lang}-${category}.png`,
      imageAlt: `${name} · frikit`,
      jsonLd: categoryJsonLd({
        lang,
        name,
        description,
        path,
        homeName: t.nav.home,
        homeUrlPath: homePath(lang),
        tools: group.tools.map((tool) => ({
          name: messages.tools[tool.id].name,
          description: messages.tools[tool.id].description,
          path: toolHref(tool, lang),
        })),
        faqs,
      }),
    }),
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return loaderData.meta;
}

export default function CategoryPage({ loaderData }: Route.ComponentProps) {
  const lang = useLang();
  const messages = useMessages();
  const t = messages.app;
  const group = groups.find((item) => item.category === loaderData.category);
  if (!group) return null;
  const name = t.categories[group.category];
  const others = groups.filter((item) => item.category !== group.category);

  return (
    <>
      <header className="flex min-h-14 items-center gap-3 border-b px-5 sm:px-6">
        <nav aria-label={t.nav.breadcrumb} className="flex min-w-0 items-center gap-1.5 text-[15px]">
          <Link to={homePath(lang)} className="shrink-0 text-muted-foreground transition-colors hover:text-foreground">
            {t.nav.home}
          </Link>
          <ChevronRightIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          <h1 className="truncate font-semibold">{name}</h1>
          <span className="ml-1 shrink-0 text-[13px] text-muted-foreground tabular-nums">{group.tools.length}</span>
        </nav>
        <span className="ml-auto flex shrink-0 items-center gap-1.5 text-[13px] text-muted-foreground max-sm:hidden">
          <LockKeyholeIcon aria-hidden className="size-3.5" />
          {t.frame.local}
        </span>
      </header>
      <div className="mx-auto w-full max-w-5xl px-5 pt-6 pb-16 sm:px-8 sm:pt-8">
        <p className="mb-8 max-w-2xl text-pretty text-muted-foreground sm:text-[17px]">
          {t.categoryDescriptions[group.category]}
        </p>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {group.tools.map((tool) => {
            const texts = messages.tools[tool.id];
            return (
              <li key={tool.id}>
                <Link
                  to={toolHref(tool, lang)}
                  prefetch="intent"
                  className="flex h-full items-start gap-3 rounded-[14px] border bg-card p-3.5 transition-[border-color,box-shadow] hover:border-input hover:shadow-[0_6px_18px_-10px_oklch(0_0_0/25%)]"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-[9px] border bg-background">
                    <ToolIcon node={tool.icon} className="size-[18px] text-muted-foreground" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-foreground">{texts.name}</span>
                    <span className="mt-0.5 block text-[13.5px] leading-snug text-pretty text-muted-foreground">
                      {texts.description}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <FaqSection items={faqsForCategory(lang, group.category)} className="mt-12 border-t pt-8" />
        <nav aria-label={t.nav.otherCategories} className="mt-10 border-t pt-8">
          <h2 className="mb-3 text-sm font-medium text-muted-foreground">{t.nav.otherCategories}</h2>
          <ul className="flex flex-wrap gap-2">
            {others.map((other) => (
              <li key={other.category}>
                <Link
                  to={categoryPath(lang, other.category)}
                  prefetch="intent"
                  className="inline-flex items-center gap-1.5 rounded-lg border bg-card px-3 py-1.5 text-sm transition-colors hover:bg-accent"
                >
                  <span>{t.categories[other.category]}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{other.tools.length}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </>
  );
}
