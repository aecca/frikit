import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "ci-uy",
  category: "documents",
  icon: "user-focus",
  slug: { es: "validar-cedula-uruguay", pt: "validar-cedula-uruguai", en: "uruguay-ci-validator" },
  countries: ["UY"],
} satisfies ToolInfo;
