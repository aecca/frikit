import { fileKinds, type FileKind } from "./file-kinds";
import { langFromPath, type Lang } from "./paths";
import { matchesAll, queryWords } from "./search";
import { loadToolEntries, searchText, type ToolEntry } from "./tool-entries";

type Schema = Record<string, unknown>;

export type AgentTool = {
  name: string;
  description: string;
  input?: Schema;
  readOnly?: boolean;
  run: (input: Record<string, unknown>, signal: AbortSignal) => unknown;
};

type ModelContext = {
  registerTool: (
    tool: {
      name: string;
      description: string;
      inputSchema: Schema;
      annotations: { readOnlyHint: boolean };
      execute: (input: Record<string, unknown>, options: { signal: AbortSignal }) => Promise<unknown>;
    },
    options: { signal: AbortSignal },
  ) => Promise<void>;
};

function modelContext() {
  const context = (globalThis.document as (Document & { modelContext?: ModelContext }) | undefined)?.modelContext;
  return typeof context?.registerTool === "function" ? context : undefined;
}

export function agentReady() {
  return modelContext() !== undefined;
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function registerAgentTools(tools: AgentTool[], signal: AbortSignal) {
  const context = modelContext();
  if (!context || signal.aborted) return;
  for (const tool of tools) {
    context
      .registerTool(
        {
          name: tool.name,
          description: tool.description,
          inputSchema: tool.input ?? { type: "object", properties: {} },
          annotations: { readOnlyHint: tool.readOnly ?? false },
          execute: async (input, options) => {
            try {
              return await tool.run(input ?? {}, options.signal);
            } catch (error) {
              return { error: messageOf(error) };
            }
          },
        },
        { signal },
      )
      .catch(() => undefined);
  }
}

function findTools(entries: ToolEntry[], lang: Lang, query = "", takes?: FileKind) {
  const words = queryWords(query);
  return entries
    .filter((entry) => !takes || entry.takes.includes(takes))
    .filter((entry) => matchesAll(searchText(entry, lang), words))
    .map((entry) => ({
      id: entry.id,
      name: entry.name[lang],
      description: entry.description[lang],
      takes: entry.takes,
      gives: entry.gives,
      path: entry.path[lang],
    }));
}

function isFileKind(value: unknown): value is FileKind {
  return fileKinds.some((kind) => kind === value);
}

let started = false;

export function startAgent(navigate: (path: string) => void) {
  if (started || !modelContext()) return;
  started = true;
  const lang = () => langFromPath(window.location.pathname);

  registerAgentTools(
    [
      {
        name: "find_tools",
        description:
          "Searches frikit's free tools, which run in this browser without uploading anything. Returns each tool's id, name, description, the kind of file it takes and gives, and its path. Leave query empty to list them all.",
        input: {
          type: "object",
          properties: {
            query: { type: "string", description: "Words to look for, in Spanish, Portuguese or English." },
            takes: { type: "string", enum: fileKinds, description: "Only tools that open this kind of file." },
          },
        },
        readOnly: true,
        run: async (input) =>
          findTools(
            await loadToolEntries(),
            lang(),
            typeof input.query === "string" ? input.query : "",
            isFileKind(input.takes) ? input.takes : undefined,
          ),
      },
      {
        name: "open_tool",
        description:
          "Opens one of frikit's tools in this tab, by the id that find_tools gives. Its own agent tools, if any, appear once it opens. Tools that take files still need the person to choose the files.",
        input: {
          type: "object",
          properties: { id: { type: "string", description: "The tool's id, such as remove-background." } },
          required: ["id"],
        },
        run: async (input) => {
          const entry = (await loadToolEntries()).find((candidate) => candidate.id === input.id);
          if (!entry) return { error: `There is no tool with the id ${String(input.id)}. Use find_tools to list them.` };
          navigate(entry.path[lang()]);
          return { opened: entry.path[lang()], name: entry.name[lang()] };
        },
      },
    ],
    new AbortController().signal,
  );

  void import("@ui-sdk/react/agent").then(({ createAgent, registerTools }) => {
    registerTools(createAgent(), { allow: (step) => !step.confirm });
  });
}
