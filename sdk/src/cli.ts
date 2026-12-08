#!/usr/bin/env node
import { parseArgs } from "node:util";
import { createFrikit, version } from "./index";
import { serveMcp } from "./mcp";

for (const method of ["log", "info", "debug", "warn"] as const) console[method] = console.error;

const usage = `frikit-mcp ${version}: frikit's tools as a local MCP server over stdio.

  --allow <folder>   A folder the tools may read. Repeat it for more. Default: the current folder.
  --out <folder>     Where the tools write files. Default: a temporary folder deleted on exit.
  --timeout <s>      The longest a call may take, in seconds.
  --version          Print the version.
`;

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(2);
}

const major = Number(process.versions.node.split(".")[0]);
if (major < 22) fail(`frikit-mcp needs Node.js 22 or newer; this is ${process.versions.node}.`);

let values;
try {
  ({ values } = parseArgs({
    options: {
      allow: { type: "string", multiple: true },
      out: { type: "string" },
      timeout: { type: "string" },
      version: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  }));
} catch (error) {
  fail(`${error instanceof Error ? error.message : String(error)}\n\n${usage}`);
}

if (values.version) {
  process.stdout.write(`${version}\n`);
  process.exit(0);
}
if (values.help) {
  process.stdout.write(usage);
  process.exit(0);
}

const seconds = values.timeout === undefined ? undefined : Number(values.timeout);
if (seconds !== undefined && !(seconds > 0)) fail("--timeout takes a number of seconds above 0.");

const frikit = await createFrikit({
  allow: values.allow,
  out: values.out,
  timeoutMs: seconds === undefined ? undefined : seconds * 1000,
}).catch((error: unknown) => fail(error instanceof Error ? error.message : String(error)));

const server = serveMcp(frikit);
let closing = false;

async function shutdown(code: number) {
  if (closing) return;
  closing = true;
  await server.close();
  await frikit.close();
  process.exit(code);
}

void server.closed.then(() => shutdown(0));
process.once("SIGINT", () => void shutdown(130));
process.once("SIGTERM", () => void shutdown(143));
