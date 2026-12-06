import { Link } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "url-encoder",
  category: "dev",
  icon: Link,
  slug: { es: "codificar-url", pt: "codificar-url", en: "url-encode-decode" },
} satisfies ToolInfo;
