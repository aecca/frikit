import type { Lang } from "./paths";

export type FaqItem = { question: string; answer: string };

export function faqHeading(lang: Lang) {
  return lang === "es" ? "Preguntas frecuentes" : lang === "pt" ? "Perguntas frequentes" : "Frequently asked questions";
}
