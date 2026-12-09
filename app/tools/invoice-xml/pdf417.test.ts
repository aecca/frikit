import { expect, test, vi } from "vitest";
import { pdf417 } from "./pdf417";

vi.mock("~/tools/barcode-generator/writer", () => ({ write: () => Promise.reject(new Error("offline")) }));

test("leaves the timbre out when the barcode writer can't load", async () => {
  await expect(pdf417(new TextEncoder().encode("<TED/>"), 10)).resolves.toBeUndefined();
});
