import { describe, expect, it } from "vitest";
import { absorb, findMoves, matchKeys, type Op, slide, toOps } from "./diff";

function encode(...lists: string[][]) {
  const ids = new Map<string, number>();
  const arrays = lists.map((list) =>
    Int32Array.from(list, (key) => {
      if (!ids.has(key)) ids.set(key, ids.size);
      return ids.get(key) ?? 0;
    }),
  );
  return { arrays, alphabet: ids.size };
}

function opsOf(left: string[], right: string[]) {
  const { arrays, alphabet } = encode(left, right);
  const [a, b] = arrays;
  return { ops: toOps(matchKeys(a, b, alphabet).runs, a.length, b.length), a, b };
}

const words = (text: string) => text.split(" ");

describe("word diff", () => {
  it("keeps the common words and isolates the edit", () => {
    const { ops } = opsOf(words("el pago es a treinta días"), words("el pago es a quince días"));
    expect(ops).toEqual([
      { equal: true, a0: 0, a1: 4, b0: 0, b1: 4 },
      { equal: false, a0: 4, a1: 5, b0: 4, b1: 5 },
      { equal: true, a0: 5, a1: 6, b0: 5, b1: 6 },
    ]);
  });

  it("aligns long repetitive text without inventing changes", () => {
    const sections = Array.from({ length: 300 }, (_, index) => `${index + 1}. Plazo el plazo es de doce meses Referencia ${index - (index % 12) + 1}.`);
    const left = sections.join(" ").split(" ");
    const right = sections.map((section, index) => (index === 150 ? section.replace("doce", "seis") : section)).join(" ").split(" ");
    const changes = opsOf(left, right).ops.filter((op) => !op.equal);
    expect(changes).toHaveLength(1);
    expect(left.slice(changes[0].a0, changes[0].a1)).toEqual(["doce"]);
  });

  it("merges a short common word between two edits", () => {
    const weights = { a: (from: number, to: number) => (to - from) * 5, b: (from: number, to: number) => (to - from) * 5 };
    const ops: Op[] = [
      { equal: true, a0: 0, a1: 3, b0: 0, b1: 3 },
      { equal: false, a0: 3, a1: 5, b0: 3, b1: 5 },
      { equal: true, a0: 5, a1: 6, b0: 5, b1: 6 },
      { equal: false, a0: 6, a1: 8, b0: 6, b1: 8 },
      { equal: true, a0: 8, a1: 12, b0: 8, b1: 12 },
    ];
    expect(absorb(ops, weights)).toEqual([
      { equal: true, a0: 0, a1: 3, b0: 0, b1: 3 },
      { equal: false, a0: 3, a1: 8, b0: 3, b1: 8 },
      { equal: true, a0: 8, a1: 12, b0: 8, b1: 12 },
    ]);
  });

  it("slides an added sentence to start after a full stop", () => {
    const left = words("Hola mundo . Chau .");
    const right = words("Hola mundo . Nuevo texto . Chau .");
    const { arrays } = encode(left, right);
    const [a, b] = arrays;
    const ops: Op[] = [
      { equal: true, a0: 0, a1: 2, b0: 0, b1: 2 },
      { equal: false, a0: 2, a1: 2, b0: 2, b1: 5 },
      { equal: true, a0: 2, a1: 5, b0: 5, b1: 8 },
    ];
    const score = (keys: string[]) => (token: number) => (keys[token - 1] === "." && /^\p{Lu}/u.test(keys[token] ?? "") ? 4 : 1);
    expect(slide(ops, a, b, { a: score(left), b: score(right) })).toEqual([
      { equal: true, a0: 0, a1: 3, b0: 0, b1: 3 },
      { equal: false, a0: 3, a1: 3, b0: 3, b1: 6 },
      { equal: true, a0: 3, a1: 5, b0: 6, b1: 8 },
    ]);
  });

  it("pairs a deleted block with the same block added elsewhere as a move", () => {
    const moved = words("las partes guardarán reserva sobre la información");
    const stays = words("el proveedor garantiza los repuestos instalados por un periodo de seis meses");
    const left = [...words("uno dos tres"), ...moved, ...stays, "fin"];
    const right = [...words("uno dos tres"), ...stays, ...moved, "fin"];
    const { ops, a, b } = opsOf(left, right);
    const count = (from: number, to: number) => to - from;
    const found = findMoves(
      ops.filter((op) => !op.equal),
      a,
      b,
      { a: count, b: count },
    );
    expect(found.moves).toHaveLength(1);
    expect(left.slice(found.moves[0].a0, found.moves[0].a1)).toEqual(moved);
    expect(right.slice(found.moves[0].b0, found.moves[0].b1)).toEqual(moved);
    expect(found.changes).toEqual([]);
  });
});
