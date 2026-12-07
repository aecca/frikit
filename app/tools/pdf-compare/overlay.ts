export type Pixels = { data: Uint8ClampedArray; width: number; height: number };

export type Tint = readonly [number, number, number];

export type Tints = { onlyA: Tint; onlyB: Tint; both: Tint };

const visible = 0.3;

function inkAt(pixels: Pixels | null, x: number, y: number) {
  if (!pixels || x >= pixels.width || y >= pixels.height) return 0;
  const at = (y * pixels.width + x) * 4;
  const { data } = pixels;
  const light = (0.2126 * data[at] + 0.7152 * data[at + 1] + 0.0722 * data[at + 2]) / 255;
  return (data[at + 3] / 255) * (1 - light);
}

export function blend(a: Pixels | null, b: Pixels | null, tints: Tints) {
  const width = Math.max(a?.width ?? 0, b?.width ?? 0);
  const height = Math.max(a?.height ?? 0, b?.height ?? 0);
  const data = new Uint8ClampedArray(width * height * 4);
  let differing = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const inkA = inkAt(a, x, y);
      const inkB = inkAt(b, x, y);
      const both = Math.min(inkA, inkB);
      const tint = inkA > inkB ? tints.onlyA : tints.onlyB;
      const extra = Math.abs(inkA - inkB);
      if (extra > visible) differing++;
      const at = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const shared = 255 + (tints.both[channel] - 255) * both;
        data[at + channel] = shared + (tint[channel] - shared) * extra;
      }
      data[at + 3] = 255;
    }
  }
  return { pixels: { data, width, height }, differing };
}
