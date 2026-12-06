import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { qrSvg, whatsappLink, type WifiSecurity, wifiText } from "./logic";

const kinds = ["text", "wifi", "whatsapp"] as const;
const securities: WifiSecurity[] = ["WPA", "WEP", "nopass"];
const hex = /^#[0-9a-f]{6}$/i;

type Kind = (typeof kinds)[number];

function isKind(value: unknown): value is Kind {
  return kinds.some((kind) => kind === value);
}

function isSecurity(value: unknown): value is WifiSecurity {
  return securities.some((security) => security === value);
}

function filled(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function contentOf(kind: Kind, input: Record<string, unknown>): { content: string } | { error: string } {
  if (kind === "text") {
    if (!filled(input.text)) return { error: "Send the link or text to encode in text, or set kind to wifi or whatsapp." };
    return { content: input.text.trim() };
  }
  if (kind === "wifi") {
    if (!filled(input.ssid)) return { error: "Send the network name in ssid." };
    const security = input.security ?? "WPA";
    if (!isSecurity(security)) return { error: "Set security to WPA, WEP or nopass." };
    const hidden = input.hidden ?? false;
    if (typeof hidden !== "boolean") return { error: "Set hidden to true or false, or leave it out." };
    const password = security === "nopass" ? "" : input.password;
    if (security !== "nopass" && !filled(password)) {
      return { error: "Send the network password in password, or set security to nopass for an open network." };
    }
    return { content: wifiText({ ssid: input.ssid, password: typeof password === "string" ? password : "", security, hidden }) };
  }
  const digits = typeof input.phone === "string" ? input.phone.replace(/\D/g, "") : "";
  if (digits.length < 7 || digits.length > 15) {
    return { error: "Send phone with its country code, like +51 987 654 321: from 7 to 15 digits." };
  }
  if (input.message !== undefined && typeof input.message !== "string") return { error: "Send message as text, or leave it out." };
  return { content: whatsappLink(digits, input.message ?? "") };
}

function colorOf(value: unknown, name: string, fallback: string): string | { error: string } {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !hex.test(value)) return { error: `Set ${name} to a color written as #rrggbb, like ${fallback}.` };
  return value.toLowerCase();
}

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "create_qr_code",
      description:
        "Makes a QR code as SVG markup, like this page: for a link or any text, to join a Wi-Fi network, or to open a WhatsApp chat with a number. It uses medium error correction and holds up to 2,331 characters of plain text, about half that with accents or emoji. Returns svg (a square image whose viewBox is modules units wide, quiet zone included; scale it by whole numbers to keep the edges sharp), content (exactly what the code holds: the text, a WIFI: string or a wa.me link), modules, kind, color and background. The person can also download it as PNG or SVG from the page.",
      input: {
        type: "object",
        properties: {
          kind: {
            type: "string",
            enum: kinds,
            default: "text",
            description: "text for a link or any text, wifi to join a network, whatsapp to open a chat.",
          },
          text: { type: "string", description: "For text: the link or text to encode, like https://example.com." },
          ssid: { type: "string", description: "For wifi: the network name, exactly as it appears on the phone." },
          password: { type: "string", description: "For wifi: the network password. Left out when security is nopass." },
          security: {
            type: "string",
            enum: securities,
            default: "WPA",
            description: "For wifi: WPA (also covers WPA2 and WPA3), WEP, or nopass for an open network.",
          },
          hidden: { type: "boolean", default: false, description: "For wifi: true when the network doesn't show its name." },
          phone: {
            type: "string",
            description: "For whatsapp: the number with its country code, like +51 987 654 321. Anything but digits is ignored.",
          },
          message: { type: "string", description: "For whatsapp: an optional message that the chat starts with." },
          color: {
            type: "string",
            pattern: hex.source,
            default: "#000000",
            description: "The color of the code, as #rrggbb. Keep it much darker than the background so phones can read it.",
          },
          background: { type: "string", pattern: hex.source, default: "#ffffff", description: "The background color, as #rrggbb." },
        },
      },
      readOnly: true,
      run: (input) => {
        const kind = input.kind ?? "text";
        if (!isKind(kind)) return { error: "Set kind to text, wifi or whatsapp." };
        const made = contentOf(kind, input);
        if ("error" in made) return made;
        const color = colorOf(input.color, "color", "#000000");
        if (typeof color !== "string") return color;
        const background = colorOf(input.background, "background", "#ffffff");
        if (typeof background !== "string") return background;
        try {
          const { svg, size } = qrSvg(made.content, { color, background });
          return { svg, content: made.content, modules: size, kind, color, background };
        } catch {
          return {
            error: "That is too much for one QR code. Shorten it to at most 2,331 characters of plain text, for example with a shorter link.",
          };
        }
      },
    },
  ];
}
