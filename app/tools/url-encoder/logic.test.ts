import { describe, expect, it } from "vitest";
import { decodeUrl, encodeUrl, joinUrl, readQuery, splitUrl, writeQuery } from "./logic";

describe("encodeUrl", () => {
  it("encodes a component completely", () => {
    expect(encodeUrl("año nuevo & más/ñ?=#", false)).toBe("a%C3%B1o%20nuevo%20%26%20m%C3%A1s%2F%C3%B1%3F%3D%23");
    expect(encodeUrl("https://x.com/?a=1", false)).toBe("https%3A%2F%2Fx.com%2F%3Fa%3D1");
    expect(encodeUrl("50%", false)).toBe("50%25");
  });

  it("keeps the structure of a full URL and its escapes", () => {
    expect(encodeUrl("https://ejemplo.com/búsqueda?q=año nuevo&x=1#arriba", true)).toBe(
      "https://ejemplo.com/b%C3%BAsqueda?q=a%C3%B1o%20nuevo&x=1#arriba",
    );
    expect(encodeUrl("https://x.com/a%20b c", true)).toBe("https://x.com/a%20b%20c");
    expect(encodeUrl("100%", true)).toBe("100%25");
  });

  it("does not fail on broken surrogates", () => {
    expect(encodeUrl("a\ud800b", false)).toBe("a%EF%BF%BDb");
    expect(encodeUrl("a\ud800b", true)).toBe("a%EF%BF%BDb");
  });
});

describe("decodeUrl", () => {
  it("decodes UTF-8 escapes", () => {
    expect(decodeUrl("a%C3%B1o%20nuevo%20%26%20m%C3%A1s", false)).toBe("año nuevo & más");
    expect(decodeUrl("https%3A%2F%2Fx.com%2F%3Fa%3D1", false)).toBe("https://x.com/?a=1");
  });

  it("reads + as a space only when asked", () => {
    expect(decodeUrl("hola+mundo%2B1", true)).toBe("hola mundo+1");
    expect(decodeUrl("C++", false)).toBe("C++");
  });

  it("leaves broken escapes as they are", () => {
    expect(decodeUrl("100% seguro %zz %4", false)).toBe("100% seguro %zz %4");
  });

  it("falls back to Latin-1 for old pages", () => {
    expect(decodeUrl("Espa%F1a%20y%20%C1frica", false)).toBe("España y África");
  });
});

describe("splitUrl", () => {
  it("splits a full URL", () => {
    expect(splitUrl("https://ana:clave@ejemplo.com:8080/a/b?x=1&y=2#top")).toEqual({
      scheme: "https",
      authority: "ana:clave@ejemplo.com:8080",
      slashes: true,
      user: "ana:clave",
      host: "ejemplo.com",
      port: "8080",
      path: "/a/b",
      query: "x=1&y=2",
      fragment: "top",
      queryOnly: false,
    });
  });

  it("reads addresses without a scheme", () => {
    expect(splitUrl("www.ejemplo.com/ruta?q=1")).toMatchObject({
      scheme: null,
      host: "www.ejemplo.com",
      slashes: false,
      path: "/ruta",
      query: "q=1",
    });
    expect(splitUrl("localhost:3000")).toMatchObject({ host: "localhost", port: "3000", path: "" });
  });

  it("reads URLs without an authority", () => {
    expect(splitUrl("mailto:ana@ejemplo.com?subject=Hola")).toMatchObject({
      scheme: "mailto",
      host: null,
      path: "ana@ejemplo.com",
      query: "subject=Hola",
    });
  });

  it("reads IPv6 hosts", () => {
    expect(splitUrl("http://[::1]:8080/")).toMatchObject({ host: "[::1]", port: "8080", path: "/" });
  });

  it("reads a bare query string", () => {
    expect(splitUrl("?a=1&b=2")).toMatchObject({ queryOnly: true, query: "a=1&b=2", fragment: null });
    expect(splitUrl("q=https://x.com#f")).toMatchObject({ queryOnly: true, query: "q=https://x.com", fragment: "f" });
  });

  it("tells an empty query from none", () => {
    expect(splitUrl("https://x.com/?").query).toBe("");
    expect(splitUrl("https://x.com/").query).toBeNull();
  });
});

describe("readQuery", () => {
  it("decodes names and values and keeps the raw text", () => {
    expect(readQuery("q=hola+mundo&page=2&flag&&tag=a%26b&tag=c")).toEqual([
      { name: "q", value: "hola mundo", raw: "q=hola+mundo" },
      { name: "page", value: "2", raw: "page=2" },
      { name: "flag", value: "", raw: "flag" },
      { name: "tag", value: "a&b", raw: "tag=a%26b" },
      { name: "tag", value: "c", raw: "tag=c" },
    ]);
  });

  it("keeps = inside values", () => {
    expect(readQuery("token=abc==")).toEqual([{ name: "token", value: "abc==", raw: "token=abc==" }]);
  });
});

describe("writeQuery", () => {
  it("keeps untouched parameters and encodes edited ones", () => {
    expect(
      writeQuery([
        { name: "q", value: "hola mundo", raw: "q=hola+mundo" },
        { name: "nota", value: "a&b ñ" },
        { name: "", value: "" },
        { name: "", value: "x" },
      ]),
    ).toBe("q=hola+mundo&nota=a%26b%20%C3%B1&=x");
  });
});

describe("joinUrl", () => {
  it("rebuilds the URL around a new query", () => {
    const parts = splitUrl("https://ejemplo.com/buscar?q=1#top");
    expect(joinUrl(parts, writeQuery([...readQuery(parts.query ?? ""), { name: "page", value: "2" }]))).toBe(
      "https://ejemplo.com/buscar?q=1&page=2#top",
    );
    expect(joinUrl(parts, "")).toBe("https://ejemplo.com/buscar#top");
  });

  it("gives back the same text when nothing changed", () => {
    for (const url of [
      "https://ana@ejemplo.com:8080/a?x=1&y#f",
      "ejemplo.com/ruta?q=1",
      "mailto:ana@ejemplo.com?subject=Hola",
      "a=1&b=2#f",
      "/relativa?x=%20",
    ]) {
      const parts = splitUrl(url);
      expect(joinUrl(parts, writeQuery(readQuery(parts.query ?? "")))).toBe(url);
    }
  });
});
