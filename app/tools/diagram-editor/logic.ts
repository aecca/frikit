export type DiagramMode = "flowchart" | "sequence" | "er";

export type FlowNode = { id: string; label: string; shape: "rect" | "round" | "diamond" };
export type FlowEdge = { from: string; to: string; label?: string; dashed?: boolean };
export type FlowchartModel = { kind: "flowchart"; direction: "TD" | "LR"; nodes: FlowNode[]; edges: FlowEdge[] };

export type SequenceStep = { from: string; to: string; label: string; dashed: boolean };
export type SequenceModel = { kind: "sequence"; actors: string[]; steps: SequenceStep[] };

export type ErColumn = { name: string; type: string; pk?: boolean; fk?: string };
export type ErTable = { name: string; columns: ErColumn[] };
export type ErRelation = { from: string; to: string; label?: string };
export type ErModel = { kind: "er"; tables: ErTable[]; relations: ErRelation[] };

export type DiagramModel = FlowchartModel | SequenceModel | ErModel;

export const sampleDiagrams: Record<DiagramMode, string> = {
  flowchart: `flowchart LR
  U([Usuario]) --> A[Sube archivo PDF]
  A --> B{¿Tiene texto?}
  B -->|Sí| C[Extrae tablas y texto]
  B -->|No| D[Ejecuta OCR local]
  C --> E([Descarga Excel / Word])
  D --> E`,
  sequence: `sequenceDiagram
  Usuario -> Navegador: Arrastra archivo PDF
  Navegador -> Worker: Procesa en WebAssembly
  Worker -->> Navegador: Resultado listo
  Navegador -->> Usuario: Descarga inmediata`,
  er: `CREATE TABLE clientes (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  ruc TEXT UNIQUE
);

CREATE TABLE facturas (
  id INTEGER PRIMARY KEY,
  cliente_id INTEGER REFERENCES clientes(id),
  fecha DATE,
  total NUMERIC
);

CREATE TABLE detalle_factura (
  id INTEGER PRIMARY KEY,
  factura_id INTEGER REFERENCES facturas(id),
  producto TEXT,
  monto NUMERIC
);`,
};

function parseNodeToken(raw: string): FlowNode {
  const trimmed = raw.trim();
  const round = trimmed.match(/^([A-Za-z0-9_-]+)\s*\(\[([^\]]+)\]\)$/) ?? trimmed.match(/^([A-Za-z0-9_-]+)\s*\(([^)]+)\)$/);
  if (round) return { id: round[1], label: round[2].trim(), shape: "round" };
  const diamond = trimmed.match(/^([A-Za-z0-9_-]+)\s*\{([^}]+)\}$/);
  if (diamond) return { id: diamond[1], label: diamond[2].trim(), shape: "diamond" };
  const rect = trimmed.match(/^([A-Za-z0-9_-]+)\s*\[([^\]]+)\]$/);
  if (rect) return { id: rect[1], label: rect[2].trim(), shape: "rect" };
  const id = trimmed.replace(/[^A-Za-z0-9_-]/g, "") || trimmed;
  return { id, label: trimmed, shape: "rect" };
}

export function parseFlowchart(source: string): FlowchartModel {
  const lines = source.replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("%%") && !l.startsWith("#"));
  let direction: "TD" | "LR" = "TD";
  const nodeMap = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];

  const register = (node: FlowNode) => {
    const existing = nodeMap.get(node.id);
    if (!existing || (existing.label === existing.id && node.label !== node.id)) {
      nodeMap.set(node.id, node);
    }
  };

  for (const line of lines) {
    const header = line.match(/^(?:flowchart|graph)\s+(TD|TB|LR)$/i);
    if (header) {
      direction = header[1].toUpperCase() === "LR" ? "LR" : "TD";
      continue;
    }
    const edgeMatch = line.match(/^(.+?)\s*(-->|\.\.->|-\.->|->)\s*(?:\|([^|]+)\|)?\s*(.+)$/);
    if (edgeMatch) {
      const fromNode = parseNodeToken(edgeMatch[1]);
      const toNode = parseNodeToken(edgeMatch[4]);
      register(fromNode);
      register(toNode);
      edges.push({
        from: fromNode.id,
        to: toNode.id,
        label: edgeMatch[3]?.trim(),
        dashed: edgeMatch[2].includes("."),
      });
      continue;
    }
    if (/^[A-Za-z0-9_-]+[\[\(\{]/.test(line)) {
      register(parseNodeToken(line));
    }
  }

  return { kind: "flowchart", direction, nodes: [...nodeMap.values()], edges };
}

export function parseSequence(source: string): SequenceModel {
  const lines = source.replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("%%") && !l.startsWith("#"));
  const actors: string[] = [];
  const steps: SequenceStep[] = [];
  const addActor = (name: string) => {
    const clean = name.trim();
    if (clean && !actors.includes(clean)) actors.push(clean);
  };

  for (const line of lines) {
    if (/^sequenceDiagram$/i.test(line)) continue;
    const part = line.match(/^participant\s+(.+)$/i);
    if (part) {
      addActor(part[1]);
      continue;
    }
    const msg = line.match(/^([^->:]+?)\s*(-->>|-->|->>|->)\s*([^:]+?)\s*:\s*(.*)$/);
    if (msg) {
      const from = msg[1].trim();
      const to = msg[3].trim();
      addActor(from);
      addActor(to);
      steps.push({ from, to, label: msg[4].trim(), dashed: msg[2].startsWith("--") });
    }
  }
  return { kind: "sequence", actors, steps };
}

export function parseErFromSqlOrDsl(source: string): ErModel {
  const tables: ErTable[] = [];
  const relations: ErRelation[] = [];

  // 1) Parse SQL CREATE TABLE statements
  const sqlRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"']?([A-Za-z0-9_]+)[`"']?\s*\(([\s\S]*?)\)\s*;/gi;
  for (const match of source.matchAll(sqlRegex)) {
    const tableName = match[1];
    const body = match[2];
    const columns: ErColumn[] = [];
    for (const rawLine of body.split(",\n")) {
      const line = rawLine.replace(/--[^\n]*/g, "").trim().replace(/,$/, "");
      if (!line) continue;
      const fkConstraint = line.match(/FOREIGN\s+KEY\s*\([^)]+\)\s*REFERENCES\s+[`"']?([A-Za-z0-9_]+)[`"']?/i);
      if (fkConstraint) {
        relations.push({ from: tableName, to: fkConstraint[1], label: "FK" });
        continue;
      }
      if (/^(?:PRIMARY\s+KEY|UNIQUE|CHECK|CONSTRAINT)\b/i.test(line)) continue;
      const colMatch = line.match(/^[`"']?([A-Za-z0-9_]+)[`"']?\s+([A-Za-z0-9_()]+)/);
      if (!colMatch) continue;
      const pk = /\bPRIMARY\s+KEY\b/i.test(line);
      const ref = line.match(/\bREFERENCES\s+[`"']?([A-Za-z0-9_]+)[`"']?/i)?.[1];
      if (ref) relations.push({ from: tableName, to: ref, label: colMatch[1] });
      columns.push({ name: colMatch[1], type: colMatch[2].toUpperCase(), pk, fk: ref });
    }
    if (columns.length > 0) tables.push({ name: tableName, columns });
  }

  // 2) Fallback: Mermaid-style erDiagram blocks `TABLE { type name PK }` + `A ||--o{ B : label`
  if (tables.length === 0) {
    for (const match of source.matchAll(/([A-Za-z0-9_]+)\s*\{([\s\S]*?)\}/g)) {
      const tableName = match[1];
      const columns: ErColumn[] = match[2]
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const parts = line.split(/\s+/);
          return {
            type: (parts[0] ?? "TEXT").toUpperCase(),
            name: parts[1] ?? parts[0] ?? "col",
            pk: /\bPK\b/i.test(line),
            fk: /\bFK\b/i.test(line) ? "FK" : undefined,
          };
        });
      tables.push({ name: tableName, columns });
    }
    for (const rel of source.matchAll(/([A-Za-z0-9_]+)\s+[|}o-]{2,}\s+([A-Za-z0-9_]+)(?:\s*:\s*([^\n]+))?/g)) {
      relations.push({ from: rel[1], to: rel[2], label: rel[3]?.trim() });
    }
  }

  return { kind: "er", tables, relations };
}

export function parseDiagram(source: string): DiagramModel {
  const trimmed = source.trim();
  if (/^sequenceDiagram\b/i.test(trimmed) || (/->/.test(trimmed) && /:/.test(trimmed) && !/^(?:flowchart|graph)\b/i.test(trimmed) && !/CREATE\s+TABLE/i.test(trimmed))) {
    return parseSequence(trimmed);
  }
  if (/CREATE\s+TABLE\b/i.test(trimmed) || /^erDiagram\b/i.test(trimmed)) {
    return parseErFromSqlOrDsl(trimmed);
  }
  return parseFlowchart(trimmed);
}

function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function renderFlowchartSvg(model: FlowchartModel): string {
  if (model.nodes.length === 0) return "";
  // Assign topological layers via BFS from roots
  const incoming = new Map<string, number>(model.nodes.map((n) => [n.id, 0]));
  const adj = new Map<string, string[]>(model.nodes.map((n) => [n.id, []]));
  for (const e of model.edges) {
    incoming.set(e.to, (incoming.get(e.to) ?? 0) + 1);
    adj.get(e.from)?.push(e.to);
  }
  const layer = new Map<string, number>();
  const queue = model.nodes.filter((n) => (incoming.get(n.id) ?? 0) === 0).map((n) => n.id);
  if (queue.length === 0) queue.push(model.nodes[0].id);
  for (const root of queue) layer.set(root, 0);
  const visited = new Set<string>();
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (visited.has(cur)) continue;
    visited.add(cur);
    const curL = layer.get(cur) ?? 0;
    for (const next of adj.get(cur) ?? []) {
      layer.set(next, Math.max(layer.get(next) ?? 0, curL + 1));
      if (!visited.has(next)) queue.push(next);
    }
  }
  for (const n of model.nodes) if (!layer.has(n.id)) layer.set(n.id, 0);

  const groups = new Map<number, FlowNode[]>();
  for (const n of model.nodes) {
    const l = layer.get(n.id) ?? 0;
    const list = groups.get(l) ?? [];
    list.push(n);
    groups.set(l, list);
  }

  const nodeW = 168;
  const nodeH = 54;
  const gapX = 72;
  const gapY = 64;
  const pad = 42;
  const isLR = model.direction === "LR";

  const pos = new Map<string, { x: number; y: number }>();
  const sortedLayers = [...groups.keys()].sort((a, b) => a - b);
  const maxPerLayer = Math.max(...sortedLayers.map((l) => groups.get(l)!.length));

  sortedLayers.forEach((l, li) => {
    const items = groups.get(l)!;
    items.forEach((node, idx) => {
      const offset = ((maxPerLayer - items.length) * (isLR ? nodeH + gapY : nodeW + gapX)) / 2;
      const x = isLR ? pad + li * (nodeW + gapX) : pad + offset + idx * (nodeW + gapX);
      const y = isLR ? pad + offset + idx * (nodeH + gapY) : pad + li * (nodeH + gapY);
      pos.set(node.id, { x, y });
    });
  });

  const width = isLR
    ? pad * 2 + sortedLayers.length * nodeW + Math.max(0, sortedLayers.length - 1) * gapX
    : pad * 2 + maxPerLayer * nodeW + Math.max(0, maxPerLayer - 1) * gapX;
  const height = isLR
    ? pad * 2 + maxPerLayer * nodeH + Math.max(0, maxPerLayer - 1) * gapY
    : pad * 2 + sortedLayers.length * nodeH + Math.max(0, sortedLayers.length - 1) * gapY;

  const edgeSvg = model.edges
    .map((e) => {
      const a = pos.get(e.from);
      const b = pos.get(e.to);
      if (!a || !b) return "";
      const x1 = isLR ? a.x + nodeW : a.x + nodeW / 2;
      const y1 = isLR ? a.y + nodeH / 2 : a.y + nodeH;
      const x2 = isLR ? b.x : b.x + nodeW / 2;
      const y2 = isLR ? b.y + nodeH / 2 : b.y;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const d = isLR ? `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}` : `M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`;
      const label = e.label
        ? `<rect x="${mx - e.label.length * 3.8 - 8}" y="${my - 11}" width="${e.label.length * 7.6 + 16}" height="20" rx="10" fill="#ffffff" stroke="#e4e4e7"/><text x="${mx}" y="${my + 3}" text-anchor="middle" font-size="11" font-weight="600" fill="#52525b">${escapeXml(e.label)}</text>`
        : "";
      return `<path d="${d}" fill="none" stroke="#71717a" stroke-width="2"${e.dashed ? ' stroke-dasharray="5 4"' : ""} marker-end="url(#arrow)"/>${label}`;
    })
    .join("");

  const nodeSvg = model.nodes
    .map((n) => {
      const p = pos.get(n.id)!;
      const cx = p.x + nodeW / 2;
      const cy = p.y + nodeH / 2;
      const shape =
        n.shape === "diamond"
          ? `<polygon points="${cx},${p.y - 6} ${p.x + nodeW + 6},${cy} ${cx},${p.y + nodeH + 6} ${p.x - 6},${cy}" fill="#fff7ed" stroke="#ea580c" stroke-width="2"/>`
          : n.shape === "round"
            ? `<rect x="${p.x}" y="${p.y}" width="${nodeW}" height="${nodeH}" rx="27" fill="#eff6ff" stroke="#2563eb" stroke-width="2"/>`
            : `<rect x="${p.x}" y="${p.y}" width="${nodeW}" height="${nodeH}" rx="10" fill="#ffffff" stroke="#27272a" stroke-width="2"/>`;
      return `${shape}<text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="13" font-weight="600" fill="#18181b">${escapeXml(n.label.slice(0, 26))}</text>`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="font-family:system-ui,-apple-system,sans-serif;background:#fafaf9"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#71717a"/></marker></defs>${edgeSvg}${nodeSvg}</svg>`;
}

function renderSequenceSvg(model: SequenceModel): string {
  if (model.actors.length === 0) return "";
  const colW = 190;
  const padX = 60;
  const topY = 30;
  const boxH = 38;
  const rowH = 54;
  const width = padX * 2 + Math.max(1, model.actors.length - 1) * colW + 130;
  const height = topY + boxH + 36 + model.steps.length * rowH + 40;
  const xOf = (actor: string) => padX + 65 + model.actors.indexOf(actor) * colW;

  const lifelines = model.actors
    .map((actor) => {
      const x = xOf(actor);
      return `<line x1="${x}" y1="${topY + boxH}" x2="${x}" y2="${height - 24}" stroke="#d4d4d8" stroke-width="2" stroke-dasharray="5 5"/><rect x="${x - 65}" y="${topY}" width="130" height="${boxH}" rx="8" fill="#ffffff" stroke="#27272a" stroke-width="2"/><text x="${x}" y="${topY + 24}" text-anchor="middle" font-size="13" font-weight="600" fill="#18181b">${escapeXml(actor)}</text>`;
    })
    .join("");

  const stepsSvg = model.steps
    .map((step, idx) => {
      const x1 = xOf(step.from);
      const x2 = xOf(step.to);
      const y = topY + boxH + 44 + idx * rowH;
      const mid = (x1 + x2) / 2;
      return `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${step.dashed ? "#2563eb" : "#18181b"}" stroke-width="2"${step.dashed ? ' stroke-dasharray="6 4"' : ""} marker-end="url(#arrow)"/><text x="${mid}" y="${y - 9}" text-anchor="middle" font-size="12" font-weight="500" fill="#27272a">${escapeXml(step.label)}</text>`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="font-family:system-ui,-apple-system,sans-serif;background:#fafaf9"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#18181b"/></marker></defs>${lifelines}${stepsSvg}</svg>`;
}

function renderErSvg(model: ErModel): string {
  if (model.tables.length === 0) return "";
  const cardW = 240;
  const headerH = 36;
  const rowH = 26;
  const gapX = 64;
  const gapY = 56;
  const pad = 40;
  const cols = Math.min(3, Math.max(1, model.tables.length));

  const positions = new Map<string, { x: number; y: number; h: number }>();
  const rowHeights: number[] = [];
  model.tables.forEach((tbl, idx) => {
    const r = Math.floor(idx / cols);
    const h = headerH + Math.max(1, tbl.columns.length) * rowH + 10;
    rowHeights[r] = Math.max(rowHeights[r] ?? 0, h);
  });

  model.tables.forEach((tbl, idx) => {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    const y = pad + rowHeights.slice(0, r).reduce((a, b) => a + b + gapY, 0);
    const x = pad + c * (cardW + gapX);
    const h = headerH + Math.max(1, tbl.columns.length) * rowH + 10;
    positions.set(tbl.name, { x, y, h });
  });

  const width = pad * 2 + cols * cardW + (cols - 1) * gapX;
  const height = pad * 2 + rowHeights.reduce((a, b) => a + b, 0) + Math.max(0, rowHeights.length - 1) * gapY;

  const relSvg = model.relations
    .map((rel) => {
      const a = positions.get(rel.from);
      const b = positions.get(rel.to);
      if (!a || !b) return "";
      const x1 = a.x < b.x ? a.x + cardW : a.x;
      const y1 = a.y + headerH / 2;
      const x2 = a.x < b.x ? b.x : b.x + cardW;
      const y2 = b.y + headerH / 2;
      const mx = (x1 + x2) / 2;
      return `<path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}" fill="none" stroke="#ea580c" stroke-width="2" marker-end="url(#erArrow)"/>`;
    })
    .join("");

  const tableSvg = model.tables
    .map((tbl) => {
      const p = positions.get(tbl.name)!;
      const rows = tbl.columns
        .map((col, idx) => {
          const y = p.y + headerH + 18 + idx * rowH;
          const badge = col.pk ? "PK" : col.fk ? "FK" : "";
          const badgeSvg = badge
            ? `<text x="${p.x + 12}" y="${y}" font-size="10" font-weight="700" fill="${col.pk ? "#ea580c" : "#2563eb"}">${badge}</text>`
            : "";
          return `${badgeSvg}<text x="${p.x + (badge ? 34 : 12)}" y="${y}" font-size="12" font-weight="500" fill="#18181b">${escapeXml(col.name)}</text><text x="${p.x + cardW - 12}" y="${y}" text-anchor="end" font-size="11" fill="#71717a">${escapeXml(col.type.slice(0, 12))}</text>`;
        })
        .join("");
      return `<rect x="${p.x}" y="${p.y}" width="${cardW}" height="${p.h}" rx="10" fill="#ffffff" stroke="#27272a" stroke-width="2"/><path d="M${p.x},${p.y + headerH} H${p.x + cardW}" stroke="#e4e4e7" stroke-width="1.5"/><text x="${p.x + 12}" y="${p.y + 23}" font-size="13" font-weight="700" fill="#18181b">${escapeXml(tbl.name)}</text>${rows}`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="font-family:system-ui,-apple-system,sans-serif;background:#fafaf9"><defs><marker id="erArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#ea580c"/></marker></defs>${relSvg}${tableSvg}</svg>`;
}

export function renderDiagramSvg(model: DiagramModel): string {
  if (model.kind === "sequence") return renderSequenceSvg(model);
  if (model.kind === "er") return renderErSvg(model);
  return renderFlowchartSvg(model);
}
