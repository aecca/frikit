import { MessageCircle } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "whatsapp-link",
  category: "generators",
  icon: MessageCircle,
  slug: { es: "enlace-whatsapp", pt: "link-whatsapp", en: "whatsapp-link" },
} satisfies ToolInfo;
