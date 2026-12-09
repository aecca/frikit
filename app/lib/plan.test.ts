import { afterEach, describe, expect, it, vi } from "vitest";
import { adoptPlan, clearPlan, planHref, planLink, planStep, readPlan, startPlan } from "./plan";

const megabyte = { value: 1, unit: "MB" as const, bytes: 1_000_000 };

afterEach(() => {
  clearPlan();
  vi.unstubAllGlobals();
});

describe("plan links", () => {
  it("writes the steps and their settings in the fragment", () => {
    expect(planLink({ steps: ["images-to-pdf", "pdf-compress"], size: megabyte })).toBe("plan=images-to-pdf,pdf-compress&size=1MB");
    expect(planLink({ steps: ["pdf-merge", "pdf-split"], pages: "2-5, 7" })).toBe("plan=pdf-merge,pdf-split&pages=2-5,+7");
    expect(planLink({ steps: ["heic-to-jpg", "image-resize", "image-convert"], width: 1200, format: "webp" })).toBe(
      "plan=heic-to-jpg,image-resize,image-convert&width=1200&format=webp",
    );
  });

  it("reads back what it wrote", () => {
    const plans = [
      { steps: ["images-to-pdf", "pdf-compress"], size: { value: 240, unit: "KB", bytes: 240_000 } },
      { steps: ["pdf-merge", "pdf-split"], pages: "2-5, 7" },
      { steps: ["heic-to-jpg", "image-resize", "image-convert"], width: 1200, format: "webp" },
      { steps: ["images-to-pdf", "pdf-compress"], size: { value: 1.5, unit: "MB", bytes: 1_500_000 } },
    ] as const;
    for (const plan of plans) expect(readPlan(`#${planLink({ ...plan, steps: [...plan.steps] })}`)).toEqual({ ...plan, steps: [...plan.steps] });
  });

  it("ignores fragments that are not a plan", () => {
    expect(readPlan("")).toBeUndefined();
    expect(readPlan("#amount=12&rate=18")).toBeUndefined();
    expect(readPlan("#plan=pdf-merge")).toBeUndefined();
    expect(readPlan("#plan=pdf-merge,no-such-tool")).toBeUndefined();
    expect(readPlan("#plan=a,b,c,d,e")).toBeUndefined();
  });

  it("drops settings it cannot trust", () => {
    expect(readPlan("#plan=images-to-pdf,pdf-compress&size=0MB&width=9&format=gif&pages=1;2")).toEqual({ steps: ["images-to-pdf", "pdf-compress"] });
    expect(readPlan("#plan=images-to-pdf,pdf-compress&size=5GB")).toEqual({ steps: ["images-to-pdf", "pdf-compress"] });
  });

  it("opens the first step in each language", () => {
    const plan = { steps: ["images-to-pdf", "pdf-compress"] as ["images-to-pdf", "pdf-compress"], size: megabyte };
    expect(planHref(plan, "es")).toBe("/jpg-a-pdf#plan=images-to-pdf,pdf-compress&size=1MB");
    expect(planHref(plan, "pt")).toBe("/pt/jpg-para-pdf#plan=images-to-pdf,pdf-compress&size=1MB");
    expect(planHref(plan, "en")).toBe("/en/jpg-to-pdf#plan=images-to-pdf,pdf-compress&size=1MB");
  });
});

describe("plan steps", () => {
  it("starts where a link points and hands settings to the next step", () => {
    adoptPlan("images-to-pdf", "#plan=images-to-pdf,pdf-compress&size=1MB");
    expect(planStep("images-to-pdf")).toEqual({ next: "pdf-compress", size: megabyte, pages: undefined, width: undefined, format: undefined });
    expect(planStep("pdf-compress")).toBeUndefined();
    adoptPlan("pdf-compress", "#plan=images-to-pdf,pdf-compress&size=1MB");
    expect(planStep("pdf-compress")).toMatchObject({ next: undefined, size: megabyte });
  });

  it("leaves the current plan alone when the page is not one of its steps", () => {
    startPlan({ steps: ["audio-merge", "audio-transcribe"] });
    adoptPlan("pdf-merge", "#plan=images-to-pdf,pdf-compress");
    adoptPlan("audio-merge", "#rate=18");
    expect(planStep("audio-merge")?.next).toBe("audio-transcribe");
  });

  it("can start at a later step", () => {
    startPlan({ steps: ["invoice-xml", "pdf-merge"] }, 1);
    expect(planStep("invoice-xml")).toBeUndefined();
    expect(planStep("pdf-merge")).toMatchObject({ next: undefined });
  });

  it("removes the plan from the address when it is closed", () => {
    const replaceState = vi.fn();
    vi.stubGlobal("window", {
      location: { pathname: "/jpg-a-pdf", search: "", hash: "#plan=images-to-pdf,pdf-compress&size=1MB" },
      history: { state: { idx: 2 }, replaceState },
    });
    adoptPlan("images-to-pdf", window.location.hash);
    clearPlan();
    expect(planStep("images-to-pdf")).toBeUndefined();
    expect(replaceState).toHaveBeenCalledWith({ idx: 2 }, "", "/jpg-a-pdf");
  });

  it("keeps fragments that belong to the tool", () => {
    const replaceState = vi.fn();
    vi.stubGlobal("window", { location: { pathname: "/porcentajes", search: "", hash: "#amount=12" }, history: { state: null, replaceState } });
    clearPlan();
    expect(replaceState).not.toHaveBeenCalled();
  });
});
