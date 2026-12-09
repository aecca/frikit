import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "heic-to-jpg",
  category: "images",
  icon: "device-mobile-camera",
  slug: { es: "heic-a-jpg", pt: "heic-para-jpg", en: "heic-to-jpg" },
  input: "image",
  output: "image",
  layout: "workspace",
  internet: "first-use",
  sample: ["paisaje.heic", "ciudad.heic"],
} satisfies ToolInfo;
