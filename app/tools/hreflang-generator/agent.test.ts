import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [createTags] = agentTools("es");
const signal = new AbortController().signal;

describe("create_hreflang_tags", () => {
  it("is a read-only tool that asks for the versions", () => {
    expect(createTags.name).toBe("create_hreflang_tags");
    expect(createTags.readOnly).toBe(true);
    expect(createTags.input).toMatchObject({ required: ["versions"] });
  });

  it("writes the three formats with x-default last", () => {
    const result = createTags.run(
      {
        versions: [
          { hreflang: "es_pe", url: "https://ejemplo.com/pe/" },
          { hreflang: "en", url: "https://ejemplo.com/en/" },
        ],
        x_default: "https://ejemplo.com/",
      },
      signal,
    );
    expect(result).toMatchObject({
      html: [
        '<link rel="alternate" hreflang="es-PE" href="https://ejemplo.com/pe/" />',
        '<link rel="alternate" hreflang="en" href="https://ejemplo.com/en/" />',
        '<link rel="alternate" hreflang="x-default" href="https://ejemplo.com/" />',
      ].join("\n"),
      header: expect.stringMatching(/^Link: <https:\/\/ejemplo\.com\/pe\/>; rel="alternate"; hreflang="es-PE"/),
      notes: [],
    });
    expect(result).toHaveProperty("sitemap", expect.stringContaining("<loc>https://ejemplo.com/</loc>"));
  });

  it("warns when a language code looks like a country", () => {
    expect(createTags.run({ versions: [{ hreflang: "br", url: "https://ejemplo.com/br/" }] }, signal)).toMatchObject({
      notes: ['"br" is the code for Breton. If you meant Brazil, use pt-BR.'],
    });
  });

  it("lists what to fix in each version", () => {
    expect(
      createTags.run(
        {
          versions: [
            { hreflang: "en-UK", url: "https://ejemplo.com/uk/" },
            { hreflang: "es", url: "ejemplo.com/es/" },
            { hreflang: "ES", url: "https://ejemplo.com/es/" },
          ],
          x_default: "",
        },
        signal,
      ),
    ).toEqual({
      error: "Some versions need a fix.",
      problems: [
        {
          version: 1,
          hreflang: "en-UK",
          url: "https://ejemplo.com/uk/",
          fixes: ['"en-UK" has a country that is not an ISO 3166-1 code, like PE or MX. Did you mean en-GB?'],
        },
        { version: 2, hreflang: "es", url: "ejemplo.com/es/", fixes: ['"ejemplo.com/es/" is not a full URL. Write it with https:// and the domain.'] },
        { version: 3, hreflang: "ES", url: "https://ejemplo.com/es/", fixes: ['"ES" is listed more than once. Each code can point to one URL only.'] },
        { version: "x_default", hreflang: "x-default", url: "", fixes: ["url is empty."] },
      ],
    });
  });

  it("explains how to send the versions", () => {
    expect(createTags.run({ versions: [] }, signal)).toHaveProperty("error");
    expect(createTags.run({ versions: [{ hreflang: "es" }] }, signal)).toHaveProperty("error");
    expect(createTags.run({ versions: [{ hreflang: "es", url: "https://a.com/" }], x_default: 3 }, signal)).toEqual({
      error: "Send x_default as a full URL, or leave it out.",
    });
  });
});
