import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "sql-playground",
  category: "dev",
  icon: "terminal-window",
  slug: { es: "explorador-sqlite-sql", pt: "explorador-sqlite-sql", en: "sqlite-sql-playground" },
  layout: "workspace",
  internet: "first-use",
} satisfies ToolInfo;
