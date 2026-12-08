import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";

const [dataArg, runsArg] = process.argv.slice(2);
if (!dataArg) {
  process.stderr.write("Usage: node sdk/scripts/bench.mjs <folder from fixtures.mjs> [warm runs]\n");
  process.exit(2);
}
const data = resolve(dataArg);
const runs = Number(runsArg ?? 5);
const root = process.cwd();
const cli = resolve(root, "sdk/dist/cli.js");
const meta = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} };

const cases = [
  ["check_peru_ruc", { numbers: JSON.parse(readFileSync(`${data}/rucs.json`, "utf8")) }, "5000 RUC"],
  ["read_invoice_xml", { files: [`${data}/facturas.zip`] }, "ZIP of 26 XML"],
  ["read_invoice_xml", { files: [`${data}/facturas.zip`], detail: "full" }, "ZIP of 26 XML, full detail"],
  ["read_invoice_xml", { files: [`${data}/facturas.zip`], outputs: ["pdf", "xlsx"] }, "ZIP of 26 XML + 25 PDF + XLSX"],
  ["compress_pdf", { file: `${data}/fotos.pdf` }, "16 MB PDF, 4 photos"],
];

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

function comparable(result, withHashes) {
  return JSON.stringify(result, (key, value) => {
    if (key === "id" || key === "path" || key === "uri") return undefined;
    if (key === "sha256" && !withHashes) return undefined;
    return value;
  });
}

async function measure(call) {
  const results = [];
  for (const [name, args] of cases) {
    const times = [];
    let first;
    for (let run = 0; run <= runs; run += 1) {
      const started = performance.now();
      const result = await call(name, args);
      times.push(performance.now() - started);
      first ??= result;
    }
    results.push({ firstMs: times[0], warmMs: median(times.slice(1)), result: first });
  }
  return results;
}

async function library() {
  const started = performance.now();
  const { createFrikit } = await import(pathToFileURL(resolve(root, "sdk/dist/index.js")).href);
  const frikit = await createFrikit({ allow: [data] });
  const startMs = performance.now() - started;
  const results = await measure((name, args) => frikit.run(name, args));
  await frikit.close();
  return { startMs, results };
}

function mcpServer() {
  const child = spawn(process.execPath, [cli, "--allow", data], { stdio: ["pipe", "pipe", "inherit"] });
  const waiting = new Map();
  createInterface({ input: child.stdout }).on("line", (line) => {
    const message = JSON.parse(line);
    waiting.get(message.id)?.(message);
    waiting.delete(message.id);
  });
  let next = 1;
  const request = (method, params) =>
    new Promise((done) => {
      const id = next++;
      waiting.set(id, done);
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params: { ...params, _meta: meta } })}\n`);
    });
  const exited = new Promise((done) => child.once("exit", done));
  return { child, request, close: () => (child.stdin.end(), exited) };
}

async function mcp() {
  const started = performance.now();
  const server = mcpServer();
  await server.request("server/discover", {});
  const startMs = performance.now() - started;
  const results = await measure(async (name, args) => {
    const reply = await server.request("tools/call", { name, arguments: args });
    if (reply.result.isError) throw new Error(reply.result.content[0].text);
    return reply.result.structuredContent;
  });
  await server.close();
  return { startMs, results };
}

function python() {
  const program = `
import json, statistics, sys, time
sys.path.insert(0, sys.argv[1])
started = time.perf_counter()
from frikit import Frikit
cases, runs, data = json.loads(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
with Frikit(allow=[data]) as frikit:
    out = {"startMs": (time.perf_counter() - started) * 1000, "results": []}
    for name, arguments in cases:
        times, first = [], None
        for run in range(runs + 1):
            begin = time.perf_counter()
            result = frikit.run(name, arguments, timeout=600)
            times.append((time.perf_counter() - begin) * 1000)
            first = first or result
        out["results"].append({"firstMs": times[0], "warmMs": statistics.median(times[1:]), "result": first})
print(json.dumps(out))
`;
  const output = execFileSync(
    "python3",
    ["-c", program, resolve(root, "sdk/python"), JSON.stringify(cases.map(([name, args]) => [name, args])), String(runs), data],
    { maxBuffer: 512 * 1024 * 1024, env: { ...process.env, FRIKIT_MCP_COMMAND: `"${process.execPath}" "${cli}"` } },
  );
  return JSON.parse(output.toString());
}

async function largePdf() {
  const server = mcpServer();
  await server.request("server/discover", {});
  let peak = 0;
  const sample = setInterval(() => {
    try {
      peak = Math.max(peak, Number(execFileSync("ps", ["-o", "rss=", "-p", String(server.child.pid)]).toString().trim()) * 1024);
    } catch {
      return;
    }
  }, 50);
  const started = performance.now();
  const reply = await server.request("tools/call", { name: "compress_pdf", arguments: { file: `${data}/grande.pdf` } });
  const ms = performance.now() - started;
  clearInterval(sample);
  await server.close();
  return { ms, peak, result: reply.result.structuredContent ?? reply.result.content[0].text };
}

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const ms = (value) => (value >= 1000 ? `${(value / 1000).toFixed(2)} s` : `${value.toFixed(1)} ms`);

const sides = { TypeScript: await library(), MCP: await mcp(), Python: python() };
const large = await largePdf();

console.log(`Node ${process.versions.node}, ${execFileSync("python3", ["--version"]).toString().trim()}, ${runs} warm runs (median)\n`);
console.log("| | TypeScript (in process) | MCP over stdio | Python client |");
console.log("| --- | --- | --- | --- |");
console.log(`| Start | ${Object.values(sides).map((side) => ms(side.startMs)).join(" | ")} |`);
for (const [index, [, , label]] of cases.entries()) {
  const cells = Object.values(sides).map((side) => `${ms(side.results[index].firstMs)} first, ${ms(side.results[index].warmMs)} warm`);
  console.log(`| ${label} | ${cells.join(" | ")} |`);
}
console.log("\nSame result on the three sides:");
for (const [index, [, , label]] of cases.entries()) {
  const [first, ...others] = Object.values(sides).map((side) => side.results[index].result);
  const sameFields = others.every((other) => comparable(other, false) === comparable(first, false));
  const sameHashes = others.every((other) => comparable(other, true) === comparable(first, true));
  console.log(`- ${label}: ${sameFields ? "same fields" : "DIFFERENT"}${sameFields ? (sameHashes ? ", same file hashes" : ", file hashes differ") : ""}`);
}
const shrunk = typeof large.result === "string" ? large.result : `${mb(large.result.before)} -> ${mb(large.result.after)}`;
console.log(`\n222 MB PDF (24 photos) over MCP: ${ms(large.ms)}, ${shrunk}, peak memory of the server ${mb(large.peak)}`);
