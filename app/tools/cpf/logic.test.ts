import { describe, expect, it } from "vitest";
import { checkCpf, cpfCheckDigits } from "./logic";

function statesOf(cpf: string) {
  const result = checkCpf(cpf);
  return result.valid ? result.states : null;
}

describe("checkCpf", () => {
  it("accepts well-formed CPFs and writes them with dots and a dash", () => {
    expect(checkCpf("12345678909")).toEqual({ valid: true, formatted: "123.456.789-09", states: ["PR", "SC"] });
    expect(checkCpf("111.444.777-35")).toEqual({ valid: true, formatted: "111.444.777-35", states: ["RJ", "ES"] });
    expect(checkCpf("012.345.678-90")).toEqual({ valid: true, formatted: "012.345.678-90", states: ["SP"] });
  });

  it("accepts spaces, dots, dashes and slashes around the digits", () => {
    expect(checkCpf(" 123 456 789 09 ").valid).toBe(true);
    expect(checkCpf("123456789-09").valid).toBe(true);
    expect(checkCpf("123.456.789/09").valid).toBe(true);
  });

  it("reads the states of the first registration from the ninth digit", () => {
    expect(statesOf("246.813.570-90")).toEqual(["RS"]);
    expect(statesOf("246.813.571-70")).toEqual(["DF", "GO", "MT", "MS", "TO"]);
    expect(statesOf("246.813.572-51")).toEqual(["PA", "AM", "AC", "AP", "RO", "RR"]);
    expect(statesOf("246.813.573-32")).toEqual(["CE", "MA", "PI"]);
    expect(statesOf("246.813.574-13")).toEqual(["PE", "RN", "PB", "AL"]);
    expect(statesOf("246.813.575-02")).toEqual(["BA", "SE"]);
    expect(statesOf("246.813.576-85")).toEqual(["MG"]);
    expect(statesOf("246.813.577-66")).toEqual(["RJ", "ES"]);
    expect(statesOf("246.813.578-47")).toEqual(["SP"]);
    expect(statesOf("246.813.579-28")).toEqual(["PR", "SC"]);
  });

  it("explains why a CPF is not valid", () => {
    expect(checkCpf("123.456.789-08")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkCpf("123.456.789-19")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkCpf("1234567890")).toEqual({ valid: false, problem: "length" });
    expect(checkCpf("123456789091")).toEqual({ valid: false, problem: "length" });
    expect(checkCpf("123.456.789-0X")).toEqual({ valid: false, problem: "characters" });
    expect(checkCpf("CPF 123.456.789-09")).toEqual({ valid: false, problem: "characters" });
  });

  it("rejects numbers with every digit equal, even though their check digits add up", () => {
    expect(cpfCheckDigits("111111111")).toBe("11");
    for (const digit of "0123456789") {
      expect(checkCpf(digit.repeat(11))).toEqual({ valid: false, problem: "repeated" });
    }
    expect(checkCpf("111.111.111-12")).toEqual({ valid: false, problem: "checkDigit" });
  });

  it("uses 0 as the check digit when the remainder is 0 or 1", () => {
    expect(cpfCheckDigits("123456789")).toBe("09");
    expect(cpfCheckDigits("987654321")).toBe("00");
    expect(checkCpf("987.654.321-00")).toEqual({
      valid: true,
      formatted: "987.654.321-00",
      states: ["DF", "GO", "MT", "MS", "TO"],
    });
  });
});
