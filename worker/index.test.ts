import { describe, expect, test } from "vitest";
import worker from "./index";

const page = new Response("<!doctype html>", { headers: { "Content-Type": "text/html", "Content-Security-Policy": "default-src 'self'" } });
const env = { ASSETS: { fetch: async () => page } };
const waiter = { waitUntil: () => undefined };

function call(path: string, init?: RequestInit) {
  return worker.fetch(new Request(`https://frikit.app${path}`, init), env, waiter);
}

describe("worker responses", () => {
  test("API answers carry the security headers and keep their own", async () => {
    const answers = [
      await call("/api/uso", { method: "PUT" }),
      await call("/api/uso", { method: "POST", body: '{"event":"view","tool":"ruc","lang":"es"}' }),
      await call("/api/fx?mode=history&currency=XXX"),
      await call("/api/inspect"),
      await call("/api/uso"),
      await call("/api/cfdi"),
    ];
    expect(answers.map((response) => response.status)).toEqual([405, 204, 400, 400, 404, 405]);
    for (const response of answers) {
      expect(response.headers.get("Content-Security-Policy")).toBe("default-src 'none'; frame-ancestors 'none'");
      expect(response.headers.get("Strict-Transport-Security")).toBe("max-age=31536000; includeSubDomains");
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(response.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
      expect(response.headers.get("Cross-Origin-Resource-Policy")).toBe("same-origin");
    }
    expect(answers[0].headers.get("Allow")).toBe("GET, POST");
    expect(answers[5].headers.get("Allow")).toBe("POST");
    expect(answers[2].headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    expect(await answers[2].json()).toEqual({ error: "Unsupported currency" });
  });

  test("pages and files come from the static assets with their _headers untouched", async () => {
    const response = await call("/editor-pdf");
    expect(response).toBe(page);
    expect(response.headers.get("Content-Security-Policy")).toBe("default-src 'self'");
  });
});
