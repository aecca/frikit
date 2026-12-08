import type { MetaDescriptor } from "react-router";
import { allMessages } from "~/i18n/all.server";
import type { FaqItem } from "./faq";
import { htmlLang, langs, type Lang, type Localized } from "./paths";
import type { Category } from "./types";

export const siteUrl = "https://frikit.app";

const ogLocale: Record<Lang, string> = { es: "es_LA", pt: "pt_BR", en: "en_US" };

const titleIntent: Localized<string> = { es: "online gratis", pt: "online grátis", en: "online for free" };

const shortSuffix: Localized<string> = {
  es: "Gratis y sin subir archivos.",
  pt: "Grátis e sem enviar arquivos.",
  en: "Free, and your files stay on your device.",
};

export const titleLimit = 60;

export const descriptionLimit = 155;

export function toolTitle(lang: Lang, name: string) {
  const title = `${name} ${titleIntent[lang]} · frikit`;
  return title.length <= titleLimit ? title : `${name} · frikit`;
}

export function metaDescription(lang: Lang, text: string) {
  const full = `${text} ${allMessages[lang].app.seoSuffix}`;
  return full.length <= descriptionLimit ? full : `${text} ${shortSuffix[lang]}`;
}

function hreflangs(lang: Lang) {
  return [...new Set([htmlLang[lang], lang])];
}

const appCategory: Record<Category, string> = {
  pdf: "UtilitiesApplication",
  images: "MultimediaApplication",
  media: "MultimediaApplication",
  text: "UtilitiesApplication",
  data: "UtilitiesApplication",
  calculators: "UtilitiesApplication",
  documents: "BusinessApplication",
  generators: "UtilitiesApplication",
  dev: "DeveloperApplication",
};

type JsonLd = Record<string, unknown>;

export function pageMeta({
  lang,
  title,
  description,
  alternates,
  imagePath,
  imageAlt,
  robots = "index, follow, max-image-preview:large",
  jsonLd,
}: {
  lang: Lang;
  title: string;
  description: string;
  alternates: Partial<Localized<string>>;
  imagePath?: string;
  imageAlt?: string;
  robots?: string;
  jsonLd?: JsonLd[];
}): MetaDescriptor[] {
  const own = alternates[lang];
  if (own === undefined) throw new Error(`No ${lang} address for ${title}`);
  const present = langs.filter((other) => alternates[other] !== undefined);
  const url = siteUrl + own;
  const image = `${siteUrl}${imagePath ?? `/og/${lang}.png`}`;
  const alt = imageAlt ?? `frikit: ${allMessages[lang].app.homeTitle.toLowerCase()}`;
  return [
    { title },
    { name: "description", content: description },
    { name: "robots", content: robots },
    { tagName: "link", rel: "canonical", href: url },
    ...present.flatMap((other) =>
      hreflangs(other).map((code) => ({ tagName: "link", rel: "alternate", hrefLang: code, href: siteUrl + alternates[other] })),
    ),
    { tagName: "link", rel: "alternate", hrefLang: "x-default", href: siteUrl + (alternates.es ?? own) },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "frikit" },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:url", content: url },
    { property: "og:locale", content: ogLocale[lang] },
    ...present.filter((other) => other !== lang).map((other) => ({ property: "og:locale:alternate", content: ogLocale[other] })),
    { property: "og:image", content: image },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:image:alt", content: alt },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: image },
    { name: "twitter:image:alt", content: alt },
    ...(jsonLd ?? []).map((schema) => ({ "script:ld+json": schema })),
  ];
}

export function faqJsonLd(items: FaqItem[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: siteUrl + item.path,
    })),
  };
}

export function websiteJsonLd({
  lang,
  path,
  description,
  categories,
}: {
  lang: Lang;
  path: string;
  description: string;
  categories: { name: string; path: string }[];
}): JsonLd[] {
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "frikit",
      url: siteUrl + path,
      inLanguage: htmlLang[lang],
      description,
      license: "https://www.gnu.org/licenses/agpl-3.0.html",
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: categories.map((category, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: category.name,
        url: siteUrl + category.path,
      })),
    },
  ];
}

export function categoryJsonLd({
  lang,
  name,
  description,
  path,
  homeName,
  homeUrlPath,
  tools,
  faqs,
}: {
  lang: Lang;
  name: string;
  description: string;
  path: string;
  homeName: string;
  homeUrlPath: string;
  tools: { name: string; path: string; description: string }[];
  faqs?: FaqItem[];
}): JsonLd[] {
  return [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name,
      url: siteUrl + path,
      description,
      inLanguage: htmlLang[lang],
      mainEntity: {
        "@type": "ItemList",
        itemListElement: tools.map((tool, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: tool.name,
          description: tool.description,
          url: siteUrl + tool.path,
        })),
      },
    },
    breadcrumbJsonLd([
      { name: homeName, path: homeUrlPath },
      { name, path },
    ]),
    ...(faqs && faqs.length > 0 ? [faqJsonLd(faqs)] : []),
  ];
}

export function toolJsonLd({
  lang,
  name,
  description,
  path,
  category,
  categoryName,
  categoryUrlPath,
  homeName,
  homeUrlPath,
  keywords,
  faqs,
}: {
  lang: Lang;
  name: string;
  description: string;
  path: string;
  category: Category;
  categoryName: string;
  categoryUrlPath: string;
  homeName: string;
  homeUrlPath: string;
  keywords: string[];
  faqs?: FaqItem[];
}): JsonLd[] {
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name,
      url: siteUrl + path,
      description,
      inLanguage: htmlLang[lang],
      applicationCategory: appCategory[category],
      operatingSystem: "Any",
      isAccessibleForFree: true,
      keywords: keywords.join(", "),
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
    breadcrumbJsonLd([
      { name: homeName, path: homeUrlPath },
      { name: categoryName, path: categoryUrlPath },
      { name, path },
    ]),
    ...(faqs && faqs.length > 0 ? [faqJsonLd(faqs)] : []),
  ];
}
