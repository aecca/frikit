import { ArrowDownAZ } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "sort-lines",
  category: "text",
  icon: ArrowDownAZ,
  slug: { es: "ordenar-alfabeticamente", pt: "ordem-alfabetica", en: "sort-alphabetically" },
} satisfies ToolInfo;
