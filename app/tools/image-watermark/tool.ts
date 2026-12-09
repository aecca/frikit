import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-watermark",
  category: "images",
  icon: "stamp",
  slug: { es: "marca-de-agua", pt: "marca-dagua", en: "watermark-image" },
  input: "image",
  output: "image",
  layout: "workspace",
  internet: "first-use",
  sample: ["paisaje.jpg"],
} satisfies ToolInfo;
