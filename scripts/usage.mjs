import { execFileSync } from "node:child_process";

const [daysText = "30", config] = process.argv.slice(2);
const days = Number(daysText);
if (!Number.isInteger(days) || days < 1 || days > 3650) {
  console.error("node scripts/usage.mjs [days] [wrangler config]");
  process.exit(1);
}

const sql = `SELECT tool, event, country, SUM(hits) AS hits FROM usage WHERE day >= date('now', '-${days} day') GROUP BY tool, event, country`;
const output = execFileSync(
  "wrangler",
  ["d1", "execute", "frikit-usage", "--remote", "--json", "--command", sql, ...(config ? ["--config", config] : [])],
  { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
);
const [{ results }] = JSON.parse(output);

const tools = new Map();
const countries = new Map();
for (const { tool, event, country, hits } of results) {
  const row = tools.get(tool) ?? { tool, opened: 0, used: 0, yes: 0, no: 0, where: new Map() };
  if (event === "view") row.opened += hits;
  if (event === "use") {
    row.used += hits;
    row.where.set(country || "?", (row.where.get(country || "?") ?? 0) + hits);
    countries.set(country || "?", (countries.get(country || "?") ?? 0) + hits);
  }
  if (event === "vote-yes") row.yes += hits;
  if (event === "vote-no") row.no += hits;
  tools.set(tool, row);
}

const top = (counts, size) =>
  [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, size)
    .map(([country, hits]) => `${country} ${hits}`)
    .join(", ");

console.log(`Last ${days} days`);
console.table(
  [...tools.values()]
    .sort((a, b) => b.used - a.used || b.opened - a.opened)
    .map((row) => ({
      tool: row.tool,
      opened: row.opened,
      used: row.used,
      "used %": row.opened ? Math.round((row.used / row.opened) * 100) : 0,
      votes: row.yes || row.no ? `${row.yes} / ${row.no}` : "",
      countries: top(row.where, 3),
    })),
);
console.log(`Uses by country: ${top(countries, 12)}`);
