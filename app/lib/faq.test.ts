import { describe, expect, it } from "vitest";
import { faqsForCategory, faqsForTool } from "./faq";
import { langs } from "./paths";
import { categories } from "./types";

describe("faq content", () => {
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

  it("tailors tool FAQs with tool name and description", () => {
    const items = faqsForTool("es", "pdf", "Comprimir PDF", "Reduce el peso de un PDF.");
    expect(items).toHaveLength(3);
    expect(items[0].question).toContain("Comprimir PDF");
    expect(items[0].answer).toContain("Reduce el peso de un PDF.");
  });
});
