import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "qr-scanner",
  category: "generators",
  icon: "scan",
  slug: { es: "lector-qr", pt: "leitor-qr-code", en: "qr-code-scanner" },
  layout: "workspace",
  input: "image",
  internet: "first-use",
  sample: ["qr-wifi.png"],
} satisfies ToolInfo;
