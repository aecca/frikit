import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "email-signature",
  category: "generators",
  icon: "envelope-simple",
  layout: "workspace",
  slug: {
    es: "firma-correo-y-utm",
    pt: "assinatura-email-e-utm",
    en: "email-signature-utm-builder",
  },
} satisfies ToolInfo;
