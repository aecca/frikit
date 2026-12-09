import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type * as Published from "../types";
import * as library from "./index";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("published package", () => {
  it("declares the library as it is", () => {
    const createFrikit: typeof Published.createFrikit = library.createFrikit;
    const FrikitError: typeof Published.FrikitError = library.FrikitError;
    const errorCodes: typeof Published.errorCodes = library.errorCodes;
    const version: typeof Published.version = library.version;
    expect({ createFrikit, FrikitError, errorCodes, version }).toEqual({ ...library });
  });

  it("keeps names and versions in step", () => {
    const manifest = JSON.parse(read("package.json"));
    const server = JSON.parse(read("server.json"));
    expect(manifest.version).toBe(library.version);
    expect(manifest.mcpName).toBe(server.name);
    expect(server.version).toBe(library.version);
    expect(server.packages).toEqual([
      { registryType: "npm", identifier: manifest.name, version: library.version, transport: { type: "stdio" } },
    ]);
    expect(read("python/pyproject.toml")).toContain(`\nversion = "${library.version}"\n`);
    expect(read("python/frikit/__init__.py")).toContain(`\n__version__ = "${library.version}"\n`);
  });

  it("ships the license with both packages", () => {
    const license = read("../LICENSE");
    expect(read("LICENSE")).toBe(license);
    expect(read("python/LICENSE")).toBe(license);
  });
});
