import { cents } from "~/lib/peru-labor";

export type Direction = "gross" | "net";

export type Fee = { gross: number; retention: number; net: number };

export const retentionRate = 0.08;

export const retentionFrom = 1500;

export const suspensionLimit = { year: 2026, yearly: 48_125 };

export function feeFromGross(gross: number, suspended: boolean): Fee {
  const amount = cents(gross);
  const retention = !suspended && amount > retentionFrom ? cents(amount * retentionRate) : 0;
  return { gross: amount, retention, net: cents(amount - retention) };
}

export function feeFromNet(net: number, suspended: boolean): Fee {
  const amount = cents(net);
  if (suspended || amount <= retentionFrom) return feeFromGross(amount, suspended);
  const guess = cents(amount / (1 - retentionRate));
  const options = [-1, 0, 1, 2].map((step) => feeFromGross(cents(guess + step / 100), suspended));
  return options.find((fee) => fee.net === amount) ?? options.find((fee) => fee.net > amount) ?? options[options.length - 1];
}

export function calculateFee(amount: number, direction: Direction, suspended: boolean) {
  return direction === "gross" ? feeFromGross(amount, suspended) : feeFromNet(amount, suspended);
}
