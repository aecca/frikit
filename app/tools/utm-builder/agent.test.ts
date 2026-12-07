import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [buildLinks] = agentTools("es");
const signal = new AbortController().signal;

describe("build_utm_links", () => {
  it("is a read-only tool that asks for the links and the source", () => {
    expect(buildLinks.name).toBe("build_utm_links");
    expect(buildLinks.readOnly).toBe(true);
    expect(buildLinks.input).toMatchObject({ required: ["urls", "source"] });
  });

  it("tags every link like the page", () => {
    expect(
      buildLinks.run({ urls: ["https://ejemplo.com/a?x=1#top", "nada"], source: "Newsletter", campaign: "Black Friday" }, signal),
    ).toEqual({
      links: [
        { url: "https://ejemplo.com/a?x=1#top", link: "https://ejemplo.com/a?x=1&utm_source=newsletter&utm_campaign=black_friday#top" },
        { url: "nada", link: null },
      ],
      missing: ["utm_medium"],
    });
    expect(buildLinks.run({ urls: ["ejemplo.com"], source: "Mi Blog", clean: false }, signal)).toEqual({
      links: [{ url: "ejemplo.com", link: "https://ejemplo.com/?utm_source=Mi%20Blog" }],
      missing: ["utm_medium", "utm_campaign"],
    });
    expect(buildLinks.run({ urls: ["niño.pe"], source: "google", medium: "cpc", campaign: "verano", id: "AB-12" }, signal)).toEqual({
      links: [{ url: "niño.pe", link: "https://xn--nio-8ma.pe/?utm_source=google&utm_medium=cpc&utm_campaign=verano&utm_id=AB-12" }],
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(buildLinks.run({ urls: [], source: "google" }, signal)).toEqual({ error: "Send urls as a list with at least one link." });
    expect(buildLinks.run({ urls: ["https://a.com"] }, signal)).toHaveProperty("error");
    expect(buildLinks.run({ urls: ["https://a.com"], source: "google", medium: 3 }, signal)).toEqual({
      error: "Send medium as a string, or leave it out.",
    });
    expect(buildLinks.run({ urls: ["https://a.com"], source: "google", clean: "yes" }, signal)).toEqual({
      error: "Set clean to true or false, or leave it out.",
    });
  });
});
