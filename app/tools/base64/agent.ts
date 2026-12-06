import type { AgentTool } from "~/lib/agent";
import { decodeBase64, encodeText } from "~/lib/base64";
import type { Lang } from "~/lib/paths";
import { describeContent } from "./logic";

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "encode_base64",
      description:
        "Encodes text as Base64, reading it as UTF-8. Returns { base64 }. To encode a file, ask the person to open it on this page instead.",
      input: {
        type: "object",
        properties: {
          text: { type: "string", description: "The text to encode." },
          url_safe: {
            type: "boolean",
            default: false,
            description: "Use the URL-safe alphabet (- and _ instead of + and /) without = padding.",
          },
        },
        required: ["text"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.text !== "string") return { error: "Pass the text to encode in text, as a string." };
        return { base64: encodeText(input.text, input.url_safe === true ? "url" : "standard") };
      },
    },
    {
      name: "decode_base64",
      description:
        "Decodes Base64, standard or URL-safe, with or without padding, line breaks or a data: URL prefix. When the bytes are UTF-8 text, returns { text, type, bytes }. When they are a file, returns { text: null, type, extension, bytes } with the type found from its first bytes; the person can download that file from this page.",
      input: {
        type: "object",
        properties: { base64: { type: "string", description: "The Base64 text or data URL." } },
        required: ["base64"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.base64 !== "string") return { error: "Pass the Base64 in base64, as a string." };
        const decoded = decodeBase64(input.base64);
        if (!decoded.ok) {
          return {
            error:
              decoded.problem === "character"
                ? `This isn't Base64: "${decoded.found}" at position ${decoded.position} doesn't belong. Remove it or check that the text was copied whole.`
                : "A character is missing or extra. Check that the Base64 was copied whole.",
          };
        }
        const content = describeContent(decoded.bytes, decoded.declared);
        return content.text === null
          ? { text: null, type: content.mime, extension: content.extension, bytes: decoded.bytes.length }
          : { text: content.text, type: content.mime, bytes: decoded.bytes.length };
      },
    },
  ];
}
