import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { buildWhatsAppUrl, isValidWhatsAppPhone, normalizeWhatsAppDigits } from "./logic";

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "create_whatsapp_link",
      description:
        "Builds a direct wa.me WhatsApp chat URL with an optional prefilled message. Accepts a full international phone number or a local number plus country calling code (e.g. '51', '52', '57'). Returns { valid, digits, url }.",
      input: {
        type: "object",
        properties: {
          phone: { type: "string", description: "Phone number (with or without + and spaces)." },
          dial_code: { type: "string", description: "Optional numeric country dial code such as '51', '52', or '55'." },
          message: { type: "string", description: "Optional prefilled message text." },
        },
        required: ["phone"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.phone !== "string") return { error: "Pass the phone number in phone, as a string." };
        const dial = typeof input.dial_code === "string" ? input.dial_code.replace(/\D/g, "") : "";
        const message = typeof input.message === "string" ? input.message : "";
        const digits = normalizeWhatsAppDigits(dial, input.phone);
        if (!isValidWhatsAppPhone(digits)) {
          return { valid: false, digits, error: "Phone number must have between 7 and 15 digits including country code." };
        }
        return { valid: true, digits, url: buildWhatsAppUrl(digits, message) };
      },
    },
  ];
}
