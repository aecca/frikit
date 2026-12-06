import { Mail } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool: ToolInfo = {
  id: "email-signature",
  category: "generators",
  icon: Mail,
  layout: "workspace",
  slug: {
    es: "firma-correo-y-utm",
    pt: "assinatura-email-e-utm",
    en: "email-signature-utm-builder",
  },
};
