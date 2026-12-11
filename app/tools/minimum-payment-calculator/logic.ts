import { currentValue, fraction, readData } from "~/lib/country-data";
import type { Lang } from "~/lib/paths";
import britishCards from "../../../data/gb/credit-cards.json";
import mexicoCards from "../../../data/mx/credit-cards.json";
import mexicoTax from "../../../data/mx/vat.json";
import peruCards from "../../../data/pe/credit-cards.json";
import americanCards from "../../../data/us/credit-cards.json";

export type Country = "MX" | "PE" | "GB" | "US";

export const countries: Country[] = ["MX", "PE", "GB", "US"];

export type TermsCountry = "GB" | "US";

export function hasTerms(country: Country): country is TermsCountry {
  return country === "GB" || country === "US";
}

export type Card = {
  country: Country;
  balance: number;
  rate: number;
  limit: number;
  factor: number;
  share: number;
  floor: number;
};

export type Rule = "balance" | "limit" | "factor" | "floor" | "percent" | "lowest" | "all";

export type Minimum = {
  interest: number;
  vat: number;
  capital: number;
  amount: number;
  owed: number;
  rule: Rule;
};

export type Plan = { times: number } | { fixed: number };

export type Pace = "minimum" | "double" | "five";

export const paces: readonly Pace[] = ["minimum", "double", "five"];

const paceTimes: Record<Pace, number> = { minimum: 1, double: 2, five: 5 };

export type Payoff = {
  months: number;
  interest: number;
  paid: number;
  first: number;
  ended: boolean;
};

const mexico = currentValue(readData("mx/credit-cards.json", mexicoCards).minimumPayment);
const peru = currentValue(readData("pe/credit-cards.json", peruCards).minimumPayment);
const britain = currentValue(readData("gb/credit-cards.json", britishCards).minimumPayment);
const unitedStates = currentValue(readData("us/credit-cards.json", americanCards).minimumPayment);
const mexicoVat = fraction(currentValue(readData("mx/vat.json", mexicoTax).vat).rate);
const mexicoBalanceShare = fraction(mexico.balanceShare);
const mexicoLimitShare = fraction(mexico.limitShare);
const peruFloor = peru.floor;
const longest = 1200;

export const comparisonFactor = peru.comparisonFactor;

export const usualTerms: Record<TermsCountry, { share: number; floor: number }> = {
  GB: { share: britain.balanceShare, floor: britain.floor },
  US: { share: unitedStates.balanceShare, floor: unitedStates.floor },
};

const fallbackCountries: Record<Lang, Country> = { es: "MX", pt: "MX", en: "US" };

function regionOf(tag: string) {
  try {
    return new Intl.Locale(tag).region;
  } catch {
    return undefined;
  }
}

export function countryFromLanguages(languages: readonly string[], lang: Lang): Country {
  for (const tag of languages) {
    const region = regionOf(tag);
    const country = countries.find((item) => item === region);
    if (country) return country;
  }
  return fallbackCountries[lang];
}

function cents(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function monthlyRate(card: Card) {
  if (card.country === "PE") return (1 + card.rate) ** (30 / peru.yearDays) - 1;
  if (card.country === "GB") return (1 + card.rate) ** (1 / 12) - 1;
  return card.rate / 12;
}

export function minimumFor(card: Card, balance: number): Minimum {
  const interest = cents(balance * monthlyRate(card));
  if (card.country === "MX") {
    const vat = cents(interest * mexicoVat);
    const share = cents(balance * mexicoBalanceShare);
    const fromBalance = cents(share + interest + vat);
    const fromLimit = cents(card.limit * mexicoLimitShare);
    const owed = cents(balance + interest + vat);
    if (Math.max(fromBalance, fromLimit) >= owed) return { interest, vat, capital: balance, amount: owed, owed, rule: "all" };
    return fromBalance >= fromLimit
      ? { interest, vat, capital: share, amount: fromBalance, owed, rule: "balance" }
      : { interest, vat, capital: cents(fromLimit - interest - vat), amount: fromLimit, owed, rule: "limit" };
  }
  const owed = cents(balance + interest);
  if (hasTerms(card.country)) {
    const share = cents(balance * card.share);
    const fromShare = cents(interest + share);
    const floor = cents(card.floor);
    if (Math.max(fromShare, floor) >= owed) return { interest, vat: 0, capital: balance, amount: owed, owed, rule: "all" };
    return fromShare >= floor
      ? { interest, vat: 0, capital: share, amount: fromShare, owed, rule: "percent" }
      : { interest, vat: 0, capital: cents(floor - interest), amount: floor, owed, rule: "lowest" };
  }
  const byFactor = cents(balance / card.factor);
  const capital = Math.max(byFactor, peruFloor);
  if (capital >= balance) return { interest, vat: 0, capital: balance, amount: owed, owed, rule: "all" };
  return { interest, vat: 0, capital, amount: cents(interest + capital), owed, rule: byFactor >= peruFloor ? "factor" : "floor" };
}

export function payOff(card: Card, plan: Plan): Payoff {
  let balance = card.balance;
  let months = 0;
  let interest = 0;
  let paid = 0;
  let first = 0;
  while (balance > 0 && months < longest) {
    const minimum = minimumFor(card, balance);
    const wanted = "times" in plan ? minimum.amount * plan.times : Math.max(plan.fixed, minimum.amount);
    const payment = cents(Math.min(wanted, minimum.owed));
    if (months === 0) first = payment;
    interest = cents(interest + minimum.interest + minimum.vat);
    paid = cents(paid + payment);
    balance = cents(minimum.owed - payment);
    months += 1;
  }
  return { months, interest, paid, first, ended: balance <= 0 };
}

export function payOffAt(card: Card, pace: Pace) {
  return payOff(card, { times: paceTimes[pace] });
}
