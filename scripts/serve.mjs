import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../build/client/", import.meta.url));
const port = Number(process.env.PORT ?? 5734);

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".data": "text/x-script",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".webmanifest": "application/manifest+json",
};

async function isFile(path) {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function resolve(pathname) {
  const path = normalize(join(root, pathname));
  if (!path.startsWith(root)) return null;
  if (await isFile(path)) return { path, status: 200 };
  if (await isFile(join(path, "index.html"))) return { path: join(path, "index.html"), status: 200 };
  if (extname(pathname)) return null;
  return { path: join(root, "404.html"), status: 404 };
}

createServer(async (request, response) => {
  const found = await resolve(decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname));
  if (!found) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
    return;
  }
  const parts = found.path.slice(root.length).split(sep);
  const immutable = parts[0] === "assets" || (parts[0] === "vendor" && parts.length > 2);
  response.writeHead(found.status, {
    "Content-Type": types[extname(found.path)] ?? "application/octet-stream",
    "Cache-Control": immutable ? "public, max-age=31536000, immutable" : "no-cache",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Embedder-Policy": "require-corp",
  });
  createReadStream(found.path).pipe(response);
}).listen(port, "127.0.0.1", () => console.log(`frikit: http://localhost:${port}`));
