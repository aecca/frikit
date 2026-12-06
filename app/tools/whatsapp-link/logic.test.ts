import { describe, expect, it } from "vitest";
import { buildWhatsAppUrl, isValidWhatsAppPhone, normalizeWhatsAppDigits } from "./logic";

describe("whatsapp-link logic", () => {
  it("normalizes local numbers with country code and strips punctuation", () => {
    expect(normalizeWhatsAppDigits("51", "987 654 321")).toBe("51987654321");
    expect(normalizeWhatsAppDigits("52", "(55) 1234-5678")).toBe("525512345678");
    expect(normalizeWhatsAppDigits("51", "+57 300 123 4567")).toBe("573001234567");
    expect(normalizeWhatsAppDigits("51", "51 987654321")).toBe("51987654321");
    expect(normalizeWhatsAppDigits("54", "011 4567 8901")).toBe("541145678901");
  });

  it("validates E.164 digit lengths", () => {
    expect(isValidWhatsAppPhone("51987654321")).toBe(true);
    expect(isValidWhatsAppPhone("12345")).toBe(false);
    expect(isValidWhatsAppPhone("1234567890123456")).toBe(false);
  });

  it("builds wa.me links with encoded messages", () => {
    expect(buildWhatsAppUrl("51987654321", "")).toBe("https://wa.me/51987654321");
    expect(buildWhatsAppUrl("51987654321", "Hola, quiero información sobre el pedido #4")).toBe(
      "https://wa.me/51987654321?text=Hola%2C%20quiero%20informaci%C3%B3n%20sobre%20el%20pedido%20%234",
    );
    expect(buildWhatsAppUrl("123", "Hola")).toBe("");
  });
});
