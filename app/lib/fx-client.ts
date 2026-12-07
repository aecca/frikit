import { useEffect, useState } from "react";

export type FxSource = "bcrp" | "ptax" | "trm" | "observed" | "dolarapi" | "market" | "saved";

export const arsKinds = ["oficial", "blue", "bolsa", "contadoconliqui", "tarjeta"] as const;

export type ArsKind = (typeof arsKinds)[number];

export type FxQuote = { rate: number; buy?: number; sell?: number; source: FxSource; date: string };

export type FxBoard = { live: boolean; quotes: Record<string, FxQuote>; ars: Partial<Record<ArsKind, FxQuote>> };

export const savedFx = {
  date: "2026-12-04",
  rates: {
    USD: 1,
    PEN: 3.44,
    MXN: 19.65,
    BRL: 5.69,
    COP: 3523.12,
    CLP: 1026.1,
    ARS: 1645,
    EUR: 0.915,
    GBP: 0.766,
    UYU: 42.1,
    BOB: 6.91,
    PYG: 7850,
    DOP: 60.4,
    GTQ: 7.72,
    CRC: 512,
    JPY: 151.4,
    CAD: 1.39,
    CHF: 0.88,
  } as Record<string, number>,
};

export const sourceNames: Record<Exclude<FxSource, "saved">, string> = {
  bcrp: "BCRP",
  ptax: "BCB PTAX",
  trm: "TRM",
  observed: "BCCh",
  dolarapi: "dolarapi.com",
  market: "open.er-api.com",
};

type Pair = { buy?: unknown; sell?: unknown; date?: unknown };

type Single = { rate?: unknown; date?: unknown };

export type LatestPayload = {
  updatedAt?: unknown;
  rates?: Record<string, unknown>;
  official?: {
    pen?: Pair;
    brl?: Pair;
    cop?: Single;
    clp?: Single;
    ars?: { casa?: unknown; buy?: unknown; sell?: unknown; updatedAt?: unknown }[];
  };
};

const positive = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null);

const dayOf = (value: unknown) => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null);

function twoSided(pair: Pair | undefined, source: FxSource): FxQuote | null {
  const buy = positive(pair?.buy);
  const sell = positive(pair?.sell);
  const date = dayOf(pair?.date);
  if (!sell || !date) return null;
  if (!buy || buy === sell) return { rate: sell, source, date };
  return { rate: (buy + sell) / 2, buy, sell, source, date };
}

function single(item: Single | undefined, source: FxSource): FxQuote | null {
  const rate = positive(item?.rate);
  const date = dayOf(item?.date);
  return rate && date ? { rate, source, date } : null;
}

export function savedBoard(): FxBoard {
  const quotes: Record<string, FxQuote> = {};
  for (const [code, rate] of Object.entries(savedFx.rates)) quotes[code] = { rate, source: "saved", date: savedFx.date };
  return { live: false, quotes, ars: {} };
}

export function boardFromLatest(payload: LatestPayload): FxBoard {
  const quotes: Record<string, FxQuote> = {};
  const marketDay = dayOf(payload.updatedAt);
  if (marketDay) {
    for (const [code, value] of Object.entries(payload.rates ?? {})) {
      const rate = positive(value);
      if (rate && code !== "USD" && /^[A-Z]{3}$/.test(code)) quotes[code] = { rate, source: "market", date: marketDay };
    }
  }

  const official = payload.official ?? {};
  const pen = twoSided(official.pen, "bcrp");
  const brl = twoSided(official.brl, "ptax");
  const cop = single(official.cop, "trm");
  const clp = single(official.clp, "observed");
  if (pen) quotes.PEN = pen;
  if (brl) quotes.BRL = brl;
  if (cop) quotes.COP = cop;
  if (clp) quotes.CLP = clp;

  const ars: FxBoard["ars"] = {};
  for (const item of official.ars ?? []) {
    const kind = arsKinds.find((candidate) => candidate === item.casa);
    const quote = kind ? twoSided({ buy: item.buy, sell: item.sell, date: item.updatedAt }, "dolarapi") : null;
    if (kind && quote) ars[kind] = quote;
  }
  if (ars.oficial) quotes.ARS = ars.oficial;

  const live = Object.keys(quotes).length > 0;
  for (const [code, quote] of Object.entries(savedBoard().quotes)) quotes[code] ??= quote;
  return { live, quotes, ars };
}

let cached: FxBoard | null = null;
let pending: Promise<FxBoard | null> | null = null;

export function loadFxBoard(): Promise<FxBoard | null> {
  if (cached) return Promise.resolve(cached);
  pending ??= fetch("/api/fx?mode=latest")
    .then((response) => (response.ok ? response.json() : null))
    .then((payload: LatestPayload | null) => {
      const board = payload && typeof payload === "object" ? boardFromLatest(payload) : null;
      if (board?.live) cached = board;
      return board?.live ? board : null;
    })
    .catch(() => null)
    .finally(() => {
      pending = null;
    });
  return pending;
}

export function useLiveFxRates(needed: boolean): FxBoard | null {
  const [board, setBoard] = useState<FxBoard | null>(cached);
  useEffect(() => {
    if (!needed || board) return;
    let active = true;
    void loadFxBoard().then((next) => {
      if (active && next) setBoard(next);
    });
    return () => {
      active = false;
    };
  }, [needed, board]);
  return board;
}
