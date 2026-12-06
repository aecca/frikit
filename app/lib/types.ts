import type { IconNode } from "lucide";
import type { Messages } from "~/i18n/es";
import type { FileKind } from "./file-kinds";
import type { Localized } from "./paths";

export const categories = ["pdf", "images", "media", "text", "data", "calculators", "documents", "generators", "dev"] as const;

export type Category = (typeof categories)[number];

export type ToolId = keyof Messages["tools"];

export type ToolInfo = {
  id: ToolId;
  category: Category;
  icon: IconNode;
  slug: Localized<string>;
  input?: FileKind | FileKind[];
  output?: FileKind;
  layout?: "workspace";
};

export function inputsOf(input: ToolInfo["input"]): FileKind[] {
  if (input === undefined) return [];
  return Array.isArray(input) ? input : [input];
}
