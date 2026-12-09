import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { vocabulary } from "./labels";
import { readInvoiceFile } from "./logic";
import type { Invoice, SatQuery } from "./model";
import { askSat, type SatAnswer, type SatFailure, satQueriesOf, satReading, satSummary } from "./sat";

function invoiceOf(name: string): Invoice {
  const [entry] = readInvoiceFile(name, new Uint8Array(readFileSync(new URL(`./samples/${name}`, import.meta.url))));
  if (entry.result.kind !== "invoice") throw new Error(`${name} did not read as an invoice`);
  return entry.result.invoice;
}

const vigente: SatAnswer = {
  code: "S - Comprobante obtenido satisfactoriamente.",
  state: "Vigente",
  cancellable: "Cancelable con aceptación",
  cancellation: "",
  efos: "200",
};

function queryOf(index: number): SatQuery {
  return {
    uuid: `1701AF73-E4B7-424C-B62A-${String(index).padStart(12, "0")}`,
    issuer: "CVM210315KA7",
    receiver: "SOAJ850412ABA",
    total: "13775.0",
    seal: "63OYYA==",
  };
}

describe("satReading", () => {
  const vocab = vocabulary.es;

  it("says whether the CFDI is valid and how it can be cancelled", () => {
    expect(satReading(vigente, vocab)).toEqual({ state: "active", text: "Vigente", details: ["Cancelable con aceptación"], listed: undefined });
    expect(satReading({ ...vigente, cancellation: "En proceso" }, vocab).details).toEqual(["Cancelable con aceptación", "Cancelación en proceso"]);
    expect(satReading({ ...vigente, cancellation: "Solicitud rechazada" }, vocab).details).toEqual([
      "Cancelable con aceptación",
      "Cancelación rechazada por el receptor",
    ]);
  });

  it("tells how a cancelled CFDI was cancelled, without the cancellable note", () => {
    for (const [cancellation, detail] of [
      ["Cancelado sin aceptación", "Sin aceptación del receptor"],
      ["Cancelado con aceptación", "Con aceptación del receptor"],
      ["Plazo vencido", "Por plazo vencido"],
    ]) {
      expect(satReading({ ...vigente, state: "Cancelado", cancellable: "Cancelable sin aceptación", cancellation }, vocab)).toEqual({
        state: "cancelled",
        text: "Cancelado",
        details: [detail],
        listed: undefined,
      });
    }
  });

  it("reads the SAT's not found answer", () => {
    const missing = { code: "N - 602: Comprobante no encontrado.", state: "No Encontrado", cancellable: "", cancellation: "", efos: "" };
    expect(satReading(missing, vocab)).toEqual({ state: "missing", text: "No encontrado", details: [], listed: undefined });
    expect(satReading({ ...missing, state: "" }, vocab).state).toBe("missing");
  });

  it("warns when the issuer or a third party is on the 69-B list", () => {
    expect(satReading({ ...vigente, efos: "100" }, vocab).listed).toBe(vocab.sat.listed.issuer);
    expect(satReading({ ...vigente, efos: "101" }, vocab).listed).toBe(vocab.sat.listed.both);
    expect(satReading({ ...vigente, efos: "102" }, vocab).listed).toBe(vocab.sat.listed.third);
    expect(satReading({ ...vigente, efos: "103" }, vocab).listed).toBe(vocab.sat.listed.third);
    expect(satReading({ ...vigente, efos: "104" }, vocab).listed).toBe(vocab.sat.listed.both);
    expect(satReading({ ...vigente, efos: "201" }, vocab).listed).toBeUndefined();
  });

  it("shows the SAT's own words when they are new", () => {
    const novel = { code: "S - Comprobante obtenido satisfactoriamente.", state: "Suspendido", cancellable: "Otro", cancellation: "toString", efos: "constructor" };
    expect(satReading(novel, vocab)).toEqual({ state: undefined, text: "Suspendido", details: ["toString"], listed: undefined });
    expect(satReading({ ...novel, state: "" }, vocab).text).toBe("S - Comprobante obtenido satisfactoriamente.");
  });
});

describe("satSummary", () => {
  it("puts the whole answer in one line", () => {
    expect(satSummary({ ...vigente, efos: "100" }, vocabulary.en)).toBe(
      `Valid · Cancelling needs the receiver's acceptance · ${vocabulary.en.sat.listed.issuer}`,
    );
    expect(satSummary({ ...vigente, state: "Cancelado", cancellation: "Cancelado sin aceptación" }, vocabulary.pt)).toBe("Cancelado · Sem aceite do receptor");
  });
});

describe("satQueriesOf", () => {
  it("asks once per Mexican CFDI and skips other countries", () => {
    const income = invoiceOf("mx-ingreso-40.xml");
    const copy = { ...income, ids: { ...income.ids, sat: income.ids.sat && { ...income.ids.sat, uuid: income.ids.sat.uuid.toLowerCase() } } };
    const queries = satQueriesOf([income, invoiceOf("pe-factura.xml"), copy, invoiceOf("mx-pago-40.xml"), { ...income, country: "PE" as const }]);
    expect(queries).toEqual([income.ids.sat, invoiceOf("mx-pago-40.xml").ids.sat]);
    expect(queries[0]).toEqual({
      uuid: "1701AF73-E4B7-424C-B62A-78E761A8BDD1",
      issuer: "CVM210315KA7",
      receiver: "SOAJ850412ABA",
      total: "13775.0",
      seal: "63OYYA==",
    });
  });
});

describe("askSat", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function collect(queries: SatQuery[]) {
    const rounds: { queries: SatQuery[]; answers: (SatAnswer | SatFailure)[] }[] = [];
    await askSat(queries, (asked, answers) => rounds.push({ queries: asked, answers }));
    return rounds;
  }

  it("posts only the five values, ten CFDI at a time", async () => {
    const bodies: unknown[] = [];
    const fetch = vi.fn(async (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as SatQuery[];
      bodies.push(body);
      return Response.json({ results: body.map((query) => ({ ...vigente, code: query.uuid })) });
    });
    vi.stubGlobal("fetch", fetch);
    const queries = Array.from({ length: 23 }, (_, index) => ({ ...queryOf(index), file: "secreto.xml" }));
    const rounds = await collect(queries);
    expect(fetch).toHaveBeenCalledTimes(3);
    for (const [url, init] of fetch.mock.calls) {
      expect(url).toBe("/api/cfdi");
      expect(init.method).toBe("POST");
      expect(init.headers).toEqual({ "Content-Type": "application/json" });
    }
    expect(bodies.map((body) => (body as SatQuery[]).length)).toEqual([10, 10, 3]);
    expect(bodies.flat()).toEqual(Array.from({ length: 23 }, (_, index) => queryOf(index)));
    expect(rounds.map((round) => round.queries.length)).toEqual([10, 10, 3]);
    expect(rounds.flatMap((round) => round.answers.map((answer) => (typeof answer === "string" ? answer : answer.code)))).toEqual(
      queries.map((query) => query.uuid),
    );
  });

  it("marks a batch offline when the request does not leave", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    expect((await collect([queryOf(1), queryOf(2)]))[0].answers).toEqual(["offline", "offline"]);
  });

  it("marks what the server could not answer as unavailable", async () => {
    const replies = [
      new Response("Bad Gateway", { status: 502 }),
      new Response("<html></html>", { status: 200, headers: { "Content-Type": "text/html" } }),
      Response.json({ results: "nope" }),
      Response.json({ results: [vigente, null, { ...vigente, efos: 200 }] }),
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => replies.shift()),
    );
    const three = [queryOf(1), queryOf(2), queryOf(3)];
    const answers: (SatAnswer | SatFailure)[][] = [];
    for (let round = 0; round < 4; round += 1) answers.push((await collect(three))[0].answers);
    expect(answers).toEqual([
      ["unavailable", "unavailable", "unavailable"],
      ["unavailable", "unavailable", "unavailable"],
      ["unavailable", "unavailable", "unavailable"],
      [vigente, "unavailable", "unavailable"],
    ]);
  });
});
