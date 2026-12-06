import { describe, expect, it } from "vitest";
import { inReadingOrder, isConfirmed, nativeCode, readContent, securityLabel, uniqueCodes } from "./logic";

describe("readContent: links", () => {
  it("shows the full address and its host", () => {
    expect(readContent("https://ejemplo.pe/pago?id=42")).toEqual({
      kind: "link",
      url: "https://ejemplo.pe/pago?id=42",
      host: "ejemplo.pe",
    });
    expect(readContent("  HTTP://EJEMPLO.COM.BR/PROMO \n")).toEqual({
      kind: "link",
      url: "http://ejemplo.com.br/PROMO",
      host: "ejemplo.com.br",
    });
  });

  it("names the real host behind tricks", () => {
    expect(readContent("https://mibanco.pe@estafa.example/login")).toMatchObject({ host: "estafa.example" });
    expect(readContent("https://bаnco.pe/")).toMatchObject({ host: "xn--bnco-53d.pe" });
    expect(readContent("https://bücher.de")).toMatchObject({ host: "xn--bcher-kva.de", url: "https://xn--bcher-kva.de/" });
  });

  it("leaves other schemes and broken addresses as text", () => {
    for (const text of ["javascript:alert(1)", "www.ejemplo.pe", "https://", "https://ejemplo.pe/a b", "mailto:ana@ejemplo.pe"]) {
      expect(readContent(text)).toEqual({ kind: "text", text });
    }
  });
});

describe("readContent: Wi-Fi", () => {
  it("reads the network, security and password", () => {
    expect(readContent("WIFI:T:WPA;S:Casa Pérez;P:clave 123;;")).toEqual({
      kind: "wifi",
      ssid: "Casa Pérez",
      security: "WPA",
      password: "clave 123",
      hidden: false,
    });
  });

  it("undoes escaped characters and quotes", () => {
    expect(readContent('WIFI:S:Mi\\;Red\\:5G;T:WPA;P:a\\\\b\\,c\\";H:true;;')).toEqual({
      kind: "wifi",
      ssid: "Mi;Red:5G",
      security: "WPA",
      password: 'a\\b,c"',
      hidden: true,
    });
    expect(readContent('WIFI:S:"Oficina";T:WEP;P:"12345";;')).toMatchObject({ ssid: "Oficina", security: "WEP", password: "12345" });
  });

  it("knows open networks", () => {
    expect(readContent("WIFI:S:Café;T:nopass;P:;;")).toEqual({
      kind: "wifi",
      ssid: "Café",
      security: null,
      password: "",
      hidden: false,
    });
    expect(readContent("WIFI:S:Café;;")).toMatchObject({ security: null, password: "" });
    expect(readContent("WIFI:S:Café;T:nopass;P:sobra;;")).toMatchObject({ security: null, password: "" });
  });

  it("assumes WPA when a password comes without a type", () => {
    expect(readContent("wifi:s:Casa;p:secreta;;")).toMatchObject({ ssid: "Casa", security: "WPA", password: "secreta" });
    expect(readContent("WIFI:T:sae;S:Nueva;P:x;;")).toMatchObject({ security: "SAE" });
  });

  it("leaves a Wi-Fi text without a network name as text", () => {
    expect(readContent("WIFI:T:WPA;P:clave;;")).toEqual({ kind: "text", text: "WIFI:T:WPA;P:clave;;" });
  });

  it("labels the security", () => {
    expect(securityLabel("WPA")).toBe("WPA / WPA2 / WPA3");
    expect(securityLabel("SAE")).toBe("WPA3");
    expect(securityLabel("WEP")).toBe("WEP");
    expect(securityLabel("WPA2-EAP")).toBe("WPA2-EAP");
  });
});

describe("readContent: contacts", () => {
  it("reads a vCard", () => {
    const card = [
      "BEGIN:VCARD",
      "VERSION:3.0",
      "N:Pérez;Ana;María;;",
      "FN:Ana María Pérez",
      "ORG:Bodega Ana\\, S.A.C.;Ventas",
      "TEL;TYPE=CELL:+51 987 654 321",
      "item1.TEL;type=WORK:(01) 555 1234",
      "EMAIL;TYPE=INTERNET:ana@bodega.pe",
      "END:VCARD",
    ].join("\r\n");
    expect(readContent(card)).toEqual({
      kind: "contact",
      name: "Ana María Pérez",
      organization: "Bodega Ana, S.A.C.",
      phones: ["+51 987 654 321", "(01) 555 1234"],
      emails: ["ana@bodega.pe"],
    });
  });

  it("builds the name from N when FN is missing, and unfolds long lines", () => {
    const card = "BEGIN:VCARD\nVERSION:4.0\nN:Silva;João;;Dr.;\nTEL;VALUE=uri:tel:+55-11-91234-\n 5678\nEMAIL:joao@\n exemplo.com.br\nEND:VCARD";
    expect(readContent(card)).toEqual({
      kind: "contact",
      name: "Dr. João Silva",
      organization: "",
      phones: ["+55-11-91234-5678"],
      emails: ["joao@exemplo.com.br"],
    });
  });

  it("decodes quoted-printable vCard 2.1 values", () => {
    const card = [
      "BEGIN:VCARD",
      "VERSION:2.1",
      "FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Jos=C3=A9 Ram=",
      "=C3=ADrez",
      "TEL;CELL:5551234",
      "END:VCARD",
    ].join("\n");
    expect(readContent(card)).toMatchObject({ name: "José Ramírez", phones: ["5551234"] });
  });

  it("reads a MECARD", () => {
    expect(readContent("MECARD:N:Gómez,Luis;TEL:+5491155554444;TEL:011 4444-5555;EMAIL:luis@ejemplo.ar;ORG:Kiosco\\; Luis;;")).toEqual({
      kind: "contact",
      name: "Luis Gómez",
      organization: "Kiosco; Luis",
      phones: ["+5491155554444", "011 4444-5555"],
      emails: ["luis@ejemplo.ar"],
    });
    expect(readContent("MECARD:N:Tienda Sol;EMAIL:hola@sol.mx;;")).toMatchObject({ name: "Tienda Sol", phones: [] });
  });

  it("leaves empty cards as text", () => {
    expect(readContent("BEGIN:VCARD\nVERSION:3.0\nEND:VCARD")).toMatchObject({ kind: "text" });
    expect(readContent("MECARD:;;")).toMatchObject({ kind: "text" });
  });
});

describe("readContent: text", () => {
  it("keeps anything else exactly as it came", () => {
    for (const text of ["7750182000123", "  Hola, mundo  ", "SMSTO:+51987654321:Hola", "línea 1\nlínea 2", ""]) {
      expect(readContent(text)).toEqual({ kind: "text", text });
    }
  });
});

describe("codes", () => {
  it("names the formats the native detector reports", () => {
    expect(nativeCode("qr_code", "x")).toEqual({ format: "QR Code", linear: false, text: "x" });
    expect(nativeCode("ean_13", "7750182000123")).toEqual({ format: "EAN-13", linear: true, text: "7750182000123" });
    expect(nativeCode("data_matrix", "x")).toMatchObject({ format: "Data Matrix", linear: false });
    expect(nativeCode("pdf417", "x")).toMatchObject({ format: "PDF417", linear: false });
    expect(nativeCode("code_128", "x")).toMatchObject({ format: "Code 128", linear: true });
    expect(nativeCode("upc_a", "x")).toMatchObject({ format: "UPC-A", linear: true });
    expect(nativeCode("unknown", "x")).toEqual({ format: "unknown", linear: true, text: "x" });
  });

  it("takes matrix codes at once and needs two equal reads of a linear code", () => {
    const qr = { format: "QR Code", linear: false, text: "hola" };
    const ean = { format: "EAN-13", linear: true, text: "7750182000123" };
    expect(isConfirmed(qr, undefined)).toBe(true);
    expect(isConfirmed(ean, undefined)).toBe(false);
    expect(isConfirmed(ean, { ...ean, text: "7750182000124" })).toBe(false);
    expect(isConfirmed(ean, { ...ean, format: "UPC-A" })).toBe(false);
    expect(isConfirmed(ean, { ...ean })).toBe(true);
  });

  it("drops repeated codes", () => {
    const a = { format: "QR Code", linear: false, text: "a" };
    expect(uniqueCodes([a, { ...a }, { ...a, format: "Data Matrix" }, { ...a, text: "b" }])).toEqual([
      a,
      { ...a, format: "Data Matrix" },
      { ...a, text: "b" },
    ]);
  });

  it("lists codes top to bottom, then left to right, without their positions", () => {
    const at = (text: string, x: number, y: number) => ({ format: "QR Code", linear: false, text, x, y });
    expect(inReadingOrder([at("c", 0, 300), at("b", 400, 10), at("a", 20, 10), at("a", 600, 600)])).toEqual([
      { format: "QR Code", linear: false, text: "a" },
      { format: "QR Code", linear: false, text: "b" },
      { format: "QR Code", linear: false, text: "c" },
    ]);
  });
});
