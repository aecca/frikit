import { describe, expect, it } from "vitest";
import { calculateFee, feeFromGross, feeFromNet } from "./logic";

describe("feeFromGross", () => {
  it("keeps 8 % only above S/ 1,500", () => {
    expect(feeFromGross(1500, false)).toEqual({ gross: 1500, retention: 0, net: 1500 });
    expect(feeFromGross(1500.01, false)).toEqual({ gross: 1500.01, retention: 120, net: 1380.01 });
    expect(feeFromGross(2500, false)).toEqual({ gross: 2500, retention: 200, net: 2300 });
  });

  it("keeps nothing with a suspension", () => {
    expect(feeFromGross(5000, true)).toEqual({ gross: 5000, retention: 0, net: 5000 });
  });
});

describe("feeFromNet", () => {
  it("finds the receipt that leaves exactly the net amount", () => {
    expect(feeFromNet(2000, false)).toEqual({ gross: 2173.91, retention: 173.91, net: 2000 });
    expect(feeFromNet(1450, false)).toEqual({ gross: 1450, retention: 0, net: 1450 });
    expect(feeFromNet(3000, true)).toEqual({ gross: 3000, retention: 0, net: 3000 });
  });

  it("hits every cent from S/ 1,500.01 to S/ 3,000", () => {
    for (let hundredths = 150_001; hundredths <= 300_000; hundredths += 1) {
      const net = hundredths / 100;
      const fee = feeFromNet(net, false);
      expect(fee.net).toBe(net);
      expect(feeFromGross(fee.gross - 0.01, false).net).toBeLessThan(net);
    }
  });
});

describe("calculateFee", () => {
  it("follows the chosen direction", () => {
    expect(calculateFee(2500, "gross", false).net).toBe(2300);
    expect(calculateFee(2300, "net", false).gross).toBe(2500);
  });
});
