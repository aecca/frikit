import { Database } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "sql-playground",
  category: "dev",
  icon: Database,
  slug: { es: "explorador-sqlite-sql", pt: "explorador-sqlite-sql", en: "sqlite-sql-playground" },
  layout: "workspace",
} satisfies ToolInfo;
