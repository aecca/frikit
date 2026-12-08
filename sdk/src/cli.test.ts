import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import * as mupdf from "mupdf";
import { build } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

type Message = Record<string, any>;

const cli = resolve("sdk/dist/cli.js");
const meta = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientCapabilities": {},
};

let folder: string;
let small: string;
let large: string;

function photoPdf(pages: number, size: number) {
  const document = new mupdf.PDFDocument();
  for (let page = 0; page < pages; page += 1) {
    const pixmap = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, size, size], false);
    const pixels = pixmap.getPixels();
    for (let at = 0; at < pixels.length; at += 3) {
      const x = (at / 3) % size;
      const y = Math.floor(at / 3 / size);
      const grain = ((x * 7919 + y * 104729 + page * 31) % 9) - 4;
      pixels[at] = Math.max(0, Math.min(255, (x / size) * 255 + grain));
      pixels[at + 1] = Math.max(0, Math.min(255, (y / size) * 255 + grain));
      pixels[at + 2] = (page * 40 + 80) & 255;
    }
    const image = document.addImage(new mupdf.Image(pixmap));
    const resources = document.addObject({ XObject: { Photo: image } });
    document.insertPage(-1, document.addPage([0, 0, 595, 842], 0, resources, "q 495 0 0 495 50 300 cm /Photo Do Q"));
    pixmap.destroy();
  }
  const saved = document.saveToBuffer({ compress: "yes" }).asUint8Array().slice();
  document.destroy();
  return saved;
}

function start(...args: string[]) {
  const child: ChildProcessWithoutNullStreams = spawn(process.execPath, [cli, "--allow", folder, ...args], { stdio: "pipe" });
  const received: Message[] = [];
  const waiting: { test: (message: Message) => boolean; resolve: (message: Message) => void }[] = [];
  createInterface({ input: child.stdout }).on("line", (line) => {
    const message = JSON.parse(line) as Message;
    received.push(message);
    for (const waiter of waiting.filter((item) => item.test(message))) {
      waiting.splice(waiting.indexOf(waiter), 1);
      waiter.resolve(message);
    }
  });
  const exited = new Promise<number | null>((done) => child.once("exit", (code) => done(code)));
  let next = 1;
  const waitFor = (test: (message: Message) => boolean) =>
    new Promise<Message>((done) => {
      const found = received.find(test);
      if (found) done(found);
      else waiting.push({ test, resolve: done });
    });
  return {
    child,
    received,
    exited,
    waitFor,
    send(name: string, args: Message) {
      const id = next++;
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args, _meta: { ...meta, progressToken: id } } })}\n`);
      return { id, reply: waitFor((message) => message.id === id) };
    },
    cancel(id: number) {
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: id, reason: "test" } })}\n`);
    },
  };
}

beforeAll(async () => {
  await build({ configFile: resolve("sdk/vite.config.ts"), logLevel: "silent" });
  folder = await realpath(await mkdtemp(join(tmpdir(), "frikit-cli-")));
  small = join(folder, "small.pdf");
  large = join(folder, "large.pdf");
  await writeFile(small, photoPdf(1, 1200));
  await writeFile(large, photoPdf(10, 1600));
}, 60_000);

afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
});

describe("frikit-mcp", () => {
  it("compresses a PDF in its worker with progress, writes it and cleans up on exit", async () => {
    const server = start();
    const call = await server.send("compress_pdf", { file: small }).reply;
    expect(call.result.isError).toBe(false);
    const result = call.result.structuredContent;
    expect(result.after).toBeLessThan(result.before / 4);
    const [artifact] = result.artifacts;
    const bytes = await readFile(artifact.path);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(artifact.sha256);
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
    const progress = server.received.filter((message) => message.method === "notifications/progress").map((message) => message.params.progress);
    expect(progress.at(-1)).toBe(100);
    expect(progress).toEqual([...progress].sort((a, b) => a - b));
    server.child.stdin.end();
    expect(await server.exited).toBe(0);
    expect(existsSync(dirname(artifact.path))).toBe(false);
  }, 60_000);

  it("stops the PDF engine on cancel, serves the next call and cleans up on SIGTERM", async () => {
    const server = start();
    const started = performance.now();
    const whole = await server.send("compress_pdf", { file: large }).reply;
    const wholeMs = performance.now() - started;
    expect(whole.result.isError).toBe(false);

    const { id } = server.send("compress_pdf", { file: large });
    await server.waitFor((message) => message.method === "notifications/progress" && message.params.progressToken === id && message.params.progress >= 20);
    const cancelled = performance.now();
    server.cancel(id);
    const next = await server.send("compress_pdf", { file: small }).reply;
    expect(next.result.isError).toBe(false);
    const afterCancelMs = performance.now() - cancelled;
    expect(afterCancelMs).toBeLessThan(wholeMs * 0.6);
    expect(server.received.some((message) => message.id === id)).toBe(false);
    const written = next.result.structuredContent.artifacts[0].path;
    expect(existsSync(written)).toBe(true);
    server.child.kill("SIGTERM");
    expect(await server.exited).toBe(143);
    expect(existsSync(dirname(written))).toBe(false);
  }, 120_000);

  it("stops calls at --timeout and keeps serving", async () => {
    const server = start("--timeout", "0.3");
    const call = await server.send("compress_pdf", { file: large }).reply;
    expect(call.result.isError).toBe(true);
    expect(call.result._meta["app.frikit/error"]).toMatchObject({ code: "timeout", timeoutMs: 300 });
    const ruc = await server.send("check_peru_ruc", { numbers: ["20131312955"] }).reply;
    expect(ruc.result.structuredContent.validCount).toBe(1);
    server.child.stdin.end();
    expect(await server.exited).toBe(0);
  }, 60_000);
});
