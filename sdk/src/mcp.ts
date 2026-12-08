import { readFile } from "node:fs/promises";
import type { Readable, Writable } from "node:stream";
import {
  type CallToolResult,
  ProtocolError,
  ProtocolErrorCode,
  ResourceNotFoundError,
  Server,
  type ServerContext,
  type Tool,
} from "@modelcontextprotocol/server";
import { StdioServerTransport, serveStdio } from "@modelcontextprotocol/server/stdio";
import { asFrikitError, type ToolInfo } from "./contract";
import type { Frikit } from "./index";

const errorKey = "app.frikit/error";
const maxReadBytes = 32 * 1024 * 1024;

const instructions =
  "frikit's tools run on this computer and upload nothing. Pass files as paths inside the folders this server may read, or as the artifact id of an earlier result. Files a tool writes come back as artifacts (resource links) with their path. Use find_tools to look for other frikit tools: the ones this server doesn't have run in a browser at frikit.app.";

function mcpTool(info: ToolInfo): Tool {
  return {
    name: info.name,
    title: info.title,
    description: info.description,
    inputSchema: info.input as Tool["inputSchema"],
    outputSchema: info.output as Tool["outputSchema"],
    annotations: {
      title: info.title,
      readOnlyHint: !info.writesFiles,
      destructiveHint: false,
      idempotentHint: !info.writesFiles,
      openWorldHint: false,
    },
    _meta: {
      "app.frikit/version": info.version,
      ...(info.tool ? { "app.frikit/tool": info.tool } : {}),
      "app.frikit/needs": info.needs,
      "app.frikit/limits": info.limits,
    },
  };
}

function contentOf(result: Record<string, unknown>): CallToolResult["content"] {
  const artifacts = Array.isArray(result.artifacts) ? (result.artifacts as Record<string, unknown>[]) : [];
  return [
    { type: "text", text: JSON.stringify(result) },
    ...artifacts.map((artifact) => ({
      type: "resource_link" as const,
      uri: String(artifact.uri),
      name: String(artifact.name),
      mimeType: String(artifact.mimeType),
      size: Number(artifact.size),
      description: `Artifact ${String(artifact.id)} at ${String(artifact.path)}`,
    })),
  ];
}

async function callTool(frikit: Frikit, name: string, args: Record<string, unknown>, ctx: ServerContext): Promise<CallToolResult> {
  if (!frikit.tools().some((tool) => tool.name === name)) {
    const reason = await frikit.run(name).then(
      () => undefined,
      (error: unknown) => asFrikitError(error),
    );
    throw new ProtocolError(ProtocolErrorCode.InvalidParams, `Unknown tool: ${name}`, reason?.toJSON());
  }
  const { signal, notify } = ctx.mcpReq;
  const token = ctx.mcpReq._meta?.progressToken;
  let sent = -1;
  const onProgress =
    token === undefined
      ? undefined
      : (value: number, message?: string) => {
          const percent = Math.floor(value * 100);
          if (signal.aborted || percent <= sent) return;
          sent = percent;
          notify({
            method: "notifications/progress",
            params: { progressToken: token, progress: percent, total: 100, ...(message ? { message } : {}) },
          }).catch(() => {});
        };
  try {
    const result = await frikit.run(name, args, { signal, onProgress });
    return { content: contentOf(result), structuredContent: result, isError: false };
  } catch (error) {
    const failure = asFrikitError(error);
    return {
      content: [{ type: "text", text: `${failure.code}: ${failure.message}` }],
      isError: true,
      _meta: { [errorKey]: failure.toJSON() },
    };
  }
}

async function readResource(frikit: Frikit, uri: string) {
  const artifact = frikit.artifacts().find((item) => item.uri === uri);
  if (!artifact) throw new ResourceNotFoundError(uri);
  if (artifact.size > maxReadBytes) {
    throw new ProtocolError(ProtocolErrorCode.InvalidParams, `${artifact.name} has ${artifact.size} bytes: read it from ${artifact.path}.`, {
      path: artifact.path,
    });
  }
  return { contents: [{ uri: artifact.uri, mimeType: artifact.mimeType, blob: (await readFile(artifact.path)).toString("base64") }] };
}

function createServer(frikit: Frikit) {
  const server = new Server(
    { name: "frikit", title: "frikit", version: frikit.version },
    { capabilities: { tools: { listChanged: false }, resources: { subscribe: false, listChanged: false } }, instructions },
  );
  server.setRequestHandler("tools/list", () => ({ tools: frikit.tools().map(mcpTool) }));
  server.setRequestHandler("tools/call", (request, ctx) => callTool(frikit, request.params.name, request.params.arguments ?? {}, ctx));
  server.setRequestHandler("resources/list", () => ({
    resources: frikit.artifacts().map(({ uri, name, mimeType, size }) => ({ uri, name, mimeType, size })),
  }));
  server.setRequestHandler("resources/read", (request) => readResource(frikit, request.params.uri));
  return server;
}

export function serveMcp(frikit: Frikit, input: Readable = process.stdin, output: Writable = process.stdout) {
  const transport = new StdioServerTransport(input, output);
  const connection = serveStdio(() => createServer(frikit), { transport });
  const closed = new Promise<void>((resolve) => {
    const onclose = transport.onclose;
    transport.onclose = () => {
      onclose?.();
      resolve();
    };
  });
  return { closed, close: () => connection.close() };
}
