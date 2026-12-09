import { currentValue, fraction, inForce, readData, today } from "~/lib/country-data";
import { cents } from "~/lib/peru-labor";
import incomeTax from "../../../data/pe/income-tax.json";

export type Direction = "gross" | "net";

export type Fee = { gross: number; retention: number; net: number };

const rules = readData("pe/income-tax.json", incomeTax);

const withholding = currentValue(rules.feeWithholding);

const limit = inForce(rules.feeSuspensionLimit, today());

export const retentionRate = fraction(withholding.rate);

export const retentionFrom = withholding.above;

export const suspensionLimit = { year: limit.year, yearly: limit.value };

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
