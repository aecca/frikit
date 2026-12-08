import type { Category } from "./types";

export const langs = ["es", "pt", "en"] as const;

export type Lang = (typeof langs)[number];

export type Localized<T> = Record<Lang, T>;

export function byLang<T>(make: (lang: Lang) => T): Localized<T> {
  return { es: make("es"), pt: make("pt"), en: make("en") };
}

export function langFromPath(pathname: string): Lang {
  const first = pathname.split("/")[1];
  return first === "pt" || first === "en" ? first : "es";
}

export function homePath(lang: Lang) {
  return lang === "es" ? "/" : `/${lang}`;
}

export function localPath(lang: Lang, path: string) {
  return lang === "es" ? `/${path}` : `/${lang}/${path}`;
}

export const sitePageSlugs = {
  credits: { es: "creditos", pt: "creditos", en: "credits" },
  privacy: { es: "privacidad", pt: "privacidade", en: "privacy" },
  settings: { es: "ajustes", pt: "ajustes", en: "settings" },
} satisfies Record<string, Localized<string>>;

export type SitePage = keyof typeof sitePageSlugs;

export const sitePages = Object.keys(sitePageSlugs) as SitePage[];

export function sitePagePath(page: SitePage, lang: Lang) {
  return localPath(lang, sitePageSlugs[page][lang]);
}

export function sitePageAt(lang: Lang, pathname: string): SitePage | undefined {
  const clean = pathname.replace(/\.data$/, "").replace(/(.)\/+$/, "$1");
  return sitePages.find((page) => sitePagePath(page, lang) === clean);
}

export function creditsPath(lang: Lang) {
  return sitePagePath("credits", lang);
}

export function privacyPath(lang: Lang) {
  return sitePagePath("privacy", lang);
}

export function settingsPath(lang: Lang) {
  return sitePagePath("settings", lang);
}

export const categorySlugs: Record<Category, Localized<string>> = {
  pdf: { es: "pdf", pt: "pdf", en: "pdf" },
  images: { es: "imagenes", pt: "imagens", en: "images" },
  media: { es: "video-y-audio", pt: "video-e-audio", en: "video-and-audio" },
  text: { es: "texto", pt: "texto", en: "text" },
  data: { es: "datos-y-archivos", pt: "dados-e-arquivos", en: "data-and-files" },
  calculators: { es: "calculadoras", pt: "calculadoras", en: "calculators" },
  documents: { es: "documentos", pt: "documentos", en: "documents" },
  generators: { es: "generadores", pt: "geradores", en: "generators" },
  dev: { es: "programacion", pt: "programacao", en: "developer" },
};

export function categorySlug(category: Category, lang: Lang) {
  return categorySlugs[category][lang];
}

export function categoryPath(lang: Lang, category: Category) {
  return localPath(lang, categorySlugs[category][lang]);
}

export function categoryAlternates(category: Category): Localized<string> {
  return byLang((lang) => categoryPath(lang, category));
}

export function findCategory(lang: Lang, slug: string | undefined): Category | undefined {
  if (!slug) return undefined;
  for (const [category, slugs] of Object.entries(categorySlugs) as [Category, Localized<string>][]) {
    if (slugs[lang] === slug) return category;
  }
  return undefined;
}

export function categoryFromPath(lang: Lang, pathname: string): Category | undefined {
  const clean = pathname.replace(/\.data$/, "").replace(/\/+$/, "");
  const parts = clean.split("/").filter(Boolean);
  const slug = lang === "es" ? (parts.length === 1 ? parts[0] : undefined) : parts.length === 2 ? parts[1] : undefined;
  return findCategory(lang, slug);
}

export function toolPath(lang: Lang, slug: string) {
  return localPath(lang, slug);
}

export function langFromRequest(request: Request) {
  return langFromPath(new URL(request.url).pathname.replace(/\.data$/, ""));
}

export const langNames: Localized<string> = { es: "Español", pt: "Português", en: "English" };

export const htmlLang: Localized<string> = { es: "es", pt: "pt-BR", en: "en" };
