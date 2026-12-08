import type { Files } from "./files";

export type JsonSchema = Record<string, unknown>;

export const errorCodes = [
  "invalid_input",
  "not_found",
  "not_allowed",
  "too_large",
  "unavailable",
  "broken_file",
  "encrypted",
  "timeout",
  "cancelled",
  "failed",
] as const;

export type ErrorCode = (typeof errorCodes)[number];

export class FrikitError extends Error {
  readonly code: ErrorCode;
  readonly details: Record<string, unknown>;

  constructor(code: ErrorCode, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = "FrikitError";
    this.code = code;
    this.details = details;
  }

  toJSON() {
    return { ...this.details, code: this.code, message: this.message };
  }
}

export function asFrikitError(error: unknown): FrikitError {
  if (error instanceof FrikitError) return error;
  return new FrikitError("failed", error instanceof Error ? error.message : String(error));
}

export type Artifact = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  sha256: string;
  path: string;
  uri: string;
};

export type Progress = (value: number, message?: string) => void;

export type Context = {
  signal: AbortSignal;
  progress: Progress;
  files: Files;
};

export type Limits = {
  timeoutMs: number;
  maxBytes?: number;
  maxItems?: number;
};

export type ToolSpec = {
  name: string;
  version: string;
  tool?: string;
  title: string;
  description: string;
  input: JsonSchema;
  output: JsonSchema;
  writesFiles: boolean;
  needs: string[];
  limits: Limits;
  run: (input: Record<string, unknown>, context: Context) => Promise<Record<string, unknown>>;
};

export type ToolInfo = Omit<ToolSpec, "run">;

export function infoOf({ run: _run, ...info }: ToolSpec): ToolInfo {
  return info;
}

export const artifactSchema: JsonSchema = {
  type: "object",
  properties: {
    id: { type: "string", description: "Pass it as a file to another frikit tool." },
    name: { type: "string" },
    mimeType: { type: "string" },
    size: { type: "integer", description: "Bytes." },
    sha256: { type: "string" },
    path: { type: "string", description: "Where the file is on this computer." },
    uri: { type: "string" },
  },
  required: ["id", "name", "mimeType", "size", "sha256", "path", "uri"],
};
