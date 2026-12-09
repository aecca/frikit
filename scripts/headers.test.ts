import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { applyHeaderRules, readHeaderRules } from "./headers";

const file = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");
const rules = readHeaderRules(file);

function headersAt(pathname: string) {
  return applyHeaderRules(rules, pathname, new Headers({ "Cache-Control": "no-cache" }));
}

function directives(policy: string) {
  return new Map(
    policy
      .split(";")
      .map((part) => part.trim().split(/\s+/))
      .filter(([name]) => name)
      .map(([name, ...sources]) => [name, sources]),
  );
}

const paths = [
  "/",
  "/editor-pdf",
  "/pt/comprimir-pdf",
  "/en/remove-background",
  "/__spa-fallback.html",
  "/sw.js",
  "/assets/worker-a1b2.js",
  "/vendor/onnxruntime-web%401.31.1/ort-wasm-simd-threaded.wasm",
  "/vendor/index.json",
  "/og/es-pdf.png",
  "/.well-known/agent-skills/index.json",
  "/data/index.json",
  "/data/pe/holidays.json",
];

describe("_headers", () => {
  test("stays within what Cloudflare reads", () => {
    expect(rules.length).toBeLessThanOrEqual(100);
    for (const line of file.split("\n")) expect(line.length).toBeLessThanOrEqual(2000);
  });

  test("gives every response one policy of each kind", () => {
    const policy = headersAt("/").get("Content-Security-Policy");
    expect(policy).toBeTruthy();
    for (const path of paths) {
      const headers = headersAt(path);
      expect(headers.get("Content-Security-Policy")).toBe(policy);
      expect(headers.get("Strict-Transport-Security")).toBe("max-age=31536000; includeSubDomains");
      expect(headers.get("Permissions-Policy")).toBe(headersAt("/").get("Permissions-Policy"));
      expect(headers.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
      expect(headers.get("Cross-Origin-Embedder-Policy")).toBe("require-corp");
      expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    }
  });

  test("lets the tools run WebAssembly, workers and local previews, and from other sites only Cloudflare Web Analytics", () => {
    const policy = directives(headersAt("/").get("Content-Security-Policy") ?? "");
    expect(policy.get("default-src")).toEqual(["'self'"]);
    expect(policy.get("script-src")).toContain("'wasm-unsafe-eval'");
    expect(policy.get("script-src")).not.toContain("'unsafe-eval'");
    expect(policy.get("script-src-attr")).toEqual(["'none'"]);
    expect(policy.get("worker-src")).toEqual(["'self'", "blob:"]);
    expect(policy.get("img-src")).toEqual(["'self'", "data:", "blob:"]);
    expect(policy.get("object-src")).toEqual(["'none'"]);
    expect(policy.get("base-uri")).toEqual(["'self'"]);
    expect(policy.get("form-action")).toEqual(["'self'"]);
    const outside = [...policy].flatMap(([name, sources]) =>
      sources.filter((source) => !/^('[\w-]+'|blob:|data:)$/.test(source)).map((source) => `${name} ${source}`),
    );
    expect(outside).toEqual(["script-src https://static.cloudflareinsights.com", "connect-src https://cloudflareinsights.com"]);
  });

  test("lets any site embed a tool", () => {
    const headers = headersAt("/comprimir-imagen");
    expect(directives(headers.get("Content-Security-Policy") ?? "").has("frame-ancestors")).toBe(false);
    expect(headers.has("X-Frame-Options")).toBe(false);
  });

  test("allows only the device features the tools use", () => {
    const features = new Map(
      (headersAt("/").get("Permissions-Policy") ?? "").split(",").map((part) => part.trim().split("=") as [string, string]),
    );
    for (const used of ["camera", "microphone", "display-capture", "clipboard-read", "clipboard-write", "fullscreen"]) {
      expect(features.get(used)).toBe("(self)");
    }
    for (const unused of ["geolocation", "payment", "usb", "serial", "hid", "bluetooth", "browsing-topics"]) {
      expect(features.get(unused)).toBe("()");
    }
  });

  test("turns on WebMCP for frikit.app with its origin trial token", () => {
    const token = Buffer.from(headersAt("/editor-pdf").get("Origin-Trial") ?? "", "base64");
    const payload = JSON.parse(token.subarray(69, 69 + token.readUInt32BE(65)).toString("utf8"));
    expect(payload).toMatchObject({ origin: "https://frikit.app:443", feature: "WebMCP", isSubdomain: true });
  });

  test("lets any site read the country data as JSON, kept for an hour", () => {
    for (const path of ["/data/index.json", "/data/pe/holidays.json"]) {
      const headers = headersAt(path);
      expect(headers.get("Access-Control-Allow-Origin")).toBe("*");
      expect(headers.get("Cache-Control")).toBe("public, max-age=3600");
      expect(headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    }
    expect(headersAt("/feriados").has("Access-Control-Allow-Origin")).toBe(false);
  });

  test("caches built files and vendor packages for a year, and the vendor index never", () => {
    expect(headersAt("/assets/worker-a1b2.js").get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(headersAt("/vendor/onnxruntime-web%401.31.1/ort-wasm-simd-threaded.wasm").get("Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(headersAt("/vendor/index.json").get("Cache-Control")).toBe("no-cache");
    expect(headersAt("/editor-pdf").get("Cache-Control")).toBe("no-cache");
  });
});

describe("reading _headers like Cloudflare", () => {
  const sample = readHeaderRules(
    [
      "/*",
      "  X-Shared: one",
      "  Link: </a>",
      "",
      "/docs/:page/*",
      "  x-shared: two",
      "  Link: </b/:page>",
      "",
      "/docs/private/*",
      "  ! X-Shared",
      "  X-Shared: three",
      "",
      "# /ignored",
      "/Case",
      "  X-Case: yes",
    ].join("\n"),
  );

  test("joins repeated headers in file order and fills placeholders", () => {
    const headers = applyHeaderRules(sample, "/docs/intro/page", new Headers());
    expect(headers.get("X-Shared")).toBe("one, two");
    expect(headers.get("Link")).toBe("</a>, </b/intro>");
  });

  test("lets a later rule detach and replace a header", () => {
    expect(applyHeaderRules(sample, "/docs/private/x", new Headers()).get("X-Shared")).toBe("three");
  });

  test("replaces what the server sent, matches paths exactly and ignores comments", () => {
    expect(applyHeaderRules(sample, "/", new Headers({ "X-Shared": "server" })).get("X-Shared")).toBe("one");
    expect(applyHeaderRules(sample, "/case", new Headers()).has("X-Case")).toBe(false);
    expect(applyHeaderRules(sample, "/Case", new Headers()).get("X-Case")).toBe("yes");
    expect(sample.map((rule) => rule.path)).toEqual(["/*", "/docs/:page/*", "/docs/private/*", "/Case"]);
  });
});
