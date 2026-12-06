import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";
import { qrSvg } from "./logic";

const [createQrCode] = agentTools("es");
const signal = new AbortController().signal;

describe("create_qr_code", () => {
  it("is a read-only tool with every option of the page", () => {
    expect(createQrCode.name).toBe("create_qr_code");
    expect(createQrCode.readOnly).toBe(true);
    expect(createQrCode.input).toMatchObject({
      properties: {
        kind: { enum: ["text", "wifi", "whatsapp"], default: "text" },
        security: { enum: ["WPA", "WEP", "nopass"], default: "WPA" },
        hidden: { type: "boolean", default: false },
        color: { default: "#000000" },
        background: { default: "#ffffff" },
      },
    });
  });

  it("makes the same code as the page for a link", () => {
    const result = createQrCode.run({ text: "  https://example.com  " }, signal);
    const { svg, size } = qrSvg("https://example.com");
    expect(result).toEqual({
      svg,
      content: "https://example.com",
      modules: size,
      kind: "text",
      color: "#000000",
      background: "#ffffff",
    });
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 33 33"/);
  });

  it("encodes Wi-Fi networks and WhatsApp chats", () => {
    expect(
      createQrCode.run({ kind: "wifi", ssid: "Casa; 2", password: 'a"b', security: "WPA", hidden: true }, signal),
    ).toMatchObject({ content: 'WIFI:T:WPA;S:Casa\\; 2;P:a\\"b;H:true;;', kind: "wifi" });
    expect(createQrCode.run({ kind: "wifi", ssid: "Café", password: "ignored", security: "nopass" }, signal)).toMatchObject({
      content: "WIFI:T:nopass;S:Café;;",
    });
    expect(createQrCode.run({ kind: "whatsapp", phone: "+51 987 654 321", message: " Hola, ¿tienen stock? " }, signal)).toMatchObject({
      content: "https://wa.me/51987654321?text=Hola%2C%20%C2%BFtienen%20stock%3F",
      kind: "whatsapp",
    });
    expect(createQrCode.run({ kind: "whatsapp", phone: "51987654321" }, signal)).toMatchObject({
      content: "https://wa.me/51987654321",
    });
  });

  it("uses the colors it is given", () => {
    const result = createQrCode.run({ text: "hola", color: "#1A2B3C", background: "#FFEEDD" }, signal);
    expect(result).toMatchObject({ color: "#1a2b3c", background: "#ffeedd" });
    const { svg } = result as { svg: string };
    expect(svg).toContain('fill="#1a2b3c"');
    expect(svg).toContain('<rect width="29" height="29" fill="#ffeedd"/>');
  });

  it("explains what to fix when the input is wrong", () => {
    expect(createQrCode.run({}, signal)).toEqual({
      error: "Send the link or text to encode in text, or set kind to wifi or whatsapp.",
    });
    expect(createQrCode.run({ text: "   " }, signal)).toHaveProperty("error");
    expect(createQrCode.run({ kind: "sms", text: "hola" }, signal)).toEqual({ error: "Set kind to text, wifi or whatsapp." });
    expect(createQrCode.run({ kind: "wifi" }, signal)).toEqual({ error: "Send the network name in ssid." });
    expect(createQrCode.run({ kind: "wifi", ssid: "Casa" }, signal)).toEqual({
      error: "Send the network password in password, or set security to nopass for an open network.",
    });
    expect(createQrCode.run({ kind: "wifi", ssid: "Casa", password: "x", security: "WPA2" }, signal)).toEqual({
      error: "Set security to WPA, WEP or nopass.",
    });
    expect(createQrCode.run({ kind: "wifi", ssid: "Casa", password: "x", hidden: "yes" }, signal)).toHaveProperty("error");
    expect(createQrCode.run({ kind: "whatsapp", phone: "987" }, signal)).toEqual({
      error: "Send phone with its country code, like +51 987 654 321: from 7 to 15 digits.",
    });
    expect(createQrCode.run({ kind: "whatsapp", phone: "51987654321", message: 5 }, signal)).toHaveProperty("error");
    expect(createQrCode.run({ text: "hola", color: "red" }, signal)).toEqual({
      error: "Set color to a color written as #rrggbb, like #000000.",
    });
    expect(createQrCode.run({ text: "hola", background: "#fff" }, signal)).toHaveProperty("error");
    expect(createQrCode.run({ text: "a".repeat(2331) }, signal)).toHaveProperty("svg");
    expect(createQrCode.run({ text: "a".repeat(2332) }, signal)).toEqual({ error: expect.stringContaining("too much") });
  });
});
