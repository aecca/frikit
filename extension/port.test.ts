import { describe, expect, it } from "vitest";
import { decodeBase64, encodeBytes } from "~/lib/base64";
import { chunkSize, gather } from "./port";

describe("moving a file in pieces", () => {
  it("joins the pieces in order, also across batches", async () => {
    const bytes = gather(4);
    for (const piece of [[1, 2], [3, 4, 5], [6], [7, 8, 9, 10, 11]]) bytes.add(new Uint8Array(piece));
    expect(bytes.size()).toBe(11);
    const file = bytes.file("datos.bin", "application/octet-stream");
    expect(file.name).toBe("datos.bin");
    expect(file.type).toBe("application/octet-stream");
    expect([...new Uint8Array(await file.arrayBuffer())]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it("round-trips a whole piece through base64", () => {
    const piece = new Uint8Array(chunkSize);
    for (let index = 0; index < piece.length; index += 1) piece[index] = (index * 31) % 256;
    const decoded = decodeBase64(encodeBytes(piece, "standard"));
    expect(decoded.ok && decoded.bytes.length).toBe(chunkSize);
    expect(decoded.ok && decoded.bytes.every((value, index) => value === piece[index])).toBe(true);
  });
});
