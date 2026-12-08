export type HeaderRule = { path: string; pattern: RegExp; set: Map<string, string>; unset: string[] };

const pathLine = /^([^\s]+:\/\/|\/)/;

function patternOf(path: string) {
  const source = path
    .replace(/[-/\\^$+?.()|[\]{}]/g, "\\$&")
    .replace(/\*/g, "(?<splat>.*)")
    .replace(/:([A-Za-z]\w*)/g, "(?<$1>[^/]+)");
  return new RegExp(`^${source}$`);
}

export function readHeaderRules(text: string): HeaderRule[] {
  const rules: HeaderRule[] = [];
  let rule: HeaderRule | undefined;
  for (const line of text.split("\n").map((raw) => raw.trim())) {
    if (!line || line.startsWith("#")) continue;
    if (pathLine.test(line)) {
      rule = { path: line, pattern: patternOf(line), set: new Map(), unset: [] };
      rules.push(rule);
      continue;
    }
    if (!rule) continue;
    const colon = line.indexOf(":");
    if (colon === -1) {
      if (line.startsWith("!")) rule.unset.push(line.slice(1).trim().toLowerCase());
      continue;
    }
    const name = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (!name || !value || name.includes(" ")) continue;
    const earlier = rule.set.get(name);
    rule.set.set(name, earlier ? `${earlier}, ${value}` : value);
  }
  return rules.filter((rule) => rule.set.size > 0 || rule.unset.length > 0);
}

function fill(value: string, groups: Record<string, string>) {
  return Object.entries(groups).reduce((text, [name, part]) => text.replaceAll(`:${name}`, part), value);
}

export function applyHeaderRules(rules: HeaderRule[], pathname: string, headers: Headers) {
  const added = new Set<string>();
  for (const rule of rules) {
    const match = rule.pattern.exec(pathname);
    if (!match) continue;
    for (const name of rule.unset) headers.delete(name);
    for (const [name, value] of rule.set) {
      const filled = fill(value, match.groups ?? {});
      if (added.has(name)) headers.append(name, filled);
      else headers.set(name, filled);
      added.add(name);
    }
  }
  return headers;
}
