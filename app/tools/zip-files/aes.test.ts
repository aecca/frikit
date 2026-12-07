import { describe, expect, it } from "vitest";
import { encryptBlock, expandKey, littleEndianCtr } from "./aes";

const hex = (text: string) => Uint8Array.from(text.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

function encrypt(key: Uint8Array, block: Uint8Array) {
  const output = new Uint8Array(16);
  encryptBlock(expandKey(key), block, output);
  return output;
}

function counter(value: number) {
  const block = new Uint8Array(16);
  block[0] = value & 0xff;
  block[1] = value >>> 8;
  return block;
}

describe("aes", () => {
  it("matches the FIPS-197 examples for 128, 192 and 256-bit keys", () => {
    const plain = hex("00112233445566778899aabbccddeeff");
    expect(toHex(encrypt(hex("000102030405060708090a0b0c0d0e0f"), plain))).toBe("69c4e0d86a7b0430d8cdb78070b4c55a");
    expect(toHex(encrypt(hex("000102030405060708090a0b0c0d0e0f1011121314151617"), plain))).toBe("dda97ca4864cdfe06eaf70a0ec0d7191");
    expect(toHex(encrypt(hex("000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"), plain))).toBe(
      "8ea2b7ca516745bfeafc49904b496089",
    );
  });

  it("agrees with WebCrypto on random keys and blocks", async () => {
    for (const length of [16, 24, 32]) {
      for (let round = 0; round < 25; round += 1) {
        const key = crypto.getRandomValues(new Uint8Array(length));
        const block = crypto.getRandomValues(new Uint8Array(16));
        const handle = await crypto.subtle.importKey("raw", key, "AES-CBC", false, ["encrypt"]);
        const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv: new Uint8Array(16) }, handle, block));
        expect(toHex(encrypt(key, block))).toBe(toHex(sealed.subarray(0, 16)));
      }
    }
  });

  it("refuses keys of the wrong size", () => {
    expect(() => expandKey(new Uint8Array(20))).toThrow(RangeError);
  });

  it("counts blocks little-endian from one, as WinZip does", () => {
    const key = hex("000102030405060708090a0b0c0d0e0f");
    const stream = littleEndianCtr(key, new Uint8Array(16 * 258 + 5));
    expect(toHex(stream.subarray(0, 16))).toBe(toHex(encrypt(key, counter(1))));
    expect(toHex(stream.subarray(16 * 255, 16 * 256))).toBe(toHex(encrypt(key, counter(256))));
    expect(toHex(stream.subarray(16 * 258))).toBe(toHex(encrypt(key, counter(259)).subarray(0, 5)));
    const data = crypto.getRandomValues(new Uint8Array(1000));
    expect(littleEndianCtr(key, littleEndianCtr(key, data))).toEqual(data);
  });
});
