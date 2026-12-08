import type { FaqItem } from "~/lib/faq";
import type { Format } from "~/lib/formats";
import type { Lang } from "~/lib/paths";
import type { HubTopicIn } from "~/lib/topics";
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

export type HubCopy<L extends Lang> = {
  home: HomeCopy;
  formats: Record<Format, KeywordCopy>;
  topics: Record<HubTopicIn<L>, KeywordCopy>;
  categories: Record<Category, CategoryCopy>;
};
