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

const creditsSlug: Localized<string> = { es: "creditos", pt: "creditos", en: "credits" };

export function creditsPath(lang: Lang) {
  return localPath(lang, creditsSlug[lang]);
}

export function toolPath(lang: Lang, slug: string) {
  return localPath(lang, slug);
}

export function langFromRequest(request: Request) {
  return langFromPath(new URL(request.url).pathname.replace(/\.data$/, ""));
}

export const langNames: Localized<string> = { es: "Español", pt: "Português", en: "English" };

export const htmlLang: Localized<string> = { es: "es", pt: "pt-BR", en: "en" };
