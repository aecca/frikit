import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const list = join(root, "scripts/glyphs.json");
const target = join(root, "app/lib/glyphs.ts");
const require = createRequire(import.meta.url);

function pathOf(name) {
  const weight = name.match(/-(bold|fill)$/)?.[1] ?? "regular";
  const file = require.resolve(`@phosphor-icons/core/${weight}/${name}.svg`);
  const paths = [...readFileSync(file, "utf8").matchAll(/<path d="([^"]+)"\/>/g)].map((match) => match[1]);
  if (paths.length !== 1) throw new Error(`${name} is not a single path`);
  return paths[0];
}

const camel = (name) => name.replace(/-([a-z0-9])/g, (_, letter) => letter.toUpperCase());

const [kind, ...added] = process.argv.slice(2);
if (kind && kind !== "tool" && kind !== "ui") throw new Error("Usage: node scripts/glyphs.mjs [tool|ui] <phosphor-name>...");
const names = JSON.parse(readFileSync(list, "utf8"));
if (kind) names[kind] = [...new Set([...names[kind], ...added])].sort();
writeFileSync(list, `${JSON.stringify(names, null, 2)}\n`);

const tools = names.tool.map((name) => `  "${name}": "${pathOf(`${name}-bold`)}",`);
const icons = names.ui.map((name) => `export const ${camel(name)} = "${pathOf(name)}";`);
writeFileSync(target, `export const toolGlyphs = {\n${tools.join("\n")}\n} as const;\n\nexport type ToolGlyph = keyof typeof toolGlyphs;\n\n${icons.join("\n")}\n`);
