import { FileUser } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "curp",
  category: "documents",
  icon: FileUser,
  slug: { es: "validar-curp", pt: "validar-curp-mexico", en: "mexico-curp-validator" },
} satisfies ToolInfo;
