import { BookUser } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "rfc",
  category: "documents",
  icon: BookUser,
  slug: { es: "validar-rfc", pt: "validar-rfc-mexico", en: "mexico-rfc-validator" },
} satisfies ToolInfo;
