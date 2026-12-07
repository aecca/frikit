import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "curp",
  category: "documents",
  icon: "user-rectangle",
  slug: { es: "validar-curp", pt: "validar-curp-mexico", en: "mexico-curp-validator" },
  countries: ["MX"],
} satisfies ToolInfo;
