import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FrikitError } from "./contract";
import { Files, safeName } from "./files";

let base: string;
let inside: string;
let outside: string;

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), "frikit-files-")));
  inside = join(base, "inside");
  outside = join(base, "outside");
  await mkdir(inside);
  await mkdir(outside);
  await writeFile(join(inside, "a.txt"), "hello");
  await writeFile(join(outside, "secret.txt"), "no");
});

afterEach(async () => {
  await rm(base, { recursive: true, force: true });
});

async function failure(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(FrikitError);
  return error as FrikitError;
}

describe("Files", () => {
  it("reads files inside the allowed folders by absolute or relative path", async () => {
    const files = await Files.open({ allow: [inside], cwd: inside });
    expect((await files.read(join(inside, "a.txt"), 100)).bytes).toEqual(new TextEncoder().encode("hello"));
    expect((await files.locate("a.txt", 100)).path).toBe(join(inside, "a.txt"));
    await files.close();
  });

  it("refuses files outside the allowed folders, also through a symlink", async () => {
    const files = await Files.open({ allow: [inside] });
    await symlink(join(outside, "secret.txt"), join(inside, "link.txt"));
    const direct = await failure(files.locate(join(outside, "secret.txt"), 100));
    expect(direct.code).toBe("not_allowed");
    expect(direct.details).toEqual({ allowed: [inside] });
    expect((await failure(files.locate(join(inside, "link.txt"), 100))).code).toBe("not_allowed");
    expect((await failure(files.locate(join(inside, "..", "outside", "secret.txt"), 100))).code).toBe("not_allowed");
    await files.close();
  });

  it("names missing files, folders and files over the limit", async () => {
    const files = await Files.open({ allow: [inside] });
    expect((await failure(files.locate(join(inside, "missing.pdf"), 100))).code).toBe("not_found");
    expect((await failure(files.locate(inside, 100))).code).toBe("invalid_input");
    const large = await failure(files.locate(join(inside, "a.txt"), 3));
    expect(large.code).toBe("too_large");
    expect(large.details).toEqual({ size: 5, maxBytes: 3 });
    expect((await failure(files.locate("art_0123456789ab", 100))).code).toBe("not_found");
    expect((await failure(files.locate("  ", 100))).code).toBe("invalid_input");
    await files.close();
  });

  it("writes artifacts without overwriting and finds them by id or uri", async () => {
    const files = await Files.open({ allow: [inside], out: join(base, "out") });
    const first = await files.write("report.pdf", new Uint8Array([1, 2, 3]), "application/pdf");
    const second = await files.write("report.pdf", new Uint8Array([4]), "application/pdf");
    expect(first.name).toBe("report.pdf");
    expect(second.name).toBe("report (2).pdf");
    expect(first.sha256).toBe("039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81");
    expect(first.uri).toBe(`file://${join(base, "out", "report.pdf")}`);
    expect(await readFile(second.path)).toEqual(Buffer.from([4]));
    expect((await files.read(first.id, 10)).bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect((await files.read(first.uri, 10)).size).toBe(3);
    expect(files.artifacts().map((artifact) => artifact.id)).toEqual([first.id, second.id]);
    await files.close();
    expect(existsSync(first.path)).toBe(true);
  });

  it("keeps unnamed output in a session folder that close removes", async () => {
    const files = await Files.open({ allow: [inside] });
    const artifact = await files.write("../../escape.txt", new Uint8Array([1]), "text/plain");
    expect(artifact.name).toBe("escape.txt");
    expect(artifact.path.startsWith(await realpath(tmpdir()))).toBe(true);
    expect((await files.locate(artifact.path, 10)).size).toBe(1);
    await files.close();
    expect(existsSync(artifact.path)).toBe(false);
  });

  it("cleans names a tool proposes", () => {
    expect(safeName('a/b\\c:d*e?"f<g>h|i.pdf', "x")).toBe("b-c-d-e-f-g-h-i.pdf");
    expect(safeName("..", "fallback")).toBe("fallback");
    expect(safeName("  many   spaces .pdf ", "x")).toBe("many spaces .pdf");
  });
});
