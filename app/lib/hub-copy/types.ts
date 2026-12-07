import type { FaqItem } from "~/lib/faq";
import type { Format } from "~/lib/formats";
import type { HubTopic } from "~/lib/topics";
import type { Category } from "~/lib/types";

export type KeywordCopy = {
  title: string;
  description: string;
  h1: string;
  lead: string;
  faqs: FaqItem[];
};

export type HomeCopy = {
  title: string;
  description: string;
};

export type CategoryCopy = {
  title: string;
  h1: string;
};

export type HubCopy = {
  home: HomeCopy;
  formats: Record<Format, KeywordCopy>;
  topics: Record<HubTopic, KeywordCopy>;
  categories: Record<Category, CategoryCopy>;
};
