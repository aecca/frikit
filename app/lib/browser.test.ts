import { afterEach, describe, expect, it, vi } from "vitest";

type FakeRegistration = { active?: { state: string } | null; installing?: object | null; waiting?: object | null };

function stubServiceWorker(registration: FakeRegistration | undefined, controller: object | null = null) {
  const container = Object.assign(new EventTarget(), { controller, getRegistration: async () => registration });
  vi.stubGlobal("navigator", { serviceWorker: container });
  return container;
}

async function settle() {
  const { serviceWorkerSettled } = await import("./browser");
  return serviceWorkerSettled();
}

describe("serviceWorkerSettled", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("does not wait outside the production build", async () => {
    stubServiceWorker({ installing: {} });
    await expect(settle()).resolves.toBeUndefined();
  });

  describe("in the production build", () => {
    it("does not wait without service workers", async () => {
      vi.stubEnv("PROD", true);
      vi.stubGlobal("navigator", {});
      await expect(settle()).resolves.toBeUndefined();
    });

    it("does not wait when the page is already controlled", async () => {
      vi.stubEnv("PROD", true);
      stubServiceWorker({ active: { state: "activated" } }, {});
      await expect(settle()).resolves.toBeUndefined();
    });

    it("does not wait when an active worker will not take this page", async () => {
      vi.stubEnv("PROD", true);
      vi.useFakeTimers();
      stubServiceWorker({ active: { state: "activated" }, installing: null, waiting: null });
      await expect(settle()).resolves.toBeUndefined();
    });

    it("waits until the service worker takes control", async () => {
      vi.stubEnv("PROD", true);
      vi.useFakeTimers();
      const container = stubServiceWorker({ installing: {} });
      let done = false;
      const settled = settle().then(() => {
        done = true;
      });
      await vi.advanceTimersByTimeAsync(9_000);
      expect(done).toBe(false);
      container.dispatchEvent(new Event("controllerchange"));
      await settled;
      expect(done).toBe(true);
    });

    it("waits while the first visit has not registered the service worker yet", async () => {
      vi.stubEnv("PROD", true);
      vi.useFakeTimers();
      const container = stubServiceWorker(undefined);
      let done = false;
      const settled = settle().then(() => {
        done = true;
      });
      await vi.advanceTimersByTimeAsync(1_000);
      expect(done).toBe(false);
      container.dispatchEvent(new Event("controllerchange"));
      await settled;
      expect(done).toBe(true);
    });

    it("stops waiting after ten seconds", async () => {
      vi.stubEnv("PROD", true);
      vi.useFakeTimers();
      stubServiceWorker({ installing: {} });
      let done = false;
      const settled = settle().then(() => {
        done = true;
      });
      await vi.advanceTimersByTimeAsync(9_999);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await settled;
      expect(done).toBe(true);
    });
  });
});
