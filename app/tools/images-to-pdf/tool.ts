import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "images-to-pdf",
  category: "pdf",
  icon: "file-image",
  slug: { es: "jpg-a-pdf", pt: "jpg-para-pdf", en: "jpg-to-pdf" },
  input: "image",
  output: "pdf",
  layout: "workspace",
  internet: "first-use",
  sample: ["paisaje.jpg", "ciudad.jpg"],
} satisfies ToolInfo;
