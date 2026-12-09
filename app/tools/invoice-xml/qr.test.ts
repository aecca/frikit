import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import * as reader from "zxing-wasm/reader";
import type { SatQuery } from "./model";
import { dianQrText, dianSearchUrl, type ModuleGrid, qrGrid, satQrText, satQuery, satTotal, sunatQrText } from "./qr";

const require = createRequire(import.meta.url);

beforeAll(() => {
  const bytes = readFileSync(require.resolve("zxing-wasm/reader/zxing_reader.wasm"));
  reader.prepareZXingModule({ overrides: { wasmBinary: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) } });
});

async function scan(grid: ModuleGrid) {
  const scale = 4;
  const quiet = 4;
  const width = (grid.columns + quiet * 2) * scale;
  const height = (grid.rows + quiet * 2) * scale;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let row = 0; row < grid.rows; row += 1) {
    for (let column = 0; column < grid.columns; column += 1) {
      if (!grid.dark(row, column)) continue;
      for (let y = (row + quiet) * scale; y < (row + quiet + 1) * scale; y += 1) {
        for (let x = (column + quiet) * scale; x < (column + quiet + 1) * scale; x += 1) {
          const index = (y * width + x) * 4;
          data[index] = data[index + 1] = data[index + 2] = 0;
        }
      }
    }
  }
  const [found] = await reader.readBarcodes({ width, height, data, colorSpace: "srgb" as const }, { formats: ["QRCode"] });
  return { text: found?.text, ecLevel: found?.ecLevel };
}

const query: SatQuery = {
  uuid: "1701AF73-E4B7-424C-B62A-78E761A8BDD1",
  issuer: "CVM210315KA7",
  receiver: "SOAJ850412ABA",
  total: "13775.0",
  seal: "63OYYA==",
};

describe("satTotal", () => {
  it("writes the total with up to six decimals and no needless zeros", () => {
    expect(satTotal("123.45")).toBe("123.45");
    expect(satTotal("0.123456")).toBe("0.123456");
    expect(satTotal("0.1234561")).toBe("0.123456");
    expect(satTotal("0.1234565")).toBe("0.123457");
    expect(satTotal("0.9999995")).toBe("1.0");
    expect(satTotal("1000.00000")).toBe("1000.0");
    expect(satTotal("13775.00")).toBe("13775.0");
    expect(satTotal(" 580 ")).toBe("580.0");
    expect(satTotal("007.50")).toBe("7.5");
    expect(satTotal("0")).toBe("0.0");
    expect(satTotal("0.00")).toBe("0.0");
    expect(satTotal("123456789012345678.999999")).toBe("123456789012345678.999999");
  });

  it("gives nothing for what is not an amount", () => {
    for (const text of [undefined, "", ".", "-5.00", "1e3", "1,000.00", "12.5.1"]) expect(satTotal(text)).toBeUndefined();
  });
});

describe("satQuery", () => {
  it("keeps the five values when each has the SAT format", () => {
    expect(satQuery(query)).toEqual(query);
    expect(satQuery({ ...query, uuid: query.uuid.toLowerCase(), issuer: "M&A010101AB1", receiver: "ÑAÑO800229AB1", total: "0.0" })).toEqual({
      ...query,
      uuid: query.uuid.toLowerCase(),
      issuer: "M&A010101AB1",
      receiver: "ÑAÑO800229AB1",
      total: "0.0",
    });
  });

  it("drops the query when one value would make the SAT refuse it", () => {
    for (const change of [
      { uuid: "1701AF73E4B7424CB62A78E761A8BDD1" },
      { uuid: undefined },
      { issuer: "cvm210315ka7" },
      { issuer: "CVM211315KA7" },
      { receiver: "SOAJ850432ABA" },
      { receiver: "SOAJ850412AB" },
      { total: "13775" },
      { total: "13775.00" },
      { total: "013775.0" },
      { total: "13775.1234567" },
      { seal: "63OYYA=" },
      { seal: "63OY=YA=" },
      { seal: "63OYYA==A" },
    ]) {
      expect(satQuery({ ...query, ...change }), JSON.stringify(change)).toBeUndefined();
    }
  });
});

describe("satQrText", () => {
  it("builds the URL of rubro I.D of Anexo 20", () => {
    expect(satQrText(query)).toBe(
      "https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?id=1701AF73-E4B7-424C-B62A-78E761A8BDD1&re=CVM210315KA7&rr=SOAJ850412ABA&tt=13775.0&fe=63OYYA==",
    );
  });

  it("writes an ampersand inside an RFC as &amp;", () => {
    expect(satQrText({ ...query, issuer: "M&A010101AB1", receiver: "Ñ&B800229AB1" })).toContain("&re=M&amp;A010101AB1&rr=Ñ&amp;B800229AB1&tt=");
  });

  it("reads back from the drawn code", async () => {
    expect(await scan(qrGrid(satQrText(query), "M"))).toEqual({ text: satQrText(query), ecLevel: "M" });
  });
});

describe("sunatQrText", () => {
  it("joins the ten values in the order SUNAT sets, separated by |", () => {
    expect(
      sunatQrText({
        ruc: "20987654326",
        type: "01",
        series: "F001",
        number: "00000482",
        igv: "417.60",
        total: "2737.60",
        issued: "2026-11-18",
        buyerType: "6",
        buyerId: "20991234561",
        digest: "1RlL6/YVb3P60WAFV2sotU34XkE=",
      }),
    ).toBe("20987654326|01|F001|00000482|417.60|2737.60|2026-11-18|6|20991234561|1RlL6/YVb3P60WAFV2sotU34XkE=");
  });

  it("leaves a missing value empty and keeps its place", () => {
    expect(sunatQrText({ ruc: "20981234562", type: "03", series: "B002", number: "00012345", total: "25.90", issued: "2026-11-29" })).toBe(
      "20981234562|03|B002|00012345||25.90|2026-11-29|||",
    );
  });

  it("reads back from the drawn code at level Q", async () => {
    const text = "20987654326|01|F001|00000482|417.60|2737.60|2026-11-18|6|20991234561|1RlL6/YVb3P60WAFV2sotU34XkE=";
    expect(await scan(qrGrid(text, "Q"))).toEqual({ text, ecLevel: "Q" });
  });
});

describe("dianQrText", () => {
  const cufe = "b68f1499e9dbf3cc28db03669831ff953c3ad8f5ceee72511eb5d627b62d76727e51ca8fe9cfe0b61dbe5d53fb5afa31";

  it("writes one line per field of section 11.7 and ends with the search URL", () => {
    expect(
      dianQrText({
        number: "FV1045",
        date: "2026-11-19",
        time: "09:30:12-05:00",
        issuer: "909.876.543",
        buyer: "909 123-456",
        subtotal: 2553500,
        vat: 320525,
        otherTaxes: 0,
        total: 2874025.004,
        label: "CUFE",
        key: cufe,
        url: dianSearchUrl(cufe, false),
      }),
    ).toBe(
      [
        "NumFac: FV1045",
        "FecFac: 2026-11-19",
        "HorFac: 09:30:12-05:00",
        "NitFac: 909876543",
        "DocAdq: 909123456",
        "ValFac: 2553500.00",
        "ValIva: 320525.00",
        "ValOtroIm: 0.00",
        "ValTolFac: 2874025.00",
        `CUFE: ${cufe}`,
        `https://catalogo-vpfe.dian.gov.co/document/searchqr?documentkey=${cufe}`,
      ].join("\n"),
    );
  });

  it("points test documents to the habilitación catalog", () => {
    expect(dianSearchUrl("abc", true)).toBe("https://catalogo-vpfe-hab.dian.gov.co/document/searchqr?documentkey=abc");
  });
});
