import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { agentTools } from "~/tools/ruc/agent";
import { FrikitError } from "./contract";
import { createFrikit, type Frikit } from "./index";

const samples = resolve("app/tools/invoice-xml/samples");
const sampleFiles = readdirSync(samples)
  .filter((name) => name.endsWith(".xml"))
  .sort()
  .map((name) => resolve(samples, name));

const toolNames = [
  "check_peru_ruc",
  "check_mexico_rfc",
  "check_mexico_curp",
  "check_mexico_clabe",
  "check_argentina_cuit",
  "check_argentina_cbu",
  "check_chile_rut",
  "check_colombia_nit",
  "check_brazil_cpf",
  "check_brazil_cnpj",
  "check_ecuador_id",
  "check_uruguay_id",
  "read_invoice_xml",
  "compress_pdf",
  "count_business_days",
  "add_business_days",
  "list_public_holidays",
  "list_sunat_due_dates",
  "calculate_vat",
  "list_vat_rates",
  "calculate_peru_fee_receipt",
  "calculate_credit_card_minimum_payment",
  "calculate_net_salary_latam",
  "calculate_peru_cts",
  "calculate_peru_gratification",
  "calculate_peru_settlement",
  "calculate_mexico_finiquito",
  "calculate_brazil_termination",
  "calculate_colombia_settlement",
  "calculate_chile_finiquito",
  "calculate_brazil_13th_salary",
  "calculate_brazil_vacation_pay",
  "calculate_ecuador_decimos",
  "calculate_ecuador_settlement",
  "calculate_vacation_pay",
  "calculate_argentina_settlement",
  "calculate_uruguay_settlement",
  "calculate_aguinaldo",
  "find_tools",
];

let frikit: Frikit;

beforeEach(async () => {
  frikit = await createFrikit({ allow: [samples] });
});

afterEach(async () => {
  await frikit.close();
});

async function failure(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(FrikitError);
  return error as FrikitError;
}

describe("createFrikit", () => {
  it("describes every tool with schemas, needs and limits", () => {
    const tools = frikit.tools();
    expect(tools.map((tool) => tool.name)).toEqual(toolNames);
    for (const tool of tools) {
      expect(tool.input.type).toBe("object");
      expect(tool.output.type).toBe("object");
      expect(tool.limits.timeoutMs).toBeGreaterThan(0);
      expect(tool).not.toHaveProperty("run");
    }
    expect(tools.find((tool) => tool.name === "compress_pdf")?.needs).toEqual(["mupdf", "@jsquash/jpeg", "@jsquash/resize"]);
  });

  it("runs the same RUC check as the page's agent tool", async () => {
    const numbers = ["20131312955", "10-4625-8473-1", "20131312956", "abc"];
    const [web] = agentTools();
    const expected = await web.run({ numbers }, new AbortController().signal);
    expect(await frikit.run("check_peru_ruc", { numbers })).toEqual(expected);
  });

  it("reads invoice XML files and writes PDF and Excel artifacts", async () => {
    const progress: number[] = [];
    const result = await frikit.run(
      "read_invoice_xml",
      { files: sampleFiles, outputs: ["pdf", "xlsx"], lang: "en" },
      { onProgress: (value) => progress.push(value) },
    );
    expect(result.counts).toEqual({ invoices: 24, receipts: 2, problems: 0, repeated: 1 });
    const artifacts = result.artifacts as { name: string; path: string; mimeType: string }[];
    expect(artifacts).toHaveLength(25);
    expect(artifacts.at(-1)?.name).toBe("invoices.xlsx");
    expect(artifacts.every((artifact) => existsSync(artifact.path))).toBe(true);
    expect(progress.at(-1)).toBe(1);
    expect(progress).toEqual([...progress].sort((a, b) => a - b));
  });

  it("gives full detail on request", async () => {
    const result = await frikit.run("read_invoice_xml", { files: [resolve(samples, "pe-factura.xml")], detail: "full" });
    const [document] = result.documents as { invoice: { lines: unknown[]; seller: { taxId: { value: string } } } }[];
    expect(Array.isArray(document.invoice.lines)).toBe(true);
    expect(document.invoice.seller.taxId.value).toMatch(/^\d{11}$/);
  });

  it("explains invalid input", async () => {
    expect((await failure(frikit.run("check_peru_ruc", { numbers: "20131312955" }))).code).toBe("invalid_input");
    expect((await failure(frikit.run("read_invoice_xml", { files: [] }))).code).toBe("invalid_input");
    expect((await failure(frikit.run("read_invoice_xml", { files: ["a.xml"], outputs: ["docx"] }))).code).toBe("invalid_input");
    expect((await failure(frikit.run("compress_pdf", { file: "x.pdf", level: "max" }))).code).toBe("invalid_input");
    expect((await failure(frikit.run("compress_pdf", { file: "x.pdf", maxBytes: 1.5 }))).code).toBe("invalid_input");
  });

  it("says which tools only run in a browser, which page ids run here by another name and which don't exist", async () => {
    const browser = await failure(frikit.run("remove-background"));
    expect(browser.code).toBe("unavailable");
    expect(browser.details).toEqual({ runs: ["browser"], url: "https://frikit.app/quitar-fondo" });
    const missing = await failure(frikit.run("nope"));
    expect(missing.code).toBe("not_found");
    expect(missing.details.tools).toEqual(toolNames);
    const page = await failure(frikit.run("business-days"));
    expect(page.code).toBe("not_found");
    expect(page.details.tools).toEqual(["count_business_days", "add_business_days"]);
  });

  it("finds frikit tools and marks the ones that run here", async () => {
    const result = await frikit.run("find_tools", { query: "compress pdf", lang: "en" });
    const tools = result.tools as { id: string; here: string[]; url: string }[];
    const compress = tools.find((tool) => tool.id === "pdf-compress");
    expect(compress?.here).toEqual(["compress_pdf"]);
    expect(compress?.url).toMatch(/^https:\/\/frikit\.app\/en\//);
  });

  it("stops a call at its time limit or when cancelled", async () => {
    const timeout = await failure(frikit.run("read_invoice_xml", { files: sampleFiles }, { timeoutMs: 0 }));
    expect(timeout.code).toBe("timeout");
    const controller = new AbortController();
    controller.abort();
    expect((await failure(frikit.run("read_invoice_xml", { files: sampleFiles }, { signal: controller.signal }))).code).toBe("cancelled");
    expect((await frikit.run("check_peru_ruc", { numbers: ["20131312955"] })).validCount).toBe(1);
  });

  it("refuses calls after close", async () => {
    await frikit.close();
    expect((await failure(frikit.run("check_peru_ruc", { numbers: ["20131312955"] }))).code).toBe("unavailable");
  });
});
