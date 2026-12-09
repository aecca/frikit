import type { Vocabulary } from "./labels";
import type { Invoice, SatQuery } from "./model";

export type SatAnswer = { code: string; state: string; cancellable: string; cancellation: string; efos: string };

export type SatFailure = "offline" | "unavailable";

export type SatCheck = { kind: "checking" } | { kind: "answered"; answer: SatAnswer; at: Date } | { kind: "failed"; reason: SatFailure };

export type SatState = "active" | "cancelled" | "missing";

export type SatCancellable = "direct" | "approval" | "none";

export type SatCancellation = "pending" | "rejected" | "approved" | "expired" | "direct";

export type SatListed = "issuer" | "third" | "both";

type SatReading = { state?: SatState; text: string; details: string[]; listed?: string };

const satBatch = 10;

const states: Record<string, SatState> = { Vigente: "active", Cancelado: "cancelled", "No Encontrado": "missing" };

const cancellables: Record<string, SatCancellable> = {
  "Cancelable sin aceptación": "direct",
  "Cancelable con aceptación": "approval",
  "No cancelable": "none",
};

const cancellations: Record<string, SatCancellation> = {
  "En proceso": "pending",
  "Solicitud rechazada": "rejected",
  "Cancelado con aceptación": "approved",
  "Plazo vencido": "expired",
  "Cancelado sin aceptación": "direct",
};

const listings: Record<string, SatListed> = { "100": "issuer", "101": "both", "102": "third", "103": "third", "104": "both" };

export function satQueryOf(invoice: Invoice) {
  return invoice.country === "MX" ? invoice.ids.sat : undefined;
}

export function satKey(query: SatQuery) {
  return query.uuid.toUpperCase();
}

export function satQueriesOf(invoices: Invoice[]) {
  const byKey = new Map<string, SatQuery>();
  for (const invoice of invoices) {
    const query = satQueryOf(invoice);
    if (query && !byKey.has(satKey(query))) byKey.set(satKey(query), query);
  }
  return [...byKey.values()];
}

function known<T extends string>(names: Record<string, T>, text: string) {
  return Object.hasOwn(names, text) ? names[text] : undefined;
}

export function satReading(answer: SatAnswer, vocab: Vocabulary): SatReading {
  const state = known(states, answer.state) ?? (answer.code.startsWith("N") ? "missing" : undefined);
  const cancellable = known(cancellables, answer.cancellable);
  const cancellation = known(cancellations, answer.cancellation);
  const listed = known(listings, answer.efos);
  const details = [
    state === "active" ? (cancellable ? vocab.sat.cancellable[cancellable] : answer.cancellable) : "",
    cancellation ? vocab.sat.cancellation[cancellation] : answer.cancellation,
  ].filter(Boolean);
  return {
    state,
    text: state ? vocab.sat.states[state] : answer.state || answer.code,
    details,
    listed: listed ? vocab.sat.listed[listed] : undefined,
  };
}

export function satSummary(answer: SatAnswer, vocab: Vocabulary) {
  const reading = satReading(answer, vocab);
  return [reading.text, ...reading.details, reading.listed].filter(Boolean).join(" · ");
}

function readAnswer(value: unknown): SatAnswer | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { code, state, cancellable, cancellation, efos } = value as Record<string, unknown>;
  if (typeof code !== "string" || typeof state !== "string" || typeof cancellable !== "string") return undefined;
  if (typeof cancellation !== "string" || typeof efos !== "string") return undefined;
  return { code, state, cancellable, cancellation, efos };
}

async function askBatch(queries: SatQuery[]): Promise<(SatAnswer | SatFailure)[]> {
  let response: Response;
  try {
    response = await fetch("/api/cfdi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(queries.map(({ uuid, issuer, receiver, total, seal }) => ({ uuid, issuer, receiver, total, seal }))),
    });
  } catch {
    return queries.map(() => "offline");
  }
  const payload: unknown = response.ok ? await response.json().catch(() => undefined) : undefined;
  const results = typeof payload === "object" && payload !== null ? (payload as { results?: unknown }).results : undefined;
  return queries.map((_, index) => (Array.isArray(results) ? readAnswer(results[index]) : undefined) ?? "unavailable");
}

export async function askSat(queries: SatQuery[], onAnswers: (queries: SatQuery[], answers: (SatAnswer | SatFailure)[]) => void) {
  for (let from = 0; from < queries.length; from += satBatch) {
    const batch = queries.slice(from, from + satBatch);
    onAnswers(batch, await askBatch(batch));
  }
}
