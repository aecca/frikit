import type { AgentTool } from "~/lib/agent";
import { inputReader } from "~/lib/agent-input";
import type { Lang } from "~/lib/paths";
import { type Card, countries, hasTerms, minimumFor, type Payoff, paces, payOff, payOffAt, usualTerms } from "./logic";

function planOf(plan: string, result: Payoff) {
  return { plan, firstPayment: result.first, months: result.months, interest: result.interest, totalPaid: result.paid, paidOff: result.ended };
}

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "calculate_credit_card_minimum_payment",
      description:
        "Works out a credit card's next minimum payment in Mexico, Peru, the United Kingdom or the United States, like this page, and how long the debt takes to pay off and how much interest it costs paying the minimum, twice the minimum, five times the minimum or a fixed amount. In Mexico (MX) the monthly interest is the annual rate divided by 12, with 16 % VAT on it, and the minimum is 1.5 % of the debt plus interest and VAT, or 1.25 % of the credit limit if that's more. In Peru (PE) the monthly rate comes from the effective annual rate (TEA) over 30 days, and the minimum is the interest plus the debt divided by the revolving factor, at least S/ 30 toward the debt. In the United Kingdom (GB) the monthly rate comes from the APR compounded monthly, and the minimum is the interest plus 1 % of the debt, at least £5: the FCA rule for cards since April 2011 and the usual floor. In the United States (US) there is no legal formula: the monthly rate is the APR divided by 12, and most issuers ask the interest plus 1 % of the debt, at least $25. Send percentOfBalance and lowestPayment when the card's terms say otherwise. When the minimum would be more than the debt with its interest, it is the whole debt. It assumes a fixed rate, no new purchases, no fees or insurance and paying on time; in Mexico VAT is added on all the interest, while banks charge it only on the part above inflation, so the real amount is a bit lower. Amounts are in the card's currency (MXN, PEN, GBP or USD), rounded to cents. Returns country; minimumPayment (interest, vat, principal toward the debt, amount, rule: balance or limit in Mexico, factor or floor in Peru, percent or lowest in the United Kingdom and the United States, all when it clears the debt); and plans, each with plan (minimum, double, five or fixed), firstPayment, months to pay it off, interest (with VAT in Mexico), totalPaid and paidOff (false when it takes more than 100 years).",
      input: {
        type: "object",
        properties: {
          country: { type: "string", enum: countries, description: "MX for a Mexican card, PE for a Peruvian one, GB for a British one, US for an American one." },
          balance: {
            type: "number",
            exclusiveMinimum: 0,
            description: "What is owed today, without installment purchases (interest-free ones in Mexico), like 20000.",
          },
          annualRate: {
            type: "number",
            minimum: 0,
            description:
              "The annual interest rate in percent, like 45: in Mexico the ordinary rate on the statement, not the CAT; in Peru the TEA, not the TCEA; in the United Kingdom and the United States the purchase APR.",
          },
          creditLimit: { type: "number", exclusiveMinimum: 0, description: "Mexico only, and needed there: the card's credit limit." },
          factor: {
            type: "number",
            minimum: 1,
            default: 24,
            description: "Peru only: the revolving factor in the card's contract. The SBS uses 24 to compare cards.",
          },
          percentOfBalance: {
            type: "number",
            minimum: 0,
            default: 1,
            description: "United Kingdom and United States only: the percent of the debt the card asks on top of the interest, from its terms.",
          },
          lowestPayment: {
            type: "number",
            minimum: 0,
            description: "United Kingdom and United States only: the lowest minimum payment in the card's terms. Leave it out for £5 in the United Kingdom and $25 in the United States.",
          },
          fixedPayment: {
            type: "number",
            exclusiveMinimum: 0,
            description: "A fixed monthly payment to compare, at least the first minimum payment. Leave it out to compare only multiples of the minimum.",
          },
        },
        required: ["country", "balance", "annualRate"],
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const country = read.choice("country", countries);
        const balance = read.amount("balance", 20000);
        const rate = read.amount("annualRate", 45);
        const mexico = country === "MX";
        const terms = hasTerms(country) ? usualTerms[country] : null;
        const limit = mexico ? read.amount("creditLimit", 50000) : 0;
        const factor = country === "PE" ? read.amount("factor", 24, 24) : 24;
        const share = terms ? read.amount("percentOfBalance", terms.share, terms.share) : 0;
        const floor = terms ? read.amount("lowestPayment", terms.floor, terms.floor) : 0;
        const fixed = read.optionalAmount("fixedPayment", 2000) || null;
        if (balance === 0) read.fail("Send balance as a number over 0, like 20000.", null);
        if (mexico && limit === 0) read.fail("Send creditLimit as a number over 0, like 50000: Mexican cards need it.", null);
        if (factor < 1) read.fail("Send factor as a number from 1 up, like 24, or leave it out.", null);
        const problem = read.problem();
        if (problem) return problem;
        const card: Card = { country, balance, rate: rate / 100, limit, factor, share: share / 100, floor };
        const minimum = minimumFor(card, balance);
        if (fixed !== null && fixed < minimum.amount) {
          return { error: `Send fixedPayment of at least the first minimum payment, ${minimum.amount}, or leave it out.` };
        }
        return {
          country,
          minimumPayment: { interest: minimum.interest, vat: minimum.vat, principal: minimum.capital, amount: minimum.amount, rule: minimum.rule },
          plans: [
            ...paces.map((pace) => planOf(pace, payOffAt(card, pace))),
            ...(fixed === null ? [] : [planOf("fixed", payOff(card, { fixed }))]),
          ],
        };
      },
    },
  ];
}
