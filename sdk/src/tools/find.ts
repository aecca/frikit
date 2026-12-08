import { type FileKind, fileKinds } from "~/lib/file-kinds";
import { type Lang, langs } from "~/lib/paths";
import { FrikitError, type ToolSpec } from "../contract";

function isKind(value: unknown): value is FileKind {
  return fileKinds.some((kind) => kind === value);
}

function isLang(value: unknown): value is Lang {
  return langs.some((lang) => lang === value);
}

export function findToolsTool(here: (id: string) => string[]): ToolSpec {
  return {
    name: "find_tools",
    version: "1.0.0",
    title: "Find frikit tools",
    description:
      "Searches all of frikit's tools, also the ones that only run in a browser at frikit.app. Returns each tool's id, name, description, the kind of file it takes and gives, its page (url) and here: the tools of this server that do its job on this computer. When here is empty, the tool only runs in a browser: send the person to its url, where it also runs on their device without uploading files. Leave query empty to list every tool.",
    input: {
      type: "object",
      properties: {
        query: { type: "string", description: "Words to look for, in Spanish, Portuguese or English." },
        takes: { enum: [...fileKinds], description: "Only tools that open this kind of file." },
        lang: { enum: [...langs], default: "es", description: "Language of the names, descriptions and pages." },
      },
    },
    output: {
      type: "object",
      properties: {
        tools: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              name: { type: "string" },
              description: { type: "string" },
              takes: { type: "array", items: { enum: [...fileKinds] } },
              gives: { anyOf: [{ enum: [...fileKinds] }, { type: "null" }] },
              url: { type: "string" },
              here: { type: "array", items: { type: "string" } },
            },
            required: ["id", "name", "description", "takes", "gives", "url", "here"],
          },
        },
      },
      required: ["tools"],
    },
    writesFiles: false,
    needs: [],
    limits: { timeoutMs: 10_000 },
    run: async (input) => {
      if (input.query !== undefined && typeof input.query !== "string") throw new FrikitError("invalid_input", "Send query as text, or leave it out.");
      if (input.takes !== undefined && !isKind(input.takes)) {
        throw new FrikitError("invalid_input", `Set takes to one of ${fileKinds.join(", ")}, or leave it out.`);
      }
      const lang = input.lang ?? "es";
      if (!isLang(lang)) throw new FrikitError("invalid_input", "Set lang to es, pt or en.");
      const { catalog, findTools, webUrl } = await import("../catalog");
      const found = findTools(await catalog(), lang, input.query ?? "", input.takes);
      return { tools: found.map(({ path, ...tool }) => ({ ...tool, url: webUrl(path), here: here(tool.id) })) };
    },
  };
}
