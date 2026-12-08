import { createHash, randomBytes } from "node:crypto";
import { mkdir, mkdtemp, open, readFile, realpath, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, extname, isAbsolute, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { type Artifact, FrikitError } from "./contract";

export type FilesOptions = {
  allow?: string[];
  out?: string;
  cwd?: string;
};

export type LocatedFile = { name: string; path: string; size: number };

export type InputFile = LocatedFile & { bytes: Uint8Array };

function inside(path: string, folder: string) {
  return path === folder || path.startsWith(folder.endsWith(sep) ? folder : `${folder}${sep}`);
}

function codeOf(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
}

async function realFolder(path: string, create: boolean) {
  if (create) await mkdir(path, { recursive: true });
  try {
    const real = await realpath(path);
    if (!(await stat(real)).isDirectory()) throw new FrikitError("invalid_input", `${path} is not a folder.`);
    return real;
  } catch (error) {
    if (error instanceof FrikitError) throw error;
    throw new FrikitError("not_found", `The folder ${path} does not exist.`);
  }
}

export function safeName(name: string, fallback: string) {
  const clean = basename(name)
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  return clean === "" || clean === "." || clean === ".." ? fallback : clean.slice(0, 180);
}

export class Files {
  readonly cwd: string;
  readonly roots: string[];
  private readonly out: string | undefined;
  private session: Promise<string> | undefined;
  private readonly made = new Map<string, Artifact>();

  private constructor(cwd: string, roots: string[], out: string | undefined) {
    this.cwd = cwd;
    this.roots = roots;
    this.out = out;
  }

  static async open(options: FilesOptions = {}) {
    const cwd = resolve(options.cwd ?? process.cwd());
    const allow = options.allow?.length ? options.allow : [cwd];
    const roots = await Promise.all(allow.map((folder) => realFolder(resolve(cwd, folder), false)));
    const out = options.out === undefined ? undefined : await realFolder(resolve(cwd, options.out), true);
    return new Files(cwd, roots, out);
  }

  private folder() {
    if (this.out) return Promise.resolve(this.out);
    this.session ??= mkdtemp(resolve(tmpdir(), "frikit-")).then((path) => realpath(path));
    return this.session;
  }

  artifact(id: string) {
    return this.made.get(id);
  }

  artifacts() {
    return [...this.made.values()];
  }

  private located(ref: string) {
    const made = this.made.get(ref) ?? [...this.made.values()].find((artifact) => artifact.uri === ref);
    if (made) return made.path;
    if (ref.startsWith("file:")) {
      try {
        return fileURLToPath(ref);
      } catch {
        throw new FrikitError("invalid_input", `${ref} is not a valid file URI.`);
      }
    }
    if (/^art_[a-z0-9]+$/.test(ref)) throw new FrikitError("not_found", `There is no file with the id ${ref} in this session.`);
    return isAbsolute(ref) ? ref : resolve(this.cwd, ref);
  }

  private async allowed(path: string) {
    if (this.roots.some((root) => inside(path, root))) return true;
    if (this.out && inside(path, this.out)) return true;
    return this.session !== undefined && inside(path, await this.session);
  }

  async locate(ref: string, maxBytes: number): Promise<LocatedFile> {
    if (typeof ref !== "string" || ref.trim() === "") throw new FrikitError("invalid_input", "Send each file as a path or an artifact id.");
    const asked = this.located(ref.trim());
    let path: string;
    try {
      path = await realpath(asked);
    } catch (error) {
      if (codeOf(error) === "ENOENT") throw new FrikitError("not_found", `There is no file at ${asked}.`);
      throw new FrikitError("not_allowed", `${asked} can't be opened.`);
    }
    if (!(await this.allowed(path))) {
      throw new FrikitError("not_allowed", `${asked} is outside the folders this server may read: ${this.roots.join(", ")}.`, {
        allowed: this.roots,
      });
    }
    const info = await stat(path);
    if (!info.isFile()) throw new FrikitError("invalid_input", `${asked} is not a file.`);
    if (info.size > maxBytes) {
      throw new FrikitError("too_large", `${basename(path)} has ${info.size} bytes; this tool takes up to ${maxBytes}.`, {
        size: info.size,
        maxBytes,
      });
    }
    return { name: basename(path), path, size: info.size };
  }

  async read(ref: string, maxBytes: number): Promise<InputFile> {
    const file = await this.locate(ref, maxBytes);
    return { ...file, bytes: new Uint8Array(await readFile(file.path)) };
  }

  async write(name: string, bytes: Uint8Array, mimeType: string): Promise<Artifact> {
    const folder = await this.folder();
    const wanted = safeName(name, "frikit");
    const extension = extname(wanted);
    const stem = wanted.slice(0, wanted.length - extension.length);
    for (let attempt = 1; attempt < 1000; attempt++) {
      const fileName = attempt === 1 ? wanted : `${stem} (${attempt})${extension}`;
      const path = resolve(folder, fileName);
      let handle;
      try {
        handle = await open(path, "wx");
      } catch (error) {
        if (codeOf(error) === "EEXIST") continue;
        throw error;
      }
      try {
        await handle.writeFile(bytes);
      } finally {
        await handle.close();
      }
      const artifact: Artifact = {
        id: `art_${randomBytes(6).toString("hex")}`,
        name: fileName,
        mimeType,
        size: bytes.byteLength,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        path,
        uri: pathToFileURL(path).href,
      };
      this.made.set(artifact.id, artifact);
      return artifact;
    }
    throw new FrikitError("failed", `There are too many files named ${wanted} in ${folder}.`);
  }

  async close() {
    const session = this.session;
    this.session = undefined;
    if (session) await rm(await session, { recursive: true, force: true });
  }
}
