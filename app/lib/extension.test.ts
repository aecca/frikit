import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { awaitExtension, problemFrom, readDelivery, withoutExtension } from "./extension";
import { fromExtension, pageReady } from "./extension-channel";

const pdf = new File(["%PDF-1.7"], "informe.pdf", { type: "application/pdf" });
const photo = new File([new Uint8Array([1, 2, 3])], "foto.jpg", { type: "image/jpeg" });
const origin = "https://frikit.app";

function fakeWindow(search: string) {
  const target = new EventTarget();
  const posted: unknown[] = [];
  const fake = Object.assign(target, {
    location: { search, origin },
    postMessage: (data: unknown) => void posted.push(data),
  });
  function send(data: unknown, from: { source?: unknown; origin?: string } = {}) {
    target.dispatchEvent(Object.assign(new Event("message"), { data, source: from.source ?? fake, origin: from.origin ?? origin }));
  }
  return { fake, posted, send };
}

function listener() {
  return { waiting: vi.fn(), arrived: vi.fn(), absent: vi.fn() };
}

describe("what the extension sends", () => {
  it("ignores messages that are not from the extension", () => {
    expect(readDelivery(null)).toBeNull();
    expect(readDelivery("open")).toBeNull();
    expect(readDelivery({ type: "open", tool: "pdf-compress", files: [pdf] })).toBeNull();
    expect(readDelivery(pageReady())).toBeNull();
    expect(readDelivery({ ...fromExtension({ type: "waiting" }), channel: "otro" })).toBeNull();
  });

  it("opens the chosen tool when it takes the file", () => {
    expect(readDelivery(fromExtension({ type: "open", tool: "pdf-compress", files: [pdf] }))).toMatchObject({ files: [pdf], tool: { id: "pdf-compress" } });
    expect(readDelivery(fromExtension({ type: "open", tool: "remove-background", files: [photo] }))).toMatchObject({ files: [photo], tool: { id: "remove-background" } });
  });

  it("opens the home page when the tool does not take the file or none was chosen", () => {
    expect(readDelivery(fromExtension({ type: "open", tool: "pdf-compress", files: [photo] }))).toEqual({ files: [photo] });
    expect(readDelivery(fromExtension({ type: "open", tool: "home", files: [photo] }))).toEqual({ files: [photo] });
  });

  it("passes text and page addresses only to the tools that read them", () => {
    expect(readDelivery(fromExtension({ type: "text", tool: "word-counter", text: "Hola mundo" }))).toMatchObject({ text: "Hola mundo", tool: { id: "word-counter" } });
    expect(readDelivery(fromExtension({ type: "text", tool: "seo-preview", text: "https://example.com/precios" }))).toMatchObject({
      text: "https://example.com/precios",
      tool: { id: "seo-preview" },
    });
  });

  it("keeps the problems it knows", () => {
    expect(readDelivery(fromExtension({ type: "problem", problem: "tooBig" }))).toEqual({ problem: "tooBig" });
    expect(readDelivery(fromExtension({ type: "problem", problem: "download" }))).toEqual({ problem: "download" });
    expect(readDelivery(fromExtension({ type: "waiting" }))).toBe("waiting");
  });

  it("treats anything malformed as a failed download", () => {
    const broken = [
      { type: "open", tool: "pdf-compress", files: [] },
      { type: "open", tool: "pdf-compress", files: [pdf, pdf] },
      { type: "open", tool: "pdf-compress", files: [new File([], "vacio.pdf")] },
      { type: "open", tool: "pdf-compress", files: ["informe.pdf"] },
      { type: "open", tool: "no-existe", files: [pdf] },
      { type: "open", tool: "pdf-compress", files: pdf },
      { type: "text", tool: "pdf-compress", text: "hola" },
      { type: "text", tool: "home", text: "hola" },
      { type: "text", tool: "word-counter", text: "   " },
      { type: "text", tool: "word-counter", text: "a".repeat(1_000_001) },
      { type: "text", tool: "site-inspector", text: "no es una dirección" },
      { type: "text", tool: "site-inspector", text: "javascript:alert(1)" },
      { type: "problem", problem: "otro" },
      { type: "otro" },
    ];
    for (const data of broken) expect(readDelivery({ ...fromExtension({ type: "waiting" }), ...data })).toEqual({ problem: "download" });
  });

  it("reads the problem shown on the home page", () => {
    expect(problemFrom({ extension: "tooBig" })).toBe("tooBig");
    expect(problemFrom({ extension: "otro" })).toBeUndefined();
    expect(problemFrom(null)).toBeUndefined();
  });

  it("drops only its own parameter from the address", () => {
    expect(withoutExtension(`${origin}/en?extension=abc&q=pdf#top`)).toBe("/en?q=pdf#top");
    expect(withoutExtension(`${origin}/?extension=abc`)).toBe("/");
  });
});

describe("waiting for the extension", () => {
  beforeEach(() => vi.useFakeTimers());

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("does nothing when the address has no token", () => {
    const page = fakeWindow("?q=pdf");
    vi.stubGlobal("window", page.fake);
    const on = listener();
    awaitExtension(on);
    page.send(fromExtension({ type: "open", tool: "home", files: [pdf] }));
    vi.advanceTimersByTime(60_000);
    expect(page.posted).toEqual([]);
    expect(on.arrived).not.toHaveBeenCalled();
    expect(on.absent).not.toHaveBeenCalled();
  });

  it("drops the token when no extension answers", () => {
    const page = fakeWindow("?extension=abc");
    vi.stubGlobal("window", page.fake);
    const on = listener();
    awaitExtension(on);
    expect(page.posted).toEqual([pageReady()]);
    vi.advanceTimersByTime(2999);
    expect(on.absent).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(on.absent).toHaveBeenCalledOnce();
  });

  it("waits while the extension is working and takes what arrives once", () => {
    const page = fakeWindow("?extension=abc");
    vi.stubGlobal("window", page.fake);
    const on = listener();
    awaitExtension(on);
    page.send(fromExtension({ type: "waiting" }));
    vi.advanceTimersByTime(14_000);
    page.send(fromExtension({ type: "waiting" }));
    vi.advanceTimersByTime(14_000);
    expect(on.waiting).toHaveBeenCalledOnce();
    page.send(fromExtension({ type: "open", tool: "pdf-compress", files: [pdf] }));
    page.send(fromExtension({ type: "open", tool: "home", files: [photo] }));
    vi.advanceTimersByTime(60_000);
    expect(on.arrived).toHaveBeenCalledOnce();
    expect(on.arrived).toHaveBeenCalledWith(expect.objectContaining({ files: [pdf], tool: expect.objectContaining({ id: "pdf-compress" }) }));
    expect(on.absent).not.toHaveBeenCalled();
  });

  it("gives up when the extension goes quiet", () => {
    const page = fakeWindow("?extension=abc");
    vi.stubGlobal("window", page.fake);
    const on = listener();
    awaitExtension(on);
    page.send(fromExtension({ type: "waiting" }));
    vi.advanceTimersByTime(15_000);
    expect(on.arrived).toHaveBeenCalledWith({ problem: "download" });
  });

  it("only listens to its own window and origin", () => {
    const page = fakeWindow("?extension=abc");
    vi.stubGlobal("window", page.fake);
    const on = listener();
    awaitExtension(on);
    page.send(fromExtension({ type: "open", tool: "home", files: [pdf] }), { source: {} });
    page.send(fromExtension({ type: "open", tool: "home", files: [pdf] }), { origin: "https://evil.example" });
    vi.advanceTimersByTime(3000);
    expect(on.arrived).not.toHaveBeenCalled();
    expect(on.absent).toHaveBeenCalledOnce();
  });

  it("stops listening when the page leaves", () => {
    const page = fakeWindow("?extension=abc");
    vi.stubGlobal("window", page.fake);
    const on = listener();
    const stop = awaitExtension(on);
    stop();
    page.send(fromExtension({ type: "open", tool: "home", files: [pdf] }));
    vi.advanceTimersByTime(60_000);
    expect(on.arrived).not.toHaveBeenCalled();
    expect(on.absent).not.toHaveBeenCalled();
  });
});
