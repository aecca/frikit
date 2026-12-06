import { Binary } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "base64",
  category: "dev",
  icon: Binary,
  slug: { es: "codificar-base64", pt: "codificar-base64", en: "base64-encode-decode" },
  output: "image",
} satisfies ToolInfo;
