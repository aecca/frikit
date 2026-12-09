import { afterEach, describe, expect, test, vi } from "vitest";
import { type CfdiQuery, consultaEnvelope, handleCfdi, printedExpression, readAcuse, readQueries, type SatCall, satService } from "./cfdi";

const query: CfdiQuery = {
  uuid: "1701AF73-E4B7-424C-B62A-78E761A8BDD1",
  issuer: "CVM210315KA7",
  receiver: "SOAJ850412ABA",
  total: "13775.0",
  seal: "63OYYA==",
};

const notFound =
  '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><ConsultaResponse xmlns="http://tempuri.org/"><ConsultaResult xmlns:a="http://schemas.datacontract.org/2004/07/Sat.Cfdi.Negocio.ConsultaCfdi.Servicio" xmlns:i="http://www.w3.org/2001/XMLSchema-instance"><a:CodigoEstatus>N - 602: Comprobante no encontrado.</a:CodigoEstatus><a:EsCancelable/><a:Estado>No Encontrado</a:Estado><a:EstatusCancelacion/><a:ValidacionEFOS/></ConsultaResult></ConsultaResponse></s:Body></s:Envelope>';

const active =
  '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><ConsultaResponse xmlns="http://tempuri.org/"><ConsultaResult xmlns:a="http://schemas.datacontract.org/2004/07/Sat.Cfdi.Negocio.ConsultaCfdi.Servicio" xmlns:i="http://www.w3.org/2001/XMLSchema-instance"><a:CodigoEstatus>S - Comprobante obtenido satisfactoriamente.</a:CodigoEstatus><a:EsCancelable>Cancelable con aceptación</a:EsCancelable><a:Estado>Vigente</a:Estado><a:EstatusCancelacion>En proceso</a:EstatusCancelacion><a:ValidacionEFOS>200</a:ValidacionEFOS></ConsultaResult></ConsultaResponse></s:Body></s:Envelope>';

const fault =
  '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><s:Fault><faultcode>s:Client</faultcode><faultstring>Bad request</faultstring></s:Fault></s:Body></s:Envelope>';

function post(body: string, headers: Record<string, string> = {}) {
  return new Request("https://frikit.app/api/cfdi", { method: "POST", body, headers: { "Content-Type": "application/json", ...headers } });
}

function sat(answer: (index: number) => Promise<Response> | Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const call: SatCall = async (url, init) => {
    calls.push({ url, init });
    return answer(calls.length - 1);
  };
  return { calls, call };
}

function xml(body: string, status = 200) {
  return new Response(body, { status, headers: { "Content-Type": "text/xml; charset=utf-8" } });
}

function waitFor(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("CFDI queries", () => {
  test("accept only the five fields the SAT asks for, in their official formats", () => {
    expect(readQueries(JSON.stringify([query]))).toEqual([query]);
    expect(readQueries(JSON.stringify([{ ...query, issuer: "Ñ&A010101AAA", total: "0.123457", seal: "qsIe6w+/" }]))).toEqual([
      { ...query, issuer: "Ñ&A010101AAA", total: "0.123457", seal: "qsIe6w+/" },
    ]);
    const rejected = [
      { ...query, name: "Cliente" },
      { uuid: query.uuid, issuer: query.issuer, receiver: query.receiver, total: query.total },
      { ...query, issuer: "cvm210315ka7" },
      { ...query, receiver: "SOAJ851312ABA" },
      { ...query, uuid: "1701AF73E4B7424CB62A78E761A8BDD1" },
      { ...query, total: "13775.00" },
      { ...query, total: "13775" },
      { ...query, total: 13775 },
      { ...query, seal: "63OYYA=" },
      { ...query, seal: "63O=YYAA" },
    ];
    for (const item of rejected) expect(readQueries(JSON.stringify([item]))).toBeNull();
    expect(readQueries('[{"uuid":"1701AF73-E4B7-424C-B62A-78E761A8BDD1","issuer":"CVM210315KA7","receiver":"SOAJ850412ABA","total":"13775.0","__proto__":"63OYYA=="}]')).toBeNull();
    expect(readQueries('[{"uuid":"1701AF73-E4B7-424C-B62A-78E761A8BDD1","issuer":"CVM210315KA7","receiver":"SOAJ850412ABA","total":"13775.0","toString":"63OYYA=="}]')).toBeNull();
    expect(readQueries(JSON.stringify(Array.from({ length: 51 }, () => query)))).toBeNull();
    expect(readQueries(JSON.stringify(Array.from({ length: 50 }, () => query)))).toHaveLength(50);
    expect(readQueries("[]")).toBeNull();
    expect(readQueries(JSON.stringify(query))).toBeNull();
    expect(readQueries(JSON.stringify([[query]]))).toBeNull();
    expect(readQueries("not json")).toBeNull();
  });

  test("build the printed expression of Anexo 20 and escape it for the SOAP body", () => {
    expect(printedExpression(query)).toBe(
      "https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?id=1701AF73-E4B7-424C-B62A-78E761A8BDD1&re=CVM210315KA7&rr=SOAJ850412ABA&tt=13775.0&fe=63OYYA==",
    );
    const ampersand = printedExpression({ ...query, issuer: "Ñ&A010101AAA" });
    expect(ampersand).toContain("&re=Ñ&amp;A010101AAA&rr=");
    expect(consultaEnvelope(ampersand)).toContain("&amp;re=Ñ&amp;amp;A010101AAA&amp;rr=");
    expect(consultaEnvelope("?a=foo&b=bar")).toBe(
      '<?xml version="1.0" encoding="UTF-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><c:Consulta xmlns:c="http://tempuri.org/"><c:expresionImpresa>?a=foo&amp;b=bar</c:expresionImpresa></c:Consulta></s:Body></s:Envelope>',
    );
  });
});

describe("SAT answers", () => {
  test("read the five values of the acknowledgment by their local names", () => {
    expect(readAcuse(notFound)).toEqual({ code: "N - 602: Comprobante no encontrado.", state: "No Encontrado", cancellable: "", cancellation: "", efos: "" });
    expect(readAcuse(active)).toEqual({
      code: "S - Comprobante obtenido satisfactoriamente.",
      state: "Vigente",
      cancellable: "Cancelable con aceptación",
      cancellation: "En proceso",
      efos: "200",
    });
    expect(readAcuse(active.replace("En proceso", "Cancelado sin aceptaci&#243;n &amp; listo"))?.cancellation).toBe("Cancelado sin aceptación & listo");
    expect(readAcuse(active.replace('<a:EsCancelable>Cancelable con aceptación</a:EsCancelable>', '<a:EsCancelable i:nil="true"/>'))?.cancellable).toBe("");
  });

  test("give nothing back for faults, empty results and oversized values", () => {
    expect(readAcuse(fault)).toBeNull();
    expect(readAcuse("<ConsultaResult/>")).toBeNull();
    expect(readAcuse(notFound.replace("N - 602: Comprobante no encontrado.", ""))).toBeNull();
    expect(readAcuse(active.replace("Vigente", "V".repeat(301)))).toBeNull();
    expect(readAcuse("")).toBeNull();
  });
});

describe("CFDI endpoint", () => {
  test("sends one SOAP query per CFDI and answers in the same order without caching", async () => {
    const answered = sat((index) => xml(index === 0 ? active : notFound));
    const response = await handleCfdi(post(JSON.stringify([query, { ...query, uuid: "6D5DD5C2-C5F6-4C4B-9A3F-4E1D6B8B1C2A" }])), answered.call);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      results: [
        { code: "S - Comprobante obtenido satisfactoriamente.", state: "Vigente", cancellable: "Cancelable con aceptación", cancellation: "En proceso", efos: "200" },
        { code: "N - 602: Comprobante no encontrado.", state: "No Encontrado", cancellable: "", cancellation: "", efos: "" },
      ],
    });
    expect(answered.calls).toHaveLength(2);
    const [first] = answered.calls;
    expect(first.url).toBe(satService);
    expect(first.url).toBe("https://consultaqr.facturaelectronica.sat.gob.mx/ConsultaCFDIService.svc");
    expect(first.init.method).toBe("POST");
    expect(first.init.headers).toEqual({ "Content-Type": "text/xml; charset=utf-8", SOAPAction: "http://tempuri.org/IConsultaCFDIService/Consulta" });
    expect(first.init.body).toBe(consultaEnvelope(printedExpression(query)));
    expect(first.init.signal).toBeInstanceOf(AbortSignal);
  });

  test("marks each CFDI the SAT did not answer and keeps the rest", async () => {
    const answers = sat((index) => {
      if (index === 1) throw new TypeError("network");
      if (index === 2) return xml(fault, 500);
      if (index === 3) return xml("<html>busy</html>");
      return xml(notFound);
    });
    const response = await handleCfdi(post(JSON.stringify([query, query, query, query, query])), answers.call);
    expect(response.status).toBe(200);
    const { results } = (await response.json()) as { results: unknown[] };
    expect(results.map((result) => result !== null)).toEqual([true, false, false, false, true]);
  });

  test("answers 502 when the SAT answers none", async () => {
    const response = await handleCfdi(post(JSON.stringify([query, query])), sat(() => xml(fault, 503)).call);
    expect(response.status).toBe(502);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  test("gives up on slow answers and does not start new queries after the batch deadline", async () => {
    const hanging = sat(
      () =>
        new Promise<Response>((_, reject) => {
          const { signal } = hanging.calls.at(-1)!.init;
          signal?.addEventListener("abort", () => reject(signal.reason));
        }),
    );
    expect((await handleCfdi(post(JSON.stringify([query])), hanging.call, { call: 20, batch: 1000 })).status).toBe(502);

    const slow = sat(async () => {
      await waitFor(40);
      return xml(notFound);
    });
    const response = await handleCfdi(post(JSON.stringify(Array.from({ length: 6 }, () => query))), slow.call, { call: 1000, batch: 10 });
    const { results } = (await response.json()) as { results: unknown[] };
    expect(slow.calls).toHaveLength(4);
    expect(results.map((result) => result !== null)).toEqual([true, true, true, true, false, false]);
  });

  test("asks the SAT at most four at a time", async () => {
    let open = 0;
    let most = 0;
    const counted = sat(async () => {
      open += 1;
      most = Math.max(most, open);
      await waitFor(5);
      open -= 1;
      return xml(notFound);
    });
    const response = await handleCfdi(post(JSON.stringify(Array.from({ length: 10 }, () => query))), counted.call);
    expect(response.status).toBe(200);
    expect(counted.calls).toHaveLength(10);
    expect(most).toBe(4);
  });

  test("turns away other methods, other sites, other types, big bodies and anything malformed without asking the SAT", async () => {
    const never = sat(() => xml(notFound));
    const valid = JSON.stringify([query]);
    const get = await handleCfdi(new Request("https://frikit.app/api/cfdi"), never.call);
    expect(get.status).toBe(405);
    expect(get.headers.get("Allow")).toBe("POST");
    expect((await handleCfdi(post(valid, { Origin: "https://example.com" }), never.call)).status).toBe(403);
    expect((await handleCfdi(post(valid, { "Content-Type": "text/plain" }), never.call)).status).toBe(415);
    expect((await handleCfdi(post(valid, { "Content-Length": "12001" }), never.call)).status).toBe(413);
    expect((await handleCfdi(post(`[${"0".repeat(12001)}]`), never.call)).status).toBe(413);
    expect((await handleCfdi(post(JSON.stringify([{ ...query, note: "x" }])), never.call)).status).toBe(400);
    expect(never.calls).toHaveLength(0);
    expect((await handleCfdi(post(valid, { Origin: "https://frikit.app" }), never.call)).status).toBe(200);
  });

  test("writes nothing to the console while it works", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((method) => vi.spyOn(console, method));
    await handleCfdi(post(JSON.stringify([query])), sat(() => xml(notFound)).call);
    await handleCfdi(post(JSON.stringify([query])), sat(() => Promise.reject(new Error("down"))).call);
    await handleCfdi(post("junk"), sat(() => xml(notFound)).call);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});
