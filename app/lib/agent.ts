import { fileKinds, type FileKind } from "./file-kinds";
import { createIntentIndex, type IntentEntry, understand } from "./intent";
import { langFromPath, type Lang } from "./paths";
import { isToolId } from "./registry";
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
      execute: (input: Record<string, unknown>, options?: { signal?: AbortSignal }) => Promise<unknown>;
    },
    options: { signal: AbortSignal },
  ) => Promise<void> | void;
};

type WithModelContext = { modelContext?: ModelContext };

function modelContext() {
  const candidates = [
    (globalThis.navigator as (Navigator & WithModelContext) | undefined)?.modelContext,
    (globalThis.document as (Document & WithModelContext) | undefined)?.modelContext,
  ];
  return candidates.find((context) => typeof context?.registerTool === "function");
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
    Promise.resolve()
      .then(() =>
        context.registerTool(
          {
            name: tool.name,
            description: tool.description,
            inputSchema: tool.input ?? { type: "object", properties: {} },
            annotations: { readOnlyHint: tool.readOnly ?? false },
            execute: async (input, options) => {
              try {
                return await tool.run(input ?? {}, options?.signal ?? signal);
              } catch (error) {
                return { error: messageOf(error) };
              }
            },
          },
          { signal },
        ),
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

function planTask(entries: ToolEntry[], lang: Lang, request: string, takes?: FileKind) {
  const known = entries.flatMap((entry): IntentEntry[] =>
    isToolId(entry.id)
      ? [
          {
            tool: { id: entry.id, input: entry.takes, output: entry.gives ?? undefined },
            name: entry.name[lang],
            description: entry.description[lang],
            keywords: entry.keywords[lang],
          },
        ]
      : [],
  );
  const intent = understand(createIntentIndex(known), request, takes ? [takes] : []);
  const describe = (id: string) => {
    const entry = entries.find((candidate) => candidate.id === id);
    return { id, name: entry?.name[lang], path: entry?.path[lang] };
  };
  return {
    steps: intent.steps.map(describe),
    closest: intent.steps.length === 0 && !intent.kindOnly ? intent.matches.map(describe) : [],
    sameFileType: intent.kindOnly ? intent.matches.map(describe) : [],
    sizeLimit: intent.size ? `${intent.size.value} ${intent.size.unit}` : null,
    pages: intent.pages ?? null,
  };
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
        name: "plan_task",
        description:
          "Turns what the person wants, written in plain words in Spanish, Portuguese or English, into the frikit tools that do it, in order: 'merge these PDFs and compress them' gives two steps. It also reads a size limit such as 'under 2 MB' and pages such as 'pages 2 to 5'. Returns the steps with each tool's id, name and path, the closest tools when no step is clear, and the limit and pages it read. When no tool does what was asked, steps and closest are empty and sameFileType lists the tools for the same kind of file: tell the person frikit can't do it instead of picking one. Open each step with open_tool.",
        input: {
          type: "object",
          properties: {
            request: { type: "string", description: "The request in plain words, such as: junta estos PDF y que pese menos de 2 MB." },
            takes: { type: "string", enum: fileKinds, description: "The kind of file the person already has, if known." },
          },
          required: ["request"],
        },
        readOnly: true,
        run: async (input) => {
          if (typeof input.request !== "string" || input.request.trim() === "") return { error: "Send the request in plain words." };
          return planTask(await loadToolEntries(), lang(), input.request, isFileKind(input.takes) ? input.takes : undefined);
        },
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
