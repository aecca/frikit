import type { Messages } from "~/i18n/es";
import type { Country } from "./country";
import type { FileKind } from "./file-kinds";
import type { ToolGlyph } from "./glyphs";
import type { Localized } from "./paths";

export const categories = ["pdf", "images", "media", "text", "data", "calculators", "documents", "generators", "dev"] as const;

export type Category = (typeof categories)[number];

export type ToolId = keyof Messages["tools"];

export type ToolInfo = {
  id: ToolId;
  category: Category;
  icon: ToolGlyph;
  slug: Localized<string>;
  input?: FileKind | FileKind[];
  output?: FileKind;
  layout?: "workspace";
  countries?: readonly Country[];
};

export function inputsOf(input: ToolInfo["input"]): FileKind[] {
  if (input === undefined) return [];
  return Array.isArray(input) ? input : [input];
}
