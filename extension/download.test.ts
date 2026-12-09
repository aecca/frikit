import { afterEach, describe, expect, it, vi } from "vitest";
import { download, fileName, fileType, mediaType } from "./download";

const at = (address: string) => new URL(address);

function serve(body: BodyInit | null, init: ResponseInit = {}) {
  const fetch = vi.fn(async () => new Response(body, init));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

function stream(pieces: number[]) {
  const cancel = vi.fn();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const size of pieces) controller.enqueue(new Uint8Array(size).fill(7));
      controller.close();
    },
    cancel,
  });
  return { body, cancel };
}

const options = { limit: 10, fallback: "archivo" };

describe("file names", () => {
  it("takes the name the server gives", () => {
    expect(fileName(at("https://a.test/descargar?id=1"), 'attachment; filename="Informe anual.pdf"', "application/pdf", "archivo")).toBe("Informe anual.pdf");
    expect(fileName(at("https://a.test/d"), "attachment; filename*=UTF-8''Cotizaci%C3%B3n%20mayo.pdf", "application/pdf", "archivo")).toBe("Cotización mayo.pdf");
  });

  it("falls back to the end of the address and then to a plain name", () => {
    expect(fileName(at("https://a.test/fotos/Playa%20norte.JPG?w=800"), null, "image/jpeg", "archivo")).toBe("Playa norte.JPG");
    expect(fileName(at("data:image/png;base64,AAAA"), null, "image/png", "archivo")).toBe("archivo.png");
    expect(fileName(at("https://a.test/"), null, "application/pdf", "file")).toBe("file.pdf");
  });

  it("makes the extension match what the server sent", () => {
    expect(fileName(at("https://cdn.test/images/abc123"), null, "image/webp", "archivo")).toBe("abc123.webp");
    expect(fileName(at("https://cdn.test/photo.jpg"), null, "image/avif", "archivo")).toBe("photo.avif");
    expect(fileName(at("https://a.test/ver.php"), null, "application/pdf", "archivo")).toBe("ver.php.pdf");
    expect(fileName(at("https://a.test/notas"), null, "application/octet-stream", "archivo")).toBe("notas");
  });

  it("cleans names that would not work as a file name", () => {
    expect(fileName(at("https://a.test/x"), 'attachment; filename="../../etc/pass:wd.pdf"', "application/pdf", "archivo")).toBe("etc pass wd.pdf");
    const long = fileName(at(`https://a.test/${"a".repeat(300)}.pdf`), null, "application/pdf", "archivo");
    expect(long).toHaveLength(150);
    expect(long.endsWith(".pdf")).toBe(true);
  });

  it("reads the type from the extension when the server does not say", () => {
    expect(mediaType("Image/JPG; charset=binary")).toBe("image/jpeg");
    expect(mediaType(null)).toBe("");
    expect(fileType("scan.pdf", "application/octet-stream")).toBe("application/pdf");
    expect(fileType("clip.mov", "")).toBe("video/quicktime");
    expect(fileType("raro.xyz", "application/octet-stream")).toBe("");
    expect(fileType("photo.jpg", "image/png")).toBe("image/png");
  });
});

describe("downloading", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the file with its name, type and bytes", async () => {
    const fetch = serve(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } });
    const result = await download(at("https://cdn.test/a/foto"), options);
    expect(fetch).toHaveBeenCalledWith(at("https://cdn.test/a/foto"), expect.objectContaining({ credentials: "include" }));
    if (!("file" in result)) throw new Error("no file");
    expect(result.file.name).toBe("foto.png");
    expect(result.file.type).toBe("image/png");
    expect([...new Uint8Array(await result.file.arrayBuffer())]).toEqual([1, 2, 3]);
  });

  it("stops before reading a file the server says is too large", async () => {
    const { body, cancel } = stream([4]);
    serve(body, { headers: { "content-type": "video/mp4", "content-length": "11" } });
    expect(await download(at("https://a.test/v.mp4"), options)).toEqual({ problem: "tooBig" });
    expect(cancel).toHaveBeenCalled();
  });

  it("stops reading once a file goes over the limit", async () => {
    const { body, cancel } = stream([4, 4, 4, 4]);
    serve(body, { headers: { "content-type": "video/mp4" } });
    expect(await download(at("https://a.test/v.mp4"), options)).toEqual({ problem: "tooBig" });
    expect(cancel).toHaveBeenCalled();
  });

  it("fails on errors, pages and empty files", async () => {
    serve("no", { status: 404, headers: { "content-type": "application/pdf" } });
    expect(await download(at("https://a.test/a.pdf"), options)).toEqual({ problem: "download" });
    serve("<html></html>", { headers: { "content-type": "text/html; charset=utf-8" } });
    expect(await download(at("https://a.test/a.pdf"), options)).toEqual({ problem: "download" });
    serve(new Uint8Array(0), { headers: { "content-type": "application/pdf" } });
    expect(await download(at("https://a.test/a.pdf"), options)).toEqual({ problem: "download" });
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    expect(await download(at("https://a.test/a.pdf"), options)).toEqual({ problem: "download" });
  });
});
