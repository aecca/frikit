import { describe, expect, it } from "vitest";
import { readableUrl, webAddress } from "./web-url";

describe("webAddress", () => {
  it("reads full addresses and bare domains, assuming https", () => {
    expect(webAddress("https://ejemplo.com/a")?.href).toBe("https://ejemplo.com/a");
    expect(webAddress("http://ejemplo.com")?.href).toBe("http://ejemplo.com/");
    expect(webAddress(" ejemplo.com/x ")?.href).toBe("https://ejemplo.com/x");
    expect(webAddress("www.ejemplo.com")?.href).toBe("https://www.ejemplo.com/");
    expect(webAddress("//ejemplo.com/a")?.href).toBe("https://ejemplo.com/a");
    expect(webAddress("ejemplo.com:8080/x")?.href).toBe("https://ejemplo.com:8080/x");
    expect(webAddress("niño.pe")?.href).toBe("https://xn--nio-8ma.pe/");
  });

  it("rejects text that is not a web address", () => {
    expect(webAddress("")).toBeNull();
    expect(webAddress("hola mundo")).toBeNull();
    expect(webAddress("https://ejemplo.com/mi página")).toBeNull();
    expect(webAddress("/contacto")).toBeNull();
    expect(webAddress("/og.jpg")).toBeNull();
    expect(webAddress("./og.jpg")).toBeNull();
    expect(webAddress("../img/og.jpg")).toBeNull();
    expect(webAddress("https://./a")).toBeNull();
    expect(webAddress("localhost:3000")).toBeNull();
    expect(webAddress("mailto:ana@ejemplo.com")).toBeNull();
    expect(webAddress("ftp://ejemplo.com/a")).toBeNull();
  });
});

describe("readableUrl", () => {
  it("shows international domains and accented paths the way people write them", () => {
    expect(readableUrl("https://xn--nio-8ma.pe/categor%C3%ADa/ropa?utm_campaign=a%C3%B1o_nuevo")).toBe("https://niño.pe/categoría/ropa?utm_campaign=año_nuevo");
    expect(readableUrl("https://xn--mnchen-3ya.de:8443/")).toBe("https://münchen.de:8443/");
    expect(readableUrl("https://xn--80aswg.xn--p1ai/")).toBe("https://сайт.рф/");
  });

  it("keeps escapes that change the meaning or hide characters", () => {
    expect(readableUrl("https://ejemplo.com/a%20b?q=1%262&x=%E2%80%AE")).toBe("https://ejemplo.com/a%20b?q=1%262&x=%E2%80%AE");
    expect(readableUrl("https://ejemplo.com/%C3")).toBe("https://ejemplo.com/%C3");
    expect(readableUrl("no es url")).toBe("no es url");
  });
});
