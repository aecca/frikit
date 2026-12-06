import { describe, expect, it } from "vitest";
import {
  type Amount,
  amountInWords,
  currencyFromLanguages,
  formatAmount,
  numberWords,
  readAmount,
  stylesFor,
  upper,
} from "./logic";

const amount = (units: number, cents = 0): Amount => ({ units, cents });

describe("Spanish numbers", () => {
  it("writes the irregular numbers", () => {
    expect([0, 1, 11, 15, 16, 20, 22, 23, 26, 29].map((n) => numberWords(n, "es"))).toEqual([
      "cero",
      "uno",
      "once",
      "quince",
      "dieciséis",
      "veinte",
      "veintidós",
      "veintitrés",
      "veintiséis",
      "veintinueve",
    ]);
  });

  it("joins tens and units with y from thirty on", () => {
    expect(numberWords(30, "es")).toBe("treinta");
    expect(numberWords(31, "es")).toBe("treinta y uno");
    expect(numberWords(99, "es")).toBe("noventa y nueve");
  });

  it("says cien alone and ciento before more", () => {
    expect(numberWords(100, "es")).toBe("cien");
    expect(numberWords(101, "es")).toBe("ciento uno");
    expect(numberWords(115, "es")).toBe("ciento quince");
    expect(numberWords(100_000, "es")).toBe("cien mil");
    expect(numberWords(500, "es")).toBe("quinientos");
    expect(numberWords(700, "es")).toBe("setecientos");
    expect(numberWords(900, "es")).toBe("novecientos");
  });

  it("shortens uno before a noun and before mil and millones", () => {
    expect(numberWords(1, "es", "m", true)).toBe("un");
    expect(numberWords(21, "es", "m", true)).toBe("veintiún");
    expect(numberWords(41, "es", "m", true)).toBe("cuarenta y un");
    expect(numberWords(101, "es", "m", true)).toBe("ciento un");
    expect(numberWords(21_000, "es")).toBe("veintiún mil");
    expect(numberWords(31_000, "es")).toBe("treinta y un mil");
    expect(numberWords(21_000_000, "es")).toBe("veintiún millones");
  });

  it("agrees with feminine nouns, except in millions", () => {
    expect(numberWords(1, "es", "f", true)).toBe("una");
    expect(numberWords(21, "es", "f", true)).toBe("veintiuna");
    expect(numberWords(21, "es", "f")).toBe("veintiuna");
    expect(numberWords(200, "es", "f")).toBe("doscientas");
    expect(numberWords(21_000, "es", "f")).toBe("veintiuna mil");
    expect(numberWords(200_000, "es", "f")).toBe("doscientas mil");
    expect(numberWords(200_000_000, "es", "f")).toBe("doscientos millones");
    expect(numberWords(1_000_000, "es", "f")).toBe("un millón");
  });

  it("writes thousands, millions and thousands of millions", () => {
    expect(numberWords(1000, "es")).toBe("mil");
    expect(numberWords(1001, "es")).toBe("mil uno");
    expect(numberWords(2000, "es")).toBe("dos mil");
    expect(numberWords(1_000_000, "es")).toBe("un millón");
    expect(numberWords(1_234_567, "es")).toBe("un millón doscientos treinta y cuatro mil quinientos sesenta y siete");
    expect(numberWords(1_000_000_000, "es")).toBe("mil millones");
    expect(numberWords(1_001_000_000, "es")).toBe("mil un millones");
    expect(numberWords(21_000_000_000, "es")).toBe("veintiún mil millones");
    expect(numberWords(999_999_999_999, "es")).toBe(
      "novecientos noventa y nueve mil novecientos noventa y nueve millones novecientos noventa y nueve mil novecientos noventa y nueve",
    );
  });
});

describe("Portuguese numbers", () => {
  it("writes the irregular numbers", () => {
    expect([0, 1, 2, 14, 16, 17, 19].map((n) => numberWords(n, "pt"))).toEqual([
      "zero",
      "um",
      "dois",
      "quatorze",
      "dezesseis",
      "dezessete",
      "dezenove",
    ]);
  });

  it("joins hundreds, tens and units with e", () => {
    expect(numberWords(21, "pt")).toBe("vinte e um");
    expect(numberWords(100, "pt")).toBe("cem");
    expect(numberWords(101, "pt")).toBe("cento e um");
    expect(numberWords(120, "pt")).toBe("cento e vinte");
    expect(numberWords(555, "pt")).toBe("quinhentos e cinquenta e cinco");
  });

  it("puts e between classes only before a last class under 100 or of round hundreds", () => {
    expect(numberWords(1000, "pt")).toBe("mil");
    expect(numberWords(1001, "pt")).toBe("mil e um");
    expect(numberWords(1100, "pt")).toBe("mil e cem");
    expect(numberWords(1230, "pt")).toBe("mil duzentos e trinta");
    expect(numberWords(1_000_001, "pt")).toBe("um milhão e um");
    expect(numberWords(1_500_000, "pt")).toBe("um milhão e quinhentos mil");
    expect(numberWords(1_234_567, "pt")).toBe("um milhão duzentos e trinta e quatro mil quinhentos e sessenta e sete");
    expect(numberWords(2_000_000_000, "pt")).toBe("dois bilhões");
    expect(numberWords(999_999_999_999, "pt")).toBe(
      "novecentos e noventa e nove bilhões novecentos e noventa e nove milhões novecentos e noventa e nove mil novecentos e noventa e nove",
    );
  });

  it("agrees with feminine nouns", () => {
    expect(numberWords(2, "pt", "f")).toBe("duas");
    expect(numberWords(21, "pt", "f")).toBe("vinte e uma");
    expect(numberWords(200, "pt", "f")).toBe("duzentas");
    expect(numberWords(2002, "pt", "f")).toBe("duas mil e duas");
    expect(numberWords(2_000_000, "pt", "f")).toBe("dois milhões");
  });
});

describe("English numbers", () => {
  it("writes American style, with hyphens and no and", () => {
    expect(numberWords(0, "en")).toBe("zero");
    expect(numberWords(13, "en")).toBe("thirteen");
    expect(numberWords(21, "en")).toBe("twenty-one");
    expect(numberWords(120, "en")).toBe("one hundred twenty");
    expect(numberWords(1001, "en")).toBe("one thousand one");
    expect(numberWords(1_000_000_000, "en")).toBe("one billion");
    expect(numberWords(999_999_999_999, "en")).toBe(
      "nine hundred ninety-nine billion nine hundred ninety-nine million nine hundred ninety-nine thousand nine hundred ninety-nine",
    );
  });
});

describe("amounts in Spanish", () => {
  it("writes the invoice line and the plain text", () => {
    expect(amountInWords(amount(120, 50), "PEN", "es", "invoice")).toBe("ciento veinte con 50/100 soles");
    expect(amountInWords(amount(120, 50), "PEN", "es", "text")).toBe("ciento veinte soles con cincuenta céntimos");
  });

  it("uses singular, apocope and de where Spanish needs them", () => {
    expect(amountInWords(amount(1), "PEN", "es", "text")).toBe("un sol");
    expect(amountInWords(amount(1), "PEN", "es", "invoice")).toBe("uno con 00/100 soles");
    expect(amountInWords(amount(21, 1), "PEN", "es", "text")).toBe("veintiún soles con un céntimo");
    expect(amountInWords(amount(1_000_000), "PEN", "es", "text")).toBe("un millón de soles");
    expect(amountInWords(amount(3_000_000_000), "USD", "es", "text")).toBe("tres mil millones de dólares");
    expect(amountInWords(amount(1_000_000), "PEN", "es", "invoice")).toBe("un millón con 00/100 soles");
    expect(amountInWords(amount(1_200_000), "COP", "es", "text")).toBe("un millón doscientos mil pesos");
    expect(amountInWords(amount(1, 1), "USD", "es", "text")).toBe("un dólar con un centavo");
  });

  it("writes zero and cents alone", () => {
    expect(amountInWords(amount(0), "PEN", "es", "text")).toBe("cero soles");
    expect(amountInWords(amount(0, 50), "PEN", "es", "text")).toBe("cincuenta céntimos");
    expect(amountInWords(amount(0, 50), "PEN", "es", "invoice")).toBe("cero con 50/100 soles");
  });

  it("agrees with the pound, which is feminine", () => {
    expect(amountInWords(amount(1, 1), "GBP", "es", "text")).toBe("una libra con un penique");
    expect(amountInWords(amount(21), "GBP", "es", "text")).toBe("veintiuna libras");
    expect(amountInWords(amount(21), "GBP", "es", "invoice")).toBe("veintiuna con 00/100 libras");
    expect(amountInWords(amount(200_000), "GBP", "es", "text")).toBe("doscientas mil libras");
    expect(amountInWords(amount(201_000_000), "GBP", "es", "text")).toBe("doscientos un millones de libras");
  });

  it("writes Mexican pesos the way Mexican invoices do", () => {
    expect(amountInWords(amount(120, 50), "MXN", "es", "invoice")).toBe("ciento veinte pesos 50/100 M.N.");
    expect(amountInWords(amount(1), "MXN", "es", "invoice")).toBe("un peso 00/100 M.N.");
    expect(amountInWords(amount(1_000_000), "MXN", "es", "invoice")).toBe("un millón de pesos 00/100 M.N.");
  });

  it("names each currency's cents", () => {
    expect(amountInWords(amount(10, 5), "UYU", "es", "text")).toBe("diez pesos con cinco centésimos");
    expect(amountInWords(amount(10, 5), "PAB", "es", "text")).toBe("diez balboas con cinco centésimos");
    expect(amountInWords(amount(2, 30), "VES", "es", "text")).toBe("dos bolívares con treinta céntimos");
    expect(amountInWords(amount(5, 25), "EUR", "es", "text")).toBe("cinco euros con veinticinco céntimos");
    expect(amountInWords(amount(31), "HNL", "es", "text")).toBe("treinta y un lempiras");
  });

  it("leaves out cents for currencies without them", () => {
    expect(amountInWords(amount(120_000), "CLP", "es", "invoice")).toBe("ciento veinte mil pesos");
    expect(amountInWords(amount(1), "PYG", "es", "text")).toBe("un guaraní");
  });

  it("writes a number with no currency, cents as hundredths", () => {
    expect(amountInWords(amount(120, 50), "none", "es", "invoice")).toBe("ciento veinte con 50/100");
    expect(amountInWords(amount(120, 50), "none", "es", "text")).toBe("ciento veinte con cincuenta centésimos");
    expect(amountInWords(amount(21), "none", "es", "text")).toBe("veintiuno");
    expect(amountInWords(amount(0, 1), "none", "es", "text")).toBe("un centésimo");
  });
});

describe("amounts in Portuguese", () => {
  it("writes reais and centavos with e", () => {
    expect(amountInWords(amount(120, 50), "BRL", "pt", "text")).toBe("cento e vinte reais e cinquenta centavos");
    expect(amountInWords(amount(1, 1), "BRL", "pt", "text")).toBe("um real e um centavo");
    expect(amountInWords(amount(0), "BRL", "pt", "text")).toBe("zero reais");
    expect(amountInWords(amount(1_000_000), "BRL", "pt", "text")).toBe("um milhão de reais");
    expect(amountInWords(amount(1_500_000), "BRL", "pt", "text")).toBe("um milhão e quinhentos mil reais");
    expect(amountInWords(amount(1100), "BRL", "pt", "text")).toBe("mil e cem reais");
  });

  it("agrees with feminine currencies and has no invoice style", () => {
    expect(amountInWords(amount(2, 2), "GBP", "pt", "text")).toBe("duas libras e dois pence");
    expect(amountInWords(amount(1, 1), "GBP", "pt", "text")).toBe("uma libra e um pêni");
    expect(amountInWords(amount(120, 50), "BRL", "pt", "invoice")).toBe("cento e vinte reais e cinquenta centavos");
    expect(stylesFor("pt")).toEqual(["text"]);
    expect(stylesFor("es")).toEqual(["invoice", "text"]);
  });

  it("writes a number with no currency", () => {
    expect(amountInWords(amount(120, 50), "none", "pt", "text")).toBe("cento e vinte e cinquenta centésimos");
  });
});

describe("amounts in English", () => {
  it("writes the check line and the plain text", () => {
    expect(amountInWords(amount(120, 50), "USD", "en", "invoice")).toBe("one hundred twenty and 50/100 dollars");
    expect(amountInWords(amount(120, 50), "USD", "en", "text")).toBe("one hundred twenty dollars and fifty cents");
    expect(amountInWords(amount(1, 1), "USD", "en", "text")).toBe("one dollar and one cent");
    expect(amountInWords(amount(1_000_000), "USD", "en", "text")).toBe("one million dollars");
    expect(amountInWords(amount(2, 1), "GBP", "en", "text")).toBe("two pounds and one penny");
    expect(amountInWords(amount(120, 50), "BRL", "en", "text")).toBe("one hundred twenty reais and fifty centavos");
    expect(amountInWords(amount(120, 50), "none", "en", "invoice")).toBe("one hundred twenty and 50/100");
    expect(amountInWords(amount(0, 50), "none", "en", "text")).toBe("fifty hundredths");
  });
});

describe("capitals", () => {
  it("keeps accents in capitals", () => {
    expect(upper("dieciséis con 00/100 dólares", "es")).toBe("DIECISÉIS CON 00/100 DÓLARES");
    expect(upper("um milhão de reais", "pt")).toBe("UM MILHÃO DE REAIS");
  });
});

describe("reading amounts", () => {
  it("reads both ways of writing decimals", () => {
    expect(readAmount("1.234,56", "es-419")).toEqual({ kind: "amount", amount: amount(1234, 56) });
    expect(readAmount("1,234.56", "es-419")).toEqual({ kind: "amount", amount: amount(1234, 56) });
    expect(readAmount("1,234.56", "pt-BR")).toEqual({ kind: "amount", amount: amount(1234, 56) });
    expect(readAmount("1 234,5", "es-AR")).toEqual({ kind: "amount", amount: amount(1234, 50) });
    expect(readAmount("1,234", "es-419")).toEqual({ kind: "amount", amount: amount(1234) });
    expect(readAmount("1.234", "es-AR")).toEqual({ kind: "amount", amount: amount(1234) });
  });

  it("ignores currency symbols and names around the number", () => {
    expect(readAmount("S/ 120.50", "es-419")).toEqual({ kind: "amount", amount: amount(120, 50) });
    expect(readAmount("S/. 1,250.50", "es-419")).toEqual({ kind: "amount", amount: amount(1250, 50) });
    expect(readAmount("R$ 1.250,50", "pt-BR")).toEqual({ kind: "amount", amount: amount(1250, 50) });
    expect(readAmount("US$1,000", "en-US")).toEqual({ kind: "amount", amount: amount(1000) });
    expect(readAmount("120,50 soles", "es-419")).toEqual({ kind: "amount", amount: amount(120, 50) });
    expect(readAmount("1500 M.N.", "es-MX")).toEqual({ kind: "amount", amount: amount(1500) });
  });

  it("rounds to cents, half up, without floating point slips", () => {
    expect(readAmount("2.675", "en-US")).toEqual({ kind: "amount", amount: amount(2, 68) });
    expect(readAmount("0.005", "en-US")).toEqual({ kind: "amount", amount: amount(0, 1) });
    expect(readAmount("9.999", "en-US")).toEqual({ kind: "amount", amount: amount(10) });
    expect(readAmount("1.234,6", "es-419", "CLP")).toEqual({ kind: "amount", amount: amount(1235) });
  });

  it("covers up to 999,999,999,999.99", () => {
    expect(readAmount("999999999999.99", "en-US")).toEqual({ kind: "amount", amount: amount(999_999_999_999, 99) });
    expect(readAmount("999.999.999.999,99", "es-AR")).toEqual({ kind: "amount", amount: amount(999_999_999_999, 99) });
    expect(readAmount("999999999999.999", "en-US")).toEqual({ kind: "problem", problem: "range" });
    expect(readAmount("1.000.000.000.000", "es-AR")).toEqual({ kind: "problem", problem: "range" });
  });

  it("says what is wrong", () => {
    expect(readAmount("  ", "es-419")).toEqual({ kind: "empty" });
    expect(readAmount("abc", "es-419")).toEqual({ kind: "problem", problem: "number" });
    expect(readAmount("12a3", "es-419")).toEqual({ kind: "problem", problem: "number" });
    expect(readAmount("-5", "es-419")).toEqual({ kind: "problem", problem: "negative" });
    expect(readAmount("S/ −5", "es-419")).toEqual({ kind: "problem", problem: "negative" });
  });
});

describe("showing the amount", () => {
  it("formats with the currency symbol and the locale", () => {
    expect(formatAmount(amount(1250, 50), "PEN", "es-419")).toBe("S/ 1,250.50");
    expect(formatAmount(amount(1250, 50), "BRL", "pt-BR")).toBe("R$ 1.250,50");
    expect(formatAmount(amount(1235), "CLP", "es-CL")).toBe("$ 1.235");
    expect(formatAmount(amount(7), "none", "en-US")).toBe("7.00");
  });
});

describe("default currency", () => {
  it("follows the browser's region, then the page language", () => {
    expect(currencyFromLanguages(["es-MX", "es"], "es")).toBe("MXN");
    expect(currencyFromLanguages(["es-419", "es-AR"], "es")).toBe("ARS");
    expect(currencyFromLanguages(["es-EC"], "es")).toBe("USD");
    expect(currencyFromLanguages(["es"], "es")).toBe("PEN");
    expect(currencyFromLanguages(["pt"], "pt")).toBe("BRL");
    expect(currencyFromLanguages(["en"], "en")).toBe("USD");
  });
});
