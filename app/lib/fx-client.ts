import { useEffect, useState } from "react";

export const DEFAULT_FX_RATES: Record<string, number> = {
  USD: 1,
  PEN: 3.44,
  MXN: 19.65,
  BRL: 5.68,
  COP: 3523.12,
  CLP: 1026.1,
  ARS: 1645,
  EUR: 0.915,
  GBP: 0.766,
  UYU: 42.1,
  BOB: 6.91,
  PYG: 7850,
  DOP: 60.4,
  JPY: 151.4,
  CAD: 1.39,
  CHF: 0.88,
};

let cachedRates: Record<string, number> | null = null;
let inflight: Promise<Record<string, number>> | null = null;

function fetchLiveRates(): Promise<Record<string, number>> {
  if (cachedRates) return Promise.resolve(cachedRates);
  inflight ??= fetch("/api/fx?mode=latest")
    .then((r) => (r.ok ? r.json() : null))
    .then((data: { rates?: Record<string, number> } | null) => {
      if (data?.rates && Object.keys(data.rates).length > 5) {
        cachedRates = { ...DEFAULT_FX_RATES, ...data.rates };
        return cachedRates;
      }
      return DEFAULT_FX_RATES;
    })
    .catch(() => DEFAULT_FX_RATES)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Lazily fetches live KV-cached FX rates once when the user types a currency query. */
export function useLiveFxRates(needed: boolean): Record<string, number> {
  const [rates, setRates] = useState<Record<string, number>>(() => cachedRates ?? DEFAULT_FX_RATES);
  useEffect(() => {
    if (!needed || cachedRates) return;
    let active = true;
    void fetchLiveRates().then((next) => {
      if (active) setRates(next);
    });
    return () => {
      active = false;
    };
  }, [needed]);
  return rates;
}
