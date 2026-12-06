import { describe, expect, it } from "vitest";
import { evaluateAudit, sampleInspection } from "./logic";

describe("site-inspector audit scoring", () => {
  it("scores SEO, security headers, HTTPS, and SPF/DMARC checks cleanly", () => {
    const { score, checks } = evaluateAudit(sampleInspection);
    expect(score).toBe(100);
    expect(checks).toHaveLength(10);

    const weak = evaluateAudit({
      ...sampleInspection,
      https: false,
      headers: {},
      dns: { ...sampleInspection.dns, hasSpf: false, hasDmarc: false },
    });
    expect(weak.score).toBeLessThan(50);
  });
});
