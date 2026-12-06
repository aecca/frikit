import { MonitorDot } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "screen-recorder",
  category: "media",
  icon: MonitorDot,
  slug: { es: "grabar-pantalla", pt: "gravar-tela", en: "screen-recorder" },
  name: { es: "Grabar pantalla", pt: "Gravar tela", en: "Screen recorder" },
  description: {
    es: "Graba la pantalla, una ventana o una pestaña, con o sin tu voz.",
    pt: "Grave a tela, uma janela ou uma aba, com ou sem a sua voz.",
    en: "Record a screen, window or tab, with or without your voice.",
  },
  keywords: {
    es: ["grabador de pantalla", "grabar la pantalla de la computadora", "grabar una pestaña", "capturar pantalla en video"],
    pt: ["gravador de tela", "gravar a tela do computador", "gravar uma aba", "capturar tela em vídeo"],
    en: ["record screen", "screen capture video", "record a tab", "screen recording"],
  },
  output: "video",
} satisfies ToolInfo;
