import QRCode from "qrcode";
import { describe, expect, it } from "vitest";
import { pixelSize, qrSvg, whatsappLink, wifiText } from "./logic";

describe("qrSvg", () => {
  it("draws exactly the dark modules of the code", () => {
    const text = "https://frikit.app/generador-qr";
    const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
    const { svg, size } = qrSvg(text, { margin: 4 });
    expect(size).toBe(modules.size + 8);
    expect(svg).toContain(`viewBox="0 0 ${size} ${size}"`);
    const drawn = new Set<string>();
    for (const [, x, y, run] of svg.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
      for (let step = 0; step < Number(run); step++) drawn.add(`${Number(x) - 4 + step},${Number(y) - 4}`);
    }
    for (let y = 0; y < modules.size; y++) {
      for (let x = 0; x < modules.size; x++) expect(drawn.has(`${x},${y}`)).toBe(modules.get(y, x) === 1);
    }
  });

  it("uses the chosen colors", () => {
    const { svg } = qrSvg("hola", { color: "#112233", background: "#fafafa" });
    expect(svg).toContain('fill="#112233"');
    expect(svg).toContain('fill="#fafafa"');
  });

  it("refuses text that does not fit in a QR code", () => {
    expect(() => qrSvg("x".repeat(5000))).toThrow();
  });
});

describe("pixelSize", () => {
  it("rounds up to a whole number of pixels per module", () => {
    expect(pixelSize(29)).toBe(1044);
    expect(pixelSize(32)).toBe(1024);
  });
});

describe("wifiText", () => {
  it("escapes special characters", () => {
    expect(wifiText({ ssid: "Casa;Pérez", password: 'a:b"c\\', security: "WPA", hidden: false })).toBe(
      'WIFI:T:WPA;S:Casa\\;Pérez;P:a\\:b\\"c\\\\;;',
    );
  });

  it("leaves out the password of an open network", () => {
    expect(wifiText({ ssid: "Libre", password: "ignored", security: "nopass", hidden: false })).toBe(
      "WIFI:T:nopass;S:Libre;;",
    );
  });

  it("marks hidden networks", () => {
    expect(wifiText({ ssid: "Red", password: "x", security: "WPA", hidden: true })).toBe("WIFI:T:WPA;S:Red;P:x;H:true;;");
  });
});

describe("whatsappLink", () => {
  it("keeps only the digits of the number and encodes the message", () => {
    expect(whatsappLink("+51 987 654 321", "Hola, ¿qué tal?")).toBe(
      "https://wa.me/51987654321?text=Hola%2C%20%C2%BFqu%C3%A9%20tal%3F",
    );
  });

  it("works without a message", () => {
    expect(whatsappLink("55 11 91234-5678", "  ")).toBe("https://wa.me/5511912345678");
  });
});
