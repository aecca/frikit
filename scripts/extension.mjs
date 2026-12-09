import { cp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { zipSync } from "fflate";
import { build } from "vite";

const { values } = parseArgs({ options: { url: { type: "string", default: "https://frikit.app" } } });
const frikit = new URL(values.url);
if (frikit.protocol !== "https:" && frikit.protocol !== "http:") throw new Error(`--url must be an http or https address, got ${values.url}`);

const root = fileURLToPath(new URL("../", import.meta.url));
const source = join(root, "extension");
const out = join(root, "build", "extension");

await rm(out, { recursive: true, force: true });

for (const entry of ["background", "frikit"]) {
  await build({
    configFile: false,
    root,
    logLevel: "warn",
    publicDir: false,
    resolve: { tsconfigPaths: true },
    build: {
      outDir: out,
      emptyOutDir: false,
      target: "es2022",
      minify: false,
      reportCompressedSize: false,
      lib: { entry: join(source, `${entry}.ts`), formats: ["iife"], name: entry, fileName: () => `${entry}.js` },
    },
  });
}

const manifest = JSON.parse(await readFile(join(source, "manifest.json"), "utf8"));
manifest.homepage_url = frikit.origin;
manifest.content_scripts = manifest.content_scripts.map((script) => ({ ...script, matches: [`${frikit.origin}/*`] }));
await writeFile(join(out, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
await cp(join(source, "_locales"), join(out, "_locales"), { recursive: true });
await cp(join(source, "icons"), join(out, "icons"), { recursive: true });

const files = (await walk(out)).map((file) => relative(out, file).split(sep).join("/")).sort();
const zip = zipSync(Object.fromEntries(await Promise.all(files.map(async (file) => [file, await readFile(join(out, file))]))), { level: 9 });
const archive = join(root, "build", `frikit-extension-${manifest.version}.zip`);
await writeFile(archive, zip);

for (const file of files) console.log(`${String((await stat(join(out, file))).size).padStart(8)}  ${file}`);
console.log(`${String(zip.length).padStart(8)}  ${relative(root, archive)} for ${frikit.origin}`);

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)])));
  return nested.flat();
}
