import { describe, expect, it } from "vitest";
import es from "~/i18n/es";
import { agentTools } from "./agent";

const [waTool] = agentTools("es", es);
const run = (input: Record<string, unknown>) => waTool.run(input, new AbortController().signal);

describe("whatsapp-link agent tools", () => {
  it("builds valid wa.me URLs with optional country code and message", () => {
    expect(waTool.readOnly).toBe(true);
    expect(run({ phone: "987 654 321", dial_code: "51", message: "Hola, quiero cotizar" })).toEqual({
      valid: true,
      digits: "51987654321",
      url: "https://wa.me/51987654321?text=Hola%2C%20quiero%20cotizar",
    });
    expect(run({ phone: "+52 55 1234 5678" })).toEqual({
      valid: true,
      digits: "525512345678",
      url: "https://wa.me/525512345678",
    });
  });

  it("reports invalid or missing phone numbers", () => {
    expect(run({})).toEqual({ error: "Pass the phone number in phone, as a string." });
    expect(run({ phone: "123" })).toMatchObject({ valid: false });
  });
});
