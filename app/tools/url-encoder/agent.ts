import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { decodeUrl, encodeUrl, readQuery, splitUrl } from "./logic";

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "encode_url",
      description:
        "Percent-encodes text for a URL as UTF-8. By default it encodes a component, such as a parameter value, escaping every reserved character. With full_url it encodes a whole URL, keeping :/?#&= and existing %XX escapes as they are. Returns { encoded }.",
      input: {
        type: "object",
        properties: {
          text: { type: "string", description: "The text or URL to encode." },
          full_url: { type: "boolean", default: false, description: "Keep the structure of a whole URL." },
        },
        required: ["text"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.text !== "string") return { error: "Pass the text to encode in text, as a string." };
        return { encoded: encodeUrl(input.text, input.full_url === true) };
      },
    },
    {
      name: "decode_url",
      description:
        "Decodes percent-encoded URL text. Escapes that are not valid UTF-8 are read as Latin-1, and a % that starts no escape stays as it is. Returns { decoded }.",
      input: {
        type: "object",
        properties: {
          text: { type: "string", description: "The encoded text or URL." },
          plus_as_space: {
            type: "boolean",
            default: true,
            description: "Read + as a space, as in form data and most query strings.",
          },
        },
        required: ["text"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.text !== "string") return { error: "Pass the text to decode in text, as a string." };
        return { decoded: decodeUrl(input.text, input.plus_as_space !== false) };
      },
    },
    {
      name: "parse_url",
      description:
        "Splits a URL into its parts without changing it: scheme, user, host, port, path, query and fragment (null when absent; path and fragment decoded), plus params, the decoded name and value of each query parameter in order. Also takes an address without a scheme, such as example.com/a, or a bare query string such as a=1&b=2.",
      input: {
        type: "object",
        properties: { url: { type: "string", description: "The URL." } },
        required: ["url"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.url !== "string" || !input.url.trim()) return { error: "Pass the URL in url, as a string." };
        const parts = splitUrl(input.url);
        return {
          scheme: parts.scheme,
          user: parts.user === null ? null : decodeUrl(parts.user, false),
          host: parts.host,
          port: parts.port === null ? null : Number(parts.port),
          path: decodeUrl(parts.path, false),
          query: parts.query,
          fragment: parts.fragment === null ? null : decodeUrl(parts.fragment, false),
          params: readQuery(parts.query ?? "").map(({ name, value }) => ({ name, value })),
        };
      },
    },
  ];
}
