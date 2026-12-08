import { describe, expect, it } from "vitest";
import { faqsForCategory, faqsForTool, ownFaqs, shownOn } from "./faq.server";
import { langs } from "./paths";
import { groups, isToolId, toolById, tools } from "./registry";
import { categories } from "./types";

describe("category faqs", () => {
  it("provides 3 localized FAQs for every category and language", () => {
    for (const lang of langs) {
      for (const category of categories) {
        const items = faqsForCategory(lang, category);
        expect(items.length).toBeGreaterThanOrEqual(3);
        for (const item of items) {
          expect(item.question.length).toBeGreaterThan(10);
          expect(item.answer.length).toBeGreaterThan(20);
        }
      }
    }
  });

  it("keeps the same questions in every language", () => {
    for (const category of categories) {
      const counts = langs.map((lang) => faqsForCategory(lang, category).length);
      expect(new Set(counts).size).toBe(1);
      expect(shownOn[category]).toHaveLength(counts[0]);
    }
  });

  it("names only tools of the same category", () => {
    for (const category of categories) {
      const ids = groups.find((group) => group.category === category)?.tools.map((tool) => tool.id) ?? [];
      for (const listed of shownOn[category]) {
        for (const id of listed) expect(ids).toContain(id);
      }
    }
  });
});

describe("tool faqs", () => {
  it("keeps questions about other tools off a tool page", () => {
    const solver = faqsForTool("es", toolById("equation-solver"), "Ecuaciones, sistemas y matrices", "Resuelve ecuaciones.");
    expect(solver.some((item) => item.question.includes("días hábiles"))).toBe(false);
    const days = faqsForTool("es", toolById("business-days"), "Calcular días hábiles", "Cuenta días hábiles.");
    expect(days.some((item) => item.question.includes("días hábiles"))).toBe(true);
  });

  it("opens with a question that fits the tool", () => {
    const [files] = faqsForTool("es", toolById("pdf-merge"), "Unir PDF", "Junta varios PDF en uno.");
    expect(files.question).toBe("¿Cómo usar Unir PDF sin subir archivos a internet?");
    expect(files.answer).toContain("Junta varios PDF en uno.");
    const [typed] = faqsForTool("es", toolById("rule-of-three"), "Regla de tres", "Calcula el valor que falta.");
    expect(typed.question).toBe("¿Necesito registrarme para usar Regla de tres?");
    expect(typed.answer).toBe("No, es gratis y no pide cuenta. Calcula el valor que falta. Lo que escribes se queda en tu navegador.");
    const [site] = faqsForTool("en", toolById("site-inspector"), "Site inspector", "Checks a site.");
    expect(site.answer).toContain("fetches the address you type");
    expect(site.answer).not.toContain("stays in your browser");
  });

  it("gives every tool page at least one question", () => {
    for (const tool of tools) {
      for (const lang of langs) expect(faqsForTool(lang, tool, "Nombre", "Descripción.").length).toBeGreaterThan(0);
    }
  });
});

describe("own tool faqs", () => {
  it("cover the first three tools of every category", () => {
    for (const group of groups) {
      for (const tool of group.tools.slice(0, 3)) expect(ownFaqs.has(tool.id), tool.id).toBe(true);
    }
  });

  it("belong to real tools", () => {
    for (const id of ownFaqs.keys()) expect(isToolId(id), id).toBe(true);
  });

  it("ask four questions in every language", () => {
    for (const [id, faqs] of ownFaqs) {
      for (const lang of langs) {
        const items = faqs[lang];
        expect(items, `${id} ${lang}`).toHaveLength(4);
        expect(new Set(items.map((item) => item.question)).size, `${id} ${lang}`).toBe(4);
        for (const item of items) {
          expect(item.question.trim().endsWith("?"), `${id} ${lang}: ${item.question}`).toBe(true);
          expect(item.answer.length, `${id} ${lang}: ${item.question}`).toBeGreaterThan(20);
          expect(item.answer.length, `${id} ${lang}: ${item.question}`).toBeLessThanOrEqual(320);
        }
      }
      for (const item of faqs.es) expect(item.question.startsWith("¿"), `${id}: ${item.question}`).toBe(true);
    }
  });

  it("replace the generic questions on their tool page", () => {
    for (const [id, faqs] of ownFaqs) {
      if (!isToolId(id)) continue;
      for (const lang of langs) expect(faqsForTool(lang, toolById(id), "Nombre", "Descripción.")).toEqual(faqs[lang]);
    }
  });
});
