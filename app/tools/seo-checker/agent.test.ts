import { afterEach, describe, expect, it, vi } from "vitest";
import es from "~/i18n/es";
import { agentTools } from "./agent";
import type { PageDocument, PageElement } from "./page";

const [checkPage] = agentTools("es", es);
const signal = new AbortController().signal;

function element(tagName: string, attributes: Record<string, string> = {}, textContent: string | null = null): PageElement {
  return { tagName, textContent, getAttribute: (name) => attributes[name] ?? null };
}

function stubParser(elements: PageElement[], parsed: string[]) {
  const doc: PageDocument = {
    documentElement: element("HTML", { lang: "es" }),
    getElementsByTagName: (name) => (name === "*" ? elements : elements.filter((item) => item.tagName.toLowerCase() === name)),
  };
  vi.stubGlobal(
    "DOMParser",
    class {
      parseFromString(html: string) {
        parsed.push(html);
        return doc;
      }
    },
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("check_page_seo", () => {
  it("is a read-only tool that asks for the html", () => {
    expect(checkPage.name).toBe("check_page_seo");
    expect(checkPage.readOnly).toBe(true);
    expect(checkPage.input).toMatchObject({ required: ["html"] });
  });

  it("audits the parsed page and writes each finding in the page language", () => {
    const parsed: string[] = [];
    stubParser(
      [
        element("TITLE", {}, "Inicio"),
        element("META", { name: "robots", content: "noindex" }),
        element("IMG", { src: "/foto.jpg" }),
        element("SCRIPT", { type: "application/ld+json" }, '{"@type": "Thing",}'),
      ],
      parsed,
    );
    const result = checkPage.run({ html: "<html><title>Inicio</title></html>", url: "https://ejemplo.com/" }, signal);
    expect(parsed).toEqual(["<html><title>Inicio</title></html>"]);
    expect(result).toHaveProperty("findings");
    const findings = (result as { findings: { id: string; severity: string; topic: string; message: string; examples?: string[] }[] }).findings;
    expect(findings[0]).toEqual({
      id: "robotsNoindex",
      severity: "error",
      topic: "Indexación",
      message: "Tiene noindex: Google no la mostrará. Quítalo si quieres que aparezca.",
    });
    expect(findings.find((finding) => finding.id === "titleShort")?.message).toBe("«Inicio» tiene 6 caracteres. Es corto: cuenta un poco más de qué trata la página.");
    expect(findings.find((finding) => finding.id === "imagesNoAlt")).toMatchObject({ examples: ["/foto.jpg"] });
    expect(findings.find((finding) => finding.id === "jsonLdInvalid")?.message).toMatch(/^El bloque 1 no es JSON válido\. Línea 1, columna \d+\./);
  });

  it("asks for HTML when it gets a URL", () => {
    expect(checkPage.run({ html: "https://ejemplo.com/" }, signal)).toEqual({ error: "Send html with the HTML source of the page, not its URL." });
    expect(checkPage.run({ html: "<p>x</p>", url: 1 }, signal)).toEqual({ error: "Send url as a string, or leave it out." });
  });
});
