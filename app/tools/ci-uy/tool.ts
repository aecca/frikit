import { ScanFace } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "ci-uy",
  category: "documents",
  icon: ScanFace,
  slug: { es: "validar-cedula-uruguay", pt: "validar-cedula-uruguai", en: "uruguay-ci-validator" },
} satisfies ToolInfo;
