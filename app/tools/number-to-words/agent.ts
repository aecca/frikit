import type { AgentTool } from "~/lib/agent";
import { numberLocale } from "~/lib/numbers";
import { type Lang, langs } from "~/lib/paths";
import { amountInWords, amountValue, maxUnits, moneys, type Problem, readAmount } from "./logic";

const problems: Record<Problem | "empty", string> = {
  empty: "amount is empty. Send the amount to write, like 120.5.",
  number: 'amount isn\'t a number. Send it as a number, like 120.5, or as text, like "1.234,56" or "1,234.56".',
  negative: "amount can't be negative. Send it without the minus sign.",
  range: "amount is too large. This tool writes amounts from 0 to 999,999,999,999.99.",
};

function amountText(value: unknown, lang: Lang): [string, string] | null {
  if (typeof value === "string") return [value, numberLocale(lang)];
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return [value > maxUnits + 1 ? String(maxUnits + 1) : value.toFixed(6), "en-US"];
}

export function agentTools(lang: Lang): AgentTool[] {
  return [
    {
      name: "amount_in_words",
      description:
        'Writes an amount in words, as on invoices, receipts and checks, in Spanish, Portuguese or English, like this page. Returns amount (the number written, rounded to cents), currency, language, text (the amount in words, like "ciento veinte soles con cincuenta céntimos") and, in Spanish and English, invoice (the invoice or check line, like "CIENTO VEINTE CON 50/100 SOLES" or "ONE HUNDRED TWENTY AND 50/100 DOLLARS"; Mexican pesos use "CIENTO VEINTE PESOS 50/100 M.N."). Takes amounts from 0 to 999,999,999,999.99. CLP and PYG have no cents, so they are rounded to whole units.',
      input: {
        type: "object",
        properties: {
          amount: {
            type: ["number", "string"],
            description: 'The amount, like 120.5, or as text, like "1.234,56" or "S/ 1,234.56".',
          },
          currency: {
            type: "string",
            enum: moneys,
            description: "ISO code of the currency, or none to write the number alone, with cents as hundredths.",
          },
          language: { type: "string", enum: langs, description: "Language of the words. Defaults to the page's language." },
          uppercase: {
            type: "boolean",
            description:
              "true writes both lines in capitals and false both in lowercase. Leave it out for the usual: the invoice line in capitals and the text in lowercase.",
          },
        },
        required: ["amount", "currency"],
      },
      readOnly: true,
      run: (input) => {
        const money = moneys.find((candidate) => candidate === input.currency);
        if (!money) return { error: "Send currency as one of the ISO codes listed, like PEN, MXN or USD, or none for no currency." };
        const language = input.language === undefined ? lang : langs.find((candidate) => candidate === input.language);
        if (!language) return { error: "Send language as es, pt or en, or leave it out." };
        const caps = input.uppercase;
        if (caps !== undefined && typeof caps !== "boolean") return { error: "Send uppercase as true or false, or leave it out." };
        const source = amountText(input.amount, lang);
        if (!source) return { error: problems.number };
        const reading = readAmount(source[0], source[1], money);
        if (reading.kind === "empty") return { error: problems.empty };
        if (reading.kind === "problem") return { error: problems[reading.problem] };
        const text = amountInWords(reading.amount, money, language, "text");
        const line = language === "pt" ? null : amountInWords(reading.amount, money, language, "invoice");
        return {
          amount: amountValue(reading.amount),
          currency: money,
          language,
          text: caps === true ? text.toLocaleUpperCase(language) : text,
          ...(line === null ? {} : { invoice: caps === false ? line : line.toLocaleUpperCase(language) }),
        };
      },
    },
  ];
}
