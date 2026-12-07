import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "sql-formatter",
  category: "data",
  icon: "database",
  slug: { es: "formatear-sql", pt: "formatar-sql", en: "sql-formatter" },
} satisfies ToolInfo;
