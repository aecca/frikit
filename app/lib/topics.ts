import type { Localized } from "./paths";
import type { ToolId } from "./types";

type TopicEntry = { name?: string | Localized<string>; tools: readonly ToolId[] };

export const hubMinimum = 3;

export const topics = {
  video: {
    name: { es: "Video", pt: "Vídeo", en: "Video" },
    tools: [
      "video-compress",
      "video-trim",
      "video-convert",
      "video-to-mp3",
      "video-merge",
      "video-mute",
      "video-to-gif",
      "screen-recorder",
      "audio-transcribe",
    ],
  },
  audio: {
    name: { es: "Audio", pt: "Áudio", en: "Audio" },
    tools: ["audio-convert", "video-to-mp3", "audio-trim", "audio-merge", "audio-denoise", "audio-transcribe", "voice-recorder", "video-mute"],
  },
  excel: { name: "Excel", tools: ["table-viewer", "pdf-to-excel", "invoice-xml", "csv-json"] },
  factura: {
    name: { es: "Facturas", pt: "Faturas", en: "Invoices" },
    tools: ["invoice-xml", "invoice-generator", "number-to-words", "vat-calculator"],
  },
  password: {
    name: { es: "Contraseñas", pt: "Senhas", en: "Passwords" },
    tools: ["password-generator", "pdf-protect", "pdf-unlock"],
  },
  whatsapp: { name: "WhatsApp", tools: ["whatsapp-link", "audio-convert", "audio-transcribe", "video-compress", "qr-code"] },
  uuid: { tools: ["uuid-generator"] },
  guid: { tools: ["uuid-generator"] },
  base64: { tools: ["base64"] },
  hash: { tools: ["hash-generator"] },
  md5: { tools: ["hash-generator"] },
  sha256: { tools: ["hash-generator"] },
  jwt: { tools: ["jwt-decoder"] },
  regex: { tools: ["regex-tester"] },
  sql: { tools: ["sql-formatter"] },
  yaml: { tools: ["data-converter"] },
  toml: { tools: ["data-converter"] },
  xml: { tools: ["invoice-xml"] },
  cfdi: { tools: ["invoice-xml"] },
  timestamp: { tools: ["timestamp-converter"] },
  epoch: { tools: ["timestamp-converter"] },
  favicon: { tools: ["favicon-generator"] },
  color: { tools: ["color-converter", "image-palette"] },
  markdown: { tools: ["markdown-latex"] },
  latex: { tools: ["markdown-latex"] },
  ocr: { tools: ["image-to-text", "pdf-ocr"] },
  zip: { tools: ["zip-files"] },
  gif: { tools: ["video-to-gif"] },
  exif: { tools: ["image-metadata"] },
  avif: { tools: ["image-convert", "image-compress"] },
  firma: { tools: ["pdf-sign"] },
  iva: { tools: ["vat-calculator"] },
  igv: { tools: ["vat-calculator"] },
  ruc: { tools: ["ruc", "cedula-ec"] },
  rfc: { tools: ["rfc"] },
  curp: { tools: ["curp"] },
  clabe: { tools: ["clabe"] },
  cuit: { tools: ["cuit"] },
  cuil: { tools: ["cuit"] },
  cbu: { tools: ["cbu"] },
  cvu: { tools: ["cbu"] },
  nit: { tools: ["nit"] },
  rut: { tools: ["rut"] },
  cpf: { tools: ["cpf"] },
  cnpj: { tools: ["cnpj"] },
} as const satisfies Record<string, TopicEntry>;

export type Topic = keyof typeof topics;

type ToolsOf<T extends Topic> = (typeof topics)[T]["tools"];

export type HubTopic = { [T in Topic]: ToolsOf<T> extends readonly [unknown, unknown, unknown, ...unknown[]] ? T : never }[Topic];

const allTopics = Object.keys(topics) as Topic[];

export function isHubTopic(topic: Topic): topic is HubTopic {
  return topics[topic].tools.length >= hubMinimum;
}

export const hubTopics: HubTopic[] = allTopics.filter(isHubTopic);

export const shortcutTopics: Topic[] = allTopics.filter((topic) => !isHubTopic(topic));

export function topicTools(topic: Topic): readonly ToolId[] {
  return topics[topic].tools;
}
