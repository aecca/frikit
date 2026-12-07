import { describe, expect, it } from "vitest";
import type { SourcePage } from "./extract";
import { layoutPair } from "./layout";
import { compareDocuments } from "./logic";

type Line = string | { text: string; y: number; x?: number };

function page(lines: Line[]): SourcePage {
  let y = 110;
  const items = lines.map((line) => {
    const spec = typeof line === "string" ? { text: line, y } : line;
    if (typeof line === "string") y += 16;
    return {
      text: spec.text,
      x: spec.x ?? 72,
      y: spec.y,
      cos: 1,
      sin: 0,
      size: 11,
      ascent: 0.8,
      width: spec.text.length * 5.5,
      eol: true,
      family: "sans-serif",
    };
  });
  return { width: 595, height: 842, items };
}

const bodies = [
  [
    "Las partes guardarán reserva sobre la información técnica y comercial",
    "a la que tengan acceso con motivo del contrato, incluso después de su",
    "terminación, salvo mandato judicial o pedido de autoridad competente.",
  ],
  [
    "El PROVEEDOR garantiza los repuestos instalados por un periodo de seis",
    "meses y se compromete a reemplazar, sin costo, cualquier pieza que",
    "presente defectos de fabricación durante ese periodo.",
  ],
  [
    "Cualquiera de las partes podrá resolver el contrato ante el incumplimiento",
    "grave de la otra, previa comunicación notarial con un plazo de quince",
    "días para subsanar la falta.",
  ],
];

const body = bodies[0];

describe("text layout", () => {
  it("joins words split by a hyphen at the end of a line", () => {
    const left = [page(["El servicio de mante-", "nimiento se presta cada mes en la sede de Lima-", "Callao del CLIENTE."])];
    const right = [page(["El servicio de mantenimiento se presta cada mes en la sede de", "Lima-Callao del CLIENTE."])];
    expect(compareDocuments(left, right).changes).toEqual([]);
  });

  it("treats ligatures and typographic quotes like plain letters and quotes", () => {
    const left = [page(["La ﬁrma del acta es «indispensable» y la ‘conformidad’ también."])];
    const right = [page(['La firma del acta es "indispensable" y la \'conformidad\' también.'])];
    expect(compareDocuments(left, right).changes).toEqual([]);
  });

  it("keeps a number that ends a paragraph at the bottom of a page", () => {
    const left = [
      page([...body, "Toda controversia se resolverá según la cláusula", { text: "37.", y: 790 }]),
      page(["El arbitraje será de derecho."]),
    ];
    const right = [page([...body, "Toda controversia se resolverá según la cláusula 37.", "El arbitraje será de derecho."])];
    expect(compareDocuments(left, right).changes).toEqual([]);
  });

  it("leaves out page numbers that repeat in the same place", () => {
    const numbered = bodies.map((lines, index) => page([...lines, { text: String(index + 1), y: 800, x: 290 }]));
    const plain = [page(bodies.flat())];
    const result = compareDocuments(numbered, plain);
    expect(result.changes).toEqual([]);
    expect(result.left.repeated).toBe(true);
    expect(result.right.repeated).toBe(false);
  });

  it("compares a header that repeats on every page only once", () => {
    const header = { text: "Contrato de servicios · Confidencial", y: 40 };
    const [withHeader] = layoutPair(
      bodies.map((lines) => page([header, ...lines])),
      [page(body)],
    );
    expect(withHeader.furniture.text).toBe("Contrato de servicios · Confidencial");
    expect(withHeader.body.text).not.toContain("Confidencial");
    const result = compareDocuments(
      bodies.map((lines) => page([header, ...lines])),
      bodies.map((lines) => page(lines)),
    );
    expect(result.changes.map(({ kind, removed, furniture }) => ({ kind, removed, furniture }))).toEqual([
      { kind: "delete", removed: "Contrato de servicios · Confidencial", furniture: true },
    ]);
  });

  it("counts pages without text", () => {
    const result = compareDocuments([page(bodies[0]), page([]), page(bodies[1])], [page(bodies[0]), page(bodies[1])]);
    expect(result.left.textless).toEqual([1]);
    expect(result.right.textless).toEqual([]);
    expect(result.changes).toEqual([]);
  });
});
