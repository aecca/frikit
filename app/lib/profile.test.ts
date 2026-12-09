import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "~/i18n/en";
import es from "~/i18n/es";
import pt from "~/i18n/pt";
import { emptySettings } from "~/tools/invoice-generator/logic";
import { sampleNames } from "~/tools/email-signature/logic";
import { forgetOurKeys, sharedDevice, sharedKey, shareDevice } from "./place";
import { defaultColors, emptyProfile, isBlankProfile, joinContact, legacyKeys, legacyProfile, readProfile, splitContact } from "./profile";
import { backupOf, restoreBackup } from "./saved";

function fakeStorage(seed: Record<string, string> = {}) {
  const items = new Map(Object.entries(seed));
  return {
    get length() {
      return items.size;
    },
    key: (index: number) => [...items.keys()][index] ?? null,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, String(value)),
    removeItem: (key: string) => void items.delete(key),
    clear: () => items.clear(),
    items,
  };
}

const logo = "data:image/png;base64,iVBORw0KGgo=";

function reader(seed: Record<string, unknown>) {
  const raw = Object.fromEntries(Object.entries(seed).map(([key, value]) => [key, typeof value === "string" && key !== legacyKeys.logo ? value : JSON.stringify(value)]));
  return (key: string) => raw[key] ?? null;
}

describe("profile", () => {
  it("takes the invoice issuer, its logo and its color", () => {
    const found = legacyProfile(
      reader({
        [legacyKeys.invoice]: {
          accent: "#0F766E",
          issuer: { name: "Estudio Pixel Andino E.I.R.L.", taxId: "20601234567", contact: "Av. Arequipa 1234, Lima\nhola@pixelandino.pe\nTel: +51 987 654 321\nwww.pixelandino.pe" },
        },
        [legacyKeys.logo]: logo,
      }),
    );
    expect(found).toEqual({
      ...emptyProfile,
      company: "Estudio Pixel Andino E.I.R.L.",
      taxId: "20601234567",
      address: "Av. Arequipa 1234, Lima",
      email: "hola@pixelandino.pe",
      phone: "+51 987 654 321",
      website: "www.pixelandino.pe",
      logo,
      color: "#0f766e",
    });
  });

  it("prefers the email signature, then the résumé, then the invoice", () => {
    const found = legacyProfile(
      reader({
        [legacyKeys.signature]: { fullName: "Rosa Quispe", company: "Café Altura", email: "", phone: "", website: "", accentHex: "#7c3aed" },
        [legacyKeys.cv]: { fullName: "Rosa M. Quispe", email: "rosa@cafealtura.pe", phone: "987 111 222", website: "" },
        [legacyKeys.invoice]: { accent: "#0f766e", issuer: { name: "Café Altura S.A.C.", taxId: "20555555551", contact: "Jr. Puno 245, Cusco\nventas@cafealtura.pe" } },
      }),
    );
    expect(found.name).toBe("Rosa Quispe");
    expect(found.company).toBe("Café Altura");
    expect(found.email).toBe("rosa@cafealtura.pe");
    expect(found.phone).toBe("987 111 222");
    expect(found.taxId).toBe("20555555551");
    expect(found.address).toBe("Jr. Puno 245, Cusco");
    expect(found.color).toBe("#7c3aed");
  });

  it("leaves out the example a signature starts with", () => {
    const found = legacyProfile(
      reader({
        [legacyKeys.signature]: { fullName: "Diego Morales", role: "Director", company: "frikit", email: "hola@frikit.app", phone: "+51 999 000 111", website: "frikit.app", accentHex: "#ea580c", layout: "card" },
        [legacyKeys.invoice]: { accent: emptySettings.accent, issuer: { name: "", taxId: "", contact: "" } },
      }),
    );
    expect(isBlankProfile(found)).toBe(true);
  });

  it("knows the example names in every language and the default colors", () => {
    for (const messages of [es, pt, en]) expect(sampleNames).toContain(messages.tools["email-signature"].ui.sampleName);
    expect(defaultColors.has(emptySettings.accent)).toBe(true);
  });

  it("ignores what does not parse or does not fit", () => {
    const found = legacyProfile(
      reader({
        [legacyKeys.signature]: "{roto",
        [legacyKeys.cv]: { fullName: 42, email: ["a@b.pe"] },
        [legacyKeys.invoice]: { accent: "red", issuer: "Taller" },
        [legacyKeys.logo]: "data:image/jpeg;base64,AAAA",
      }),
    );
    expect(found).toEqual(emptyProfile);
    expect(readProfile({ name: "Ana", logo: "javascript:alert(1)", color: "#12345" })).toEqual({ ...emptyProfile, name: "Ana" });
  });

  it("splits and joins contact lines", () => {
    expect(splitContact("Calle Mayor 3, Madrid\nhola@tallernunez.es")).toEqual({ address: "Calle Mayor 3, Madrid", email: "hola@tallernunez.es", phone: "", website: "" });
    expect(joinContact({ address: "Calle Mayor 3", email: "hola@tallernunez.es", phone: "", website: "tallernunez.es" })).toBe("Calle Mayor 3\nhola@tallernunez.es\ntallernunez.es");
  });
});

describe("shared computer", () => {
  let local: ReturnType<typeof fakeStorage>;
  let session: ReturnType<typeof fakeStorage>;

  beforeEach(() => {
    local = fakeStorage({ "frikit:profile": JSON.stringify({ name: "Ana" }), "frikit:shelf": "{}", "color-scheme": "dark", "otra-app": "x" });
    session = fakeStorage();
    vi.stubGlobal("localStorage", local);
    vi.stubGlobal("sessionStorage", session);
    vi.stubGlobal("window", { addEventListener: vi.fn(), removeEventListener: vi.fn() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps nothing of ours in local storage while it is on", () => {
    expect(shareDevice(true)).toBe(true);
    expect(sharedDevice()).toBe(true);
    expect([...local.items.keys()].sort()).toEqual([sharedKey, "otra-app"]);
    expect(session.items.get("frikit:profile")).toBe(JSON.stringify({ name: "Ana" }));
    expect(session.items.get("color-scheme")).toBe("dark");
  });

  it("brings the tab's data back when it is turned off", () => {
    shareDevice(true);
    session.items.set("frikit:cv-builder", "{}");
    shareDevice(false);
    expect(sharedDevice()).toBe(false);
    expect(local.items.get("frikit:cv-builder")).toBe("{}");
    expect(local.items.has(sharedKey)).toBe(false);
    expect(session.items.size).toBe(0);
  });

  it("backs up and restores the profile in the tab", () => {
    shareDevice(true);
    const backup = backupOf();
    session.items.clear();
    expect(restoreBackup(backup)).toEqual({ ok: true, ids: ["profile", "shelf"] });
    expect(session.items.get("frikit:profile")).toBe(JSON.stringify({ name: "Ana" }));
    expect(local.items.has("frikit:profile")).toBe(false);
  });

  it("erases only frikit's keys", () => {
    shareDevice(true);
    forgetOurKeys();
    expect([...local.items.keys()].sort()).toEqual([sharedKey, "otra-app"]);
    expect(session.items.size).toBe(0);
  });
});
