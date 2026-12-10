import { createHash } from "node:crypto";
import { cp, mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { dataFiles, isDataPath, readData } from "../app/lib/country-data.ts";
import { homePath, langs, localPath } from "../app/lib/paths.ts";
import { vendorUrl } from "../app/lib/vendor.ts";

const root = fileURLToPath(new URL("../build/client/", import.meta.url));
const pdfjs = fileURLToPath(new URL("../node_modules/pdfjs-dist/", import.meta.url));

await Promise.all(
  ["wasm", "standard_fonts", "cmaps", "iccs"].map((folder) =>
    cp(join(pdfjs, folder), join(root, "pdfjs", folder), { recursive: true }),
  ),
);

const dataFolder = fileURLToPath(new URL("../data/", import.meta.url));
const dataPaths = Object.keys(dataFiles).sort();
const strayData = (await walk(dataFolder))
  .map((file) => relative(dataFolder, file).split(sep).join("/"))
  .filter((path) => path.endsWith(".json") && !isDataPath(path));
if (strayData.length > 0) throw new Error(`data/ has files app/lib/country-data.ts does not read: ${strayData.join(", ")}`);
for (const path of dataPaths) {
  const text = await readFile(join(dataFolder, path), "utf8");
  readData(path, JSON.parse(text));
  await mkdir(dirname(join(root, "data", path)), { recursive: true });
  await writeFile(join(root, "data", path), text);
}
await writeFile(join(root, "data", "index.json"), `${JSON.stringify({ files: dataPaths }, null, 2)}\n`);

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)])),
  );
  return nested.flat();
}

function urlOf(file) {
  const path = `/${relative(root, file).split(sep).join("/")}`;
  if (path === "/index.html") return "/";
  return path.endsWith("/index.html") ? path.slice(0, -"/index.html".length) : path;
}

function attributes(tag) {
  return Object.fromEntries(
    [...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, name, value]) => [name.toLowerCase(), value]),
  );
}

function pageLinks(html) {
  const head = html.slice(0, html.indexOf("</head>"));
  const links = [...head.matchAll(/<link\b[^>]*>/g)].map(([tag]) => attributes(tag));
  const metas = [...head.matchAll(/<meta\b[^>]*>/g)].map(([tag]) => attributes(tag));
  return {
    indexed: !/\bnoindex\b/.test(metas.find((meta) => meta.name === "robots")?.content ?? ""),
    canonical: links.find((link) => link.rel === "canonical")?.href,
    alternates: links
      .filter((link) => link.rel === "alternate" && link.hreflang)
      .map((link) => ({ lang: link.hreflang, href: link.href })),
  };
}

const files = (await walk(root)).filter((file) => !["/sw.js", "/sitemap.xml", "/404.html"].includes(urlOf(file)));

const entries = [];
for (const file of files.filter((file) => file.endsWith("index.html"))) {
  const { indexed, canonical, alternates } = pageLinks(await readFile(file, "utf8"));
  if (indexed && canonical) entries.push({ canonical, alternates });
}
entries.sort((a, b) => a.canonical.localeCompare(b.canonical));

const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
  ...entries.map(({ canonical, alternates }) =>
    [
      "  <url>",
      `    <loc>${canonical}</loc>`,
      ...alternates.map(({ lang, href }) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${href}"/>`),
      "  </url>",
    ].join("\n"),
  ),
  "</urlset>",
  "",
].join("\n");
await writeFile(join(root, "sitemap.xml"), sitemap);

const manifestCandidates = files.filter((file) => /^\/assets\/manifest-[\w-]+\.js$/.test(urlOf(file)));
let manifestFile;
let manifestSource = "";
for (const candidate of manifestCandidates) {
  const source = await readFile(candidate, "utf8");
  if (source.includes("window.__reactRouterManifest")) {
    manifestFile = candidate;
    manifestSource = source;
    break;
  }
}
if (!manifestFile) throw new Error("React Router manifest not found in build/client/assets");
const manifest = JSON.parse(manifestSource.slice(manifestSource.indexOf("{"), manifestSource.lastIndexOf("}") + 1));
const routeAssets = new Set([urlOf(manifestFile), manifest.entry.module, ...manifest.entry.imports, ...(manifest.entry.css ?? [])]);
for (const route of Object.values(manifest.routes)) {
  for (const url of [route.module, ...(route.imports ?? []), ...(route.css ?? [])]) routeAssets.add(url);
}

const homeData = new Set(langs.map((lang) => (homePath(lang) === "/" ? "/_.data" : `${homePath(lang)}.data`)));
const shell = new Set([
  "/__spa-fallback.html",
  "/favicon.svg",
  "/tools.json",
  ...langs.map((lang) => localPath(lang, "manifest.webmanifest")),
]);
const shareTargets = Object.fromEntries(langs.map((lang) => [localPath(lang, "_share"), homePath(lang)]));
const vendorIndex = JSON.parse(await readFile(join(root, "vendor", "index.json"), "utf8").catch(() => '{"files":{}}'));
const vendorFiles = Object.entries(vendorIndex.files).flatMap(([path, { parts }]) =>
  parts === 1 ? [vendorUrl(path)] : Array.from({ length: parts }, (_, part) => `${vendorUrl(path)}.${part}`),
);

const fileLimit = 25 * 1024 * 1024;
const precachedBytes = [];
const precache = [];
const oversized = [];
const hash = createHash("sha256");
for (const file of files.sort()) {
  const url = urlOf(file);
  const size = (await stat(file)).size;
  if (size > fileLimit) oversized.push(`${url} (${Math.round(size / 1048576)} MB)`);
  hash.update(url).update(await readFile(file));
  const isCore = routeAssets.has(url) || url.endsWith(".css") || (url.endsWith(".woff2") && !url.includes("KaTeX_"));
  if (isCore || homeData.has(url) || shell.has(url)) {
    precache.push(url);
    precachedBytes.push(size);
  }
}
if (oversized.length > 0) throw new Error(`Static hosts reject files over 25 MB: ${oversized.join(", ")}`);
const version = hash.digest("hex").slice(0, 12);

const serviceWorker = `const version = ${JSON.stringify(version)};
const precache = ${JSON.stringify(precache)};
const vendorCache = "vendor";
const vendorFiles = new Set(${JSON.stringify(vendorFiles)});
const kept = ["/assets/", "/pdfjs/", "/vendor/"];
const shareTargets = ${JSON.stringify(shareTargets)};
const shareCache = "share";

function isKept(pathname) {
  return kept.some((prefix) => pathname.startsWith(prefix));
}

function cacheFor(pathname) {
  return caches.open(vendorFiles.has(pathname) ? vendorCache : version);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(version)
      .then((cache) => cache.addAll(precache.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => ![version, vendorCache, shareCache].includes(key)).map((key) => caches.delete(key))),
      )
      .then(() => caches.open(vendorCache))
      .then(async (cache) => {
        const stale = (await cache.keys()).filter((request) => !vendorFiles.has(new URL(request.url).pathname));
        await Promise.all(stale.map((request) => cache.delete(request)));
      })
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== "keep") return;
  const urls = [event.data.page, ...event.data.urls]
    .map((url) => new URL(url, location.origin))
    .filter(({ origin, pathname }) => origin === location.origin && (pathname === event.data.page || isKept(pathname)))
    .map(({ pathname }) => pathname);
  event.waitUntil(keep([...new Set(urls)]));
});

async function keep(urls) {
  await Promise.all(
    urls.map(async (url) => {
      const cache = await cacheFor(url);
      if (await cache.match(url)) return;
      const response = await fetch(url).catch(() => undefined);
      if (response?.ok) await cache.put(url, response);
    }),
  );
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;
  if (request.method === "POST" && Object.hasOwn(shareTargets, url.pathname)) {
    event.respondWith(receiveShare(request, shareTargets[url.pathname]));
    return;
  }
  if (request.method !== "GET") return;
  if (request.mode === "navigate" || url.pathname.endsWith(".data")) event.respondWith(networkFirst(request));
  else event.respondWith(cacheFirst(request));
});

async function receiveShare(request, home) {
  const form = await request.formData().catch(() => undefined);
  const files = form ? form.getAll("files").filter((file) => file instanceof File && file.size > 0) : [];
  await caches.delete(shareCache);
  if (files.length > 0) {
    const cache = await caches.open(shareCache);
    await Promise.all(
      files.map((file, index) =>
        cache.put(
          \`/_shared/\${index}\`,
          new Response(file, {
            headers: { "Content-Type": file.type || "application/octet-stream", "X-File-Name": encodeURIComponent(file.name) },
          }),
        ),
      ),
    );
  }
  return Response.redirect(files.length > 0 ? \`\${home}?shared\` : home, 303);
}

async function networkFirst(request) {
  const cache = await caches.open(version);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const fallback = request.mode === "navigate" ? await cache.match("/__spa-fallback.html") : undefined;
    if (fallback) return fallback;
    throw error;
  }
}

async function cacheFirst(request) {
  const path = new URL(request.url).pathname;
  const cache = await cacheFor(path);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && isKept(path)) cache.put(request, response.clone());
  return response;
}
`;
await writeFile(join(root, "sw.js"), serviceWorker);
await cp(join(root, "__spa-fallback.html"), join(root, "404.html"));

const precachedKb = Math.round(precachedBytes.reduce((sum, size) => sum + size, 0) / 1024);
console.log(`sitemap.xml: ${entries.length} pages · sw.js ${version}: ${precache.length} files (${precachedKb} KB) kept offline up front`);
