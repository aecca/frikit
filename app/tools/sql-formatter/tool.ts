import { Database } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "sql-formatter",
  category: "data",
  icon: Database,
  slug: { es: "formatear-sql", pt: "formatar-sql", en: "sql-formatter" },
  layout: "workspace",
} satisfies ToolInfo;
