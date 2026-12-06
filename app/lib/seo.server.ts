import type { MetaDescriptor } from "react-router";
import { allMessages } from "~/i18n/all.server";
import { langs, type Lang, type Localized } from "./paths";

export const siteUrl = "https://frikit.app";

const ogLocale: Record<Lang, string> = { es: "es_419", pt: "pt_BR", en: "en_US" };

export function pageMeta({
  lang,
  title,
  description,
  alternates,
}: {
  lang: Lang;
  title: string;
  description: string;
  alternates: Localized<string>;
}): MetaDescriptor[] {
  const url = siteUrl + alternates[lang];
  return [
    { title },
    { name: "description", content: description },
    { tagName: "link", rel: "canonical", href: url },
    ...langs.map((other) => ({ tagName: "link", rel: "alternate", hrefLang: other, href: siteUrl + alternates[other] })),
    { tagName: "link", rel: "alternate", hrefLang: "x-default", href: siteUrl + alternates.es },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "frikit" },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:url", content: url },
    { property: "og:locale", content: ogLocale[lang] },
    { property: "og:image", content: `${siteUrl}/og/${lang}.png` },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:image:alt", content: `frikit: ${allMessages[lang].app.homeTitle.toLowerCase()}` },
    { name: "twitter:card", content: "summary_large_image" },
  ];
}
