import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "rfc",
  category: "documents",
  icon: "address-book",
  slug: { es: "validar-rfc", pt: "validar-rfc-mexico", en: "mexico-rfc-validator" },
  countries: ["MX"],
} satisfies ToolInfo;
