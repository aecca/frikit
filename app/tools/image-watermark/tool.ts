import { Stamp } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-watermark",
  category: "images",
  icon: Stamp,
  slug: { es: "marca-de-agua", pt: "marca-dagua", en: "watermark-image" },
  input: "image",
  output: "image",
  layout: "workspace",
} satisfies ToolInfo;
