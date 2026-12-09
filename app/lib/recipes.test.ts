import { describe, expect, it } from "vitest";
import en from "~/i18n/en";
import es from "~/i18n/es";
import pt from "~/i18n/pt";
import { planLink, readPlan } from "./plan";
import { recipePlaces, recipes, recipesFrom } from "./recipes";
import { isToolId, toolById } from "./registry";
import { inputsOf } from "./types";

describe("recipes", () => {
  it("chain tools that open the file the step before gives", () => {
    for (const recipe of recipes) {
      expect(recipe.steps.length).toBeGreaterThanOrEqual(2);
      expect(recipe.steps.length).toBeLessThanOrEqual(4);
      recipe.steps.forEach((step, index) => {
        expect(isToolId(step)).toBe(true);
        const next = recipe.steps[index + 1];
        if (!next) return;
        const output = toolById(step).output;
        expect(output, `${recipe.id}: ${step}`).toBeDefined();
        expect(inputsOf(toolById(next).input), `${recipe.id}: ${step} → ${next}`).toContain(output);
      });
    }
  });

  it("have one name per language and no names left over", () => {
    const ids = recipes.map((recipe) => recipe.id).sort();
    expect(new Set(ids).size).toBe(ids.length);
    for (const messages of [es, pt, en]) {
      expect(Object.keys(messages.recipes.names).sort()).toEqual(ids);
      for (const id of ids) expect(messages.recipes.names[id].trim()).not.toBe("");
    }
  });

  it("travel whole in a link", () => {
    for (const { id: _id, ...plan } of recipes) expect(readPlan(`#${planLink(plan)}`)).toEqual(plan);
  });

  it("are offered by the tool that starts them", () => {
    expect(recipesFrom("images-to-pdf").map((recipe) => recipe.id)).toEqual(["photos-to-pdf"]);
    expect(recipesFrom("invoice-xml").map((recipe) => recipe.id)).toEqual(["xml-invoices"]);
    expect(recipesFrom("pdf-merge")).toEqual([]);
  });

  it("show only where all their tools are shown", () => {
    const invoices = recipes.find((recipe) => recipe.id === "xml-invoices");
    const photos = recipes.find((recipe) => recipe.id === "photos-to-pdf");
    if (!invoices || !photos) throw new Error("missing recipe");
    const places = recipePlaces(invoices)?.in?.split(" ") ?? [];
    expect(places).toEqual(expect.arrayContaining(["any", "PE", "MX", "BR"]));
    expect(places).not.toContain("AR");
    expect(recipePlaces(photos)).toEqual({ value: true, in: undefined });
  });
});
