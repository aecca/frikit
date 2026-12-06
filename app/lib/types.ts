import type { IconNode } from "lucide";
import type { FileKind } from "./file-kinds";
import type { Localized } from "./paths";

export const categories = ["pdf", "images", "media", "text", "calculators", "documents", "generators", "dev"] as const;

export type Category = (typeof categories)[number];

export type ToolInfo = {
  id: string;
  category: Category;
  icon: IconNode;
  slug: Localized<string>;
  name: Localized<string>;
  description: Localized<string>;
  keywords: Localized<string[]>;
  input?: FileKind | FileKind[];
  output?: FileKind;
};

export type ToolCard = {
  id: string;
  icon: IconNode;
  href: string;
  name: string;
  description: string;
};

export type SearchableTool = ToolCard & { search: string; inputs: FileKind[] };

export function inputsOf(input: ToolInfo["input"]): FileKind[] {
  if (input === undefined) return [];
  return Array.isArray(input) ? input : [input];
}
