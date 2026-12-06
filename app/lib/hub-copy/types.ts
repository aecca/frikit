import type { FaqItem } from "~/lib/faq";
import type { Format } from "~/lib/formats";
import type { Category } from "~/lib/types";

export type FormatCopy = {
  title: string;
  description: string;
  h1: string;
  lead: string;
  faqs: FaqItem[];
};

export type CategoryCopy = {
  title: string;
  h1: string;
};

export type HubCopy = {
  formats: Record<Format, FormatCopy>;
  categories: Record<Category, CategoryCopy>;
};
