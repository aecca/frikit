export type ErrorCode =
  | "invalid_input"
  | "not_found"
  | "not_allowed"
  | "too_large"
  | "unavailable"
  | "broken_file"
  | "encrypted"
  | "timeout"
  | "cancelled"
  | "failed";

export declare const errorCodes: readonly ErrorCode[];

export declare class FrikitError extends Error {
  readonly code: ErrorCode;
  readonly details: Record<string, unknown>;
  constructor(code: ErrorCode, message: string, details?: Record<string, unknown>);
  toJSON(): Record<string, unknown> & { code: ErrorCode; message: string };
}

export type JsonSchema = Record<string, unknown>;

export type Artifact = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  sha256: string;
  path: string;
  uri: string;
};

export type ToolInfo = {
  name: string;
  version: string;
  tool?: string;
  title: string;
  description: string;
  input: JsonSchema;
  output: JsonSchema;
  writesFiles: boolean;
  needs: string[];
  limits: { timeoutMs: number; maxBytes?: number; maxItems?: number };
};

export type Progress = (value: number, message?: string) => void;

export type FrikitOptions = {
  allow?: string[];
  out?: string;
  cwd?: string;
  timeoutMs?: number;
};

export type RunOptions = {
  signal?: AbortSignal;
  onProgress?: Progress;
  timeoutMs?: number;
};

export type Frikit = {
  version: string;
  tools(): ToolInfo[];
  run(name: string, input?: Record<string, unknown>, options?: RunOptions): Promise<Record<string, unknown>>;
  artifact(id: string): Artifact | undefined;
  artifacts(): Artifact[];
  close(): Promise<void>;
};

export declare const version: string;

export declare function createFrikit(options?: FrikitOptions): Promise<Frikit>;
