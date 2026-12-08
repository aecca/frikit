import { readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { PassThrough } from "node:stream";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFrikit, type Frikit } from "./index";
import { serveMcp } from "./mcp";

type Message = Record<string, any>;

const samples = resolve("app/tools/invoice-xml/samples");
const modernVersion = "2026-07-28";
const modern = {
  "io.modelcontextprotocol/protocolVersion": modernVersion,
  "io.modelcontextprotocol/clientCapabilities": {},
  "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" },
};
const serverInfo = { name: "frikit", title: "frikit", version: "0.1.0" };

let frikit: Frikit;
let client: ReturnType<typeof connect>;

function connect(target: Frikit) {
  const input = new PassThrough();
  const output = new PassThrough();
  const server = serveMcp(target, input, output);
  const received: Message[] = [];
  const waiting: { test: (message: Message) => boolean; resolve: (message: Message) => void }[] = [];
  createInterface({ input: output }).on("line", (line) => {
    const message = JSON.parse(line) as Message;
    expect(message.jsonrpc).toBe("2.0");
    received.push(message);
    for (const waiter of waiting.filter((item) => item.test(message))) {
      waiting.splice(waiting.indexOf(waiter), 1);
      waiter.resolve(message);
    }
  });
  let next = 1;
  const waitFor = (test: (message: Message) => boolean) =>
    new Promise<Message>((done) => {
      const found = received.find(test);
      if (found) done(found);
      else waiting.push({ test, resolve: done });
    });
  return {
    server,
    received,
    waitFor,
    write: (line: string) => input.write(`${line}\n`),
    notify: (method: string, params: Message) => input.write(`${JSON.stringify({ jsonrpc: "2.0", method, params })}\n`),
    send(method: string, params: Message = {}, id: number = next++) {
      input.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
      return { id, reply: waitFor((message) => message.id === id) };
    },
    request(method: string, params: Message = {}) {
      return this.send(method, params).reply;
    },
  };
}

beforeEach(async () => {
  frikit = await createFrikit({ allow: [samples] });
  client = connect(frikit);
});

afterEach(async () => {
  await client.server.close();
  await client.server.closed;
  await frikit.close();
});

describe("serveMcp, 2025 clients", () => {
  it("negotiates with initialize and answers without the new fields", async () => {
    const hello = { capabilities: {}, clientInfo: { name: "x", version: "1" } };
    const init = await client.request("initialize", { protocolVersion: "2025-06-18", ...hello });
    expect(init.result.protocolVersion).toBe("2025-06-18");
    expect(init.result.serverInfo).toEqual(serverInfo);
    expect(init.result.capabilities.tools).toEqual({ listChanged: false });
    expect(init.result.instructions).toContain("upload nothing");
    expect((await client.request("initialize", { protocolVersion: "2099-01-01", ...hello })).result.protocolVersion).toBe("2025-11-25");
    client.notify("notifications/initialized", {});
    expect((await client.request("ping")).result).toEqual({});
    const list = await client.request("tools/list");
    expect(list.result).not.toHaveProperty("resultType");
    expect(list.result.tools.map((tool: Message) => tool.name)).toEqual(["check_peru_ruc", "read_invoice_xml", "compress_pdf", "find_tools"]);
    const compress = list.result.tools.find((tool: Message) => tool.name === "compress_pdf");
    expect(compress.annotations).toEqual({ title: "Compress a PDF", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false });
    expect(compress._meta["app.frikit/needs"]).toEqual(["mupdf", "@jsquash/jpeg", "@jsquash/resize"]);
    expect(compress.inputSchema.required).toEqual(["file"]);
    expect((await client.request("server/discover", { _meta: modern })).error.code).toBe(-32601);
  });

  it("answers a missing resource with invalid params and its uri", async () => {
    const missing = await client.request("resources/read", { uri: "file:///nothing.pdf" });
    expect(missing.error).toMatchObject({ code: -32602, data: { uri: "file:///nothing.pdf" } });
  });
});

describe("serveMcp, 2026-07-28 clients", () => {
  it("answers server/discover with versions, caching hints and serverInfo", async () => {
    const found = await client.request("server/discover", { _meta: modern });
    expect(found.result).toMatchObject({
      resultType: "complete",
      supportedVersions: [modernVersion],
      ttlMs: 0,
      cacheScope: "private",
      _meta: { "io.modelcontextprotocol/serverInfo": serverInfo },
    });
    const list = await client.request("tools/list", { _meta: modern });
    expect(list.result).toMatchObject({ resultType: "complete", ttlMs: 0, cacheScope: "private" });
    expect((await client.request("ping", { _meta: modern })).error.code).toBe(-32601);
  });

  it("rejects an opening request without capabilities or with another version, then serves", async () => {
    const bare = await client.request("tools/list", { _meta: { "io.modelcontextprotocol/protocolVersion": modernVersion } });
    expect(bare.error).toMatchObject({
      code: -32602,
      data: { envelope: { key: "io.modelcontextprotocol/clientCapabilities", problem: "missing" } },
    });
    const other = await client.request("tools/list", { _meta: { ...modern, "io.modelcontextprotocol/protocolVersion": "2030-01-01" } });
    expect(other.error).toMatchObject({ code: -32022, data: { supported: [modernVersion], requested: "2030-01-01" } });
    expect((await client.request("tools/list", { _meta: modern })).result.tools).toHaveLength(4);
    expect((await client.request("tools/list")).error.code).toBe(-32602);
    expect((await client.request("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "x", version: "1" } })).error.code).toBe(-32022);
  });

  it("returns the same structured result as the library, also as text", async () => {
    const numbers = ["20131312955", "20131312956"];
    const call = await client.request("tools/call", { name: "check_peru_ruc", arguments: { numbers }, _meta: modern });
    expect(call.result.resultType).toBe("complete");
    expect(call.result.isError).toBe(false);
    expect(call.result.structuredContent).toEqual(await frikit.run("check_peru_ruc", { numbers }));
    expect(JSON.parse(call.result.content[0].text)).toEqual(call.result.structuredContent);
    expect(call.result._meta["io.modelcontextprotocol/serverInfo"]).toEqual(serverInfo);
  });

  it("reports tool failures as results and unknown tools as protocol errors", async () => {
    const invalid = await client.request("tools/call", { name: "check_peru_ruc", arguments: { numbers: "1" }, _meta: modern });
    expect(invalid.result.isError).toBe(true);
    expect(invalid.result).not.toHaveProperty("structuredContent");
    expect(invalid.result._meta["app.frikit/error"].code).toBe("invalid_input");
    expect(invalid.result.content[0].text).toMatch(/^invalid_input: /);
    const unknown = await client.request("tools/call", { name: "nope", arguments: {}, _meta: modern });
    expect(unknown.error.code).toBe(-32602);
    expect(unknown.error.message).toBe("Unknown tool: nope");
    expect(unknown.error.data.code).toBe("not_found");
    const browser = await client.request("tools/call", { name: "remove-background", _meta: modern });
    expect(browser.error.data).toMatchObject({ code: "unavailable", runs: ["browser"] });
    const shape = await client.request("tools/call", { name: "check_peru_ruc", arguments: [1], _meta: modern });
    expect(shape.error.code).toBe(-32602);
  });

  it("links written files, lists them and reads them back", async () => {
    const files = [resolve(samples, "pe-factura.xml"), resolve(samples, "mx-ingreso-40.xml")];
    const { id, reply } = client.send("tools/call", {
      name: "read_invoice_xml",
      arguments: { files, outputs: ["pdf", "xlsx"] },
      _meta: { ...modern, progressToken: "p1" },
    });
    const call = await reply;
    const links = call.result.content.filter((block: Message) => block.type === "resource_link");
    expect(links.map((link: Message) => link.mimeType)).toEqual([
      "application/pdf",
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ]);
    expect(links.every((link: Message) => link.uri.startsWith("file:///") && link.size > 0)).toBe(true);
    const progress = client.received.filter((message) => message.method === "notifications/progress").map((message) => message.params);
    expect(progress.length).toBeGreaterThan(1);
    expect(progress.every((params) => params.progressToken === "p1" && params.total === 100)).toBe(true);
    expect(progress.at(-1)?.progress).toBe(100);
    expect(client.received.indexOf(call)).toBeGreaterThan(client.received.findIndex((message) => message.method === "notifications/progress"));
    expect(id).toBe(call.id);

    const listed = await client.request("resources/list", { _meta: modern });
    expect(listed.result).toMatchObject({ resultType: "complete", ttlMs: 0, cacheScope: "private" });
    expect(listed.result.resources.map((resource: Message) => resource.uri)).toEqual(links.map((link: Message) => link.uri));
    const read = await client.request("resources/read", { uri: links[2].uri, _meta: modern });
    const artifact = call.result.structuredContent.artifacts[2];
    expect(Buffer.from(read.result.contents[0].blob, "base64")).toEqual(await readFile(artifact.path));
    expect((await client.request("resources/read", { uri: "file:///nothing.pdf", _meta: modern })).error.code).toBe(-32602);
  });

  it("stops a cancelled call, sends nothing for it and keeps serving", async () => {
    const files = readdirSync(samples).map((name) => resolve(samples, name));
    const { id } = client.send("tools/call", { name: "read_invoice_xml", arguments: { files, outputs: ["pdf"] }, _meta: modern });
    client.notify("notifications/cancelled", { requestId: id, reason: "test" });
    const after = await client.request("tools/call", { name: "check_peru_ruc", arguments: { numbers: ["20131312955"] }, _meta: modern });
    expect(after.result.structuredContent.validCount).toBe(1);
    await new Promise((done) => setTimeout(done, 300));
    expect(client.received.some((message) => message.id === id)).toBe(false);
    expect(frikit.artifacts()).toEqual([]);
  });

  it("skips lines that aren't JSON-RPC and keeps serving", async () => {
    client.write("{not json");
    client.write(JSON.stringify({ id: 9, method: "tools/list" }));
    expect((await client.request("nothing/here", { _meta: modern })).error.code).toBe(-32601);
    expect(client.received).toHaveLength(1);
  });
});
