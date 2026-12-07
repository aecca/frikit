import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "clabe",
  category: "documents",
  icon: "money",
  slug: { es: "validar-clabe", pt: "validar-clabe-mexico", en: "mexico-clabe-validator" },
  countries: ["MX"],
} satisfies ToolInfo;
