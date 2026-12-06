import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const { partSize, sources } = JSON.parse(await readFile(join(root, "vendor.json"), "utf8"));
const output = join(root, "public", "vendor");
const downloads = join(root, ".cache", "vendor");

async function sizeOf(path) {
  try {
    return (await stat(path)).size;
  } catch {
    return null;
  }
}

async function sha256Of(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

function versionOf(id) {
  return id.slice(id.lastIndexOf("@") + 1);
}

async function fromNpm(source, name) {
  const folder = join(root, "node_modules", source.npm);
  const { version } = JSON.parse(await readFile(join(folder, "package.json"), "utf8"));
  if (version !== versionOf(source.id)) {
    throw new Error(`vendor.json lists ${source.id}, but node_modules has ${source.npm}@${version}`);
  }
  return join(folder, source.folder ?? "", name);
}

async function fromUrl(source, file) {
  const saved = join(downloads, file.sha256);
  if ((await sizeOf(saved)) === file.size) return saved;
  await mkdir(downloads, { recursive: true });
  const url = source.url + file.name;
  console.log(`vendor: downloading ${url}`);
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`${url} answered ${response.status}`);
  const partial = `${saved}.download`;
  await pipeline(Readable.fromWeb(response.body), createWriteStream(partial));
  const digest = await sha256Of(partial);
  if (digest !== file.sha256) {
    await rm(partial, { force: true });
    throw new Error(`${url} does not match its sha256 in vendor.json (got ${digest})`);
  }
  await rename(partial, saved);
  return saved;
}

async function place(from, folder, name) {
  const size = await sizeOf(from);
  if (size === null) throw new Error(`${from} is missing`);
  const parts = Math.max(1, Math.ceil(size / partSize));
  const targets = parts === 1 ? [name] : Array.from({ length: parts }, (_, index) => `${name}.${index}`);
  const expected = targets.map((_, index) => (parts === 1 ? size : Math.min(partSize, size - index * partSize)));
  const current = await Promise.all(targets.map((target) => sizeOf(join(folder, target))));
  if (current.every((value, index) => value === expected[index])) return { size, parts };
  const data = await readFile(from);
  await Promise.all(
    targets.map((target, index) => writeFile(join(folder, target), data.subarray(index * partSize, (index + 1) * partSize))),
  );
  return { size, parts };
}

const index = {};
for (const source of sources) {
  const folder = join(output, source.id);
  await mkdir(folder, { recursive: true });
  for (const file of source.files) {
    const name = typeof file === "string" ? file : file.name;
    const from = source.npm ? await fromNpm(source, name) : await fromUrl(source, file);
    index[`${source.id}/${name}`] = await place(from, folder, name);
  }
  const wanted = new Set(Object.keys(index).filter((key) => key.startsWith(`${source.id}/`)).flatMap((key) => {
    const { parts } = index[key];
    const name = key.slice(source.id.length + 1);
    return parts === 1 ? [name] : Array.from({ length: parts }, (_, part) => `${name}.${part}`);
  }));
  for (const entry of await readdir(folder)) if (!wanted.has(entry)) await rm(join(folder, entry), { force: true });
}

const ids = new Set(sources.map((source) => source.id));
for (const entry of await readdir(output, { withFileTypes: true })) {
  if (entry.isDirectory() && !ids.has(entry.name)) await rm(join(output, entry.name), { recursive: true, force: true });
}

await writeFile(join(output, "index.json"), `${JSON.stringify({ partSize, files: index }, null, 2)}\n`);
const total = Object.values(index).reduce((sum, file) => sum + file.size, 0);
console.log(`vendor: ${Object.keys(index).length} files (${Math.round(total / 1048576)} MB) in public/vendor`);
