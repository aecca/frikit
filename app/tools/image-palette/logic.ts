export type Swatch = {
  r: number;
  g: number;
  b: number;
  hex: string;
  rgb: string;
  hsl: string;
  share: number;
};

export function rgbToHex(r: number, g: number, b: number) {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function rgbToHsl(r: number, g: number, b: number) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }
  return `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

export function isLightColor(r: number, g: number, b: number) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 158;
}

function distSq(a: [number, number, number], b: [number, number, number]) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

export function extractPalette(rgba: Uint8ClampedArray, count: number): Swatch[] {
  const k = Math.max(2, Math.min(10, Math.round(count)));
  const samples: [number, number, number][] = [];
  const totalPixels = Math.floor(rgba.length / 4);
  const step = Math.max(1, Math.floor(totalPixels / 3200));

  for (let i = 0; i < totalPixels; i += step) {
    const offset = i * 4;
    if (rgba[offset + 3] < 128) continue;
    samples.push([rgba[offset], rgba[offset + 1], rgba[offset + 2]]);
  }
  if (samples.length === 0) return [];

  // Deterministic farthest-point seeding (fast, reproducible k-means++ variant)
  const centroids: [number, number, number][] = [samples[Math.floor(samples.length / 2)]];
  while (centroids.length < k && centroids.length < samples.length) {
    let bestIndex = 0;
    let bestDist = -1;
    for (let i = 0; i < samples.length; i += 1) {
      let minD = Infinity;
      for (const c of centroids) {
        const d = distSq(samples[i], c);
        if (d < minD) minD = d;
      }
      if (minD > bestDist) {
        bestDist = minD;
        bestIndex = i;
      }
    }
    if (bestDist <= 0) break;
    centroids.push([...samples[bestIndex]]);
  }

  const counts = new Int32Array(centroids.length);
  for (let iter = 0; iter < 8; iter += 1) {
    const sums = centroids.map(() => [0, 0, 0]);
    counts.fill(0);
    for (const px of samples) {
      let nearest = 0;
      let minD = Infinity;
      for (let c = 0; c < centroids.length; c += 1) {
        const d = distSq(px, centroids[c]);
        if (d < minD) {
          minD = d;
          nearest = c;
        }
      }
      counts[nearest] += 1;
      sums[nearest][0] += px[0];
      sums[nearest][1] += px[1];
      sums[nearest][2] += px[2];
    }
    for (let c = 0; c < centroids.length; c += 1) {
      if (counts[c] === 0) continue;
      centroids[c] = [sums[c][0] / counts[c], sums[c][1] / counts[c], sums[c][2] / counts[c]];
    }
  }

  const swatches: Swatch[] = [];
  const seen = new Set<string>();
  const ordered = centroids
    .map((rgbTriplet, idx) => ({ rgbTriplet, count: counts[idx] }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count);

  for (const entry of ordered) {
    const r = Math.round(entry.rgbTriplet[0]);
    const g = Math.round(entry.rgbTriplet[1]);
    const b = Math.round(entry.rgbTriplet[2]);
    const hex = rgbToHex(r, g, b);
    if (seen.has(hex)) continue;
    seen.add(hex);
    swatches.push({
      r,
      g,
      b,
      hex,
      rgb: `rgb(${r}, ${g}, ${b})`,
      hsl: rgbToHsl(r, g, b),
      share: entry.count / samples.length,
    });
  }
  return swatches;
}

export function paletteCss(swatches: Swatch[]) {
  return `:root {\n${swatches.map((s, i) => `  --color-${i + 1}: ${s.hex};`).join("\n")}\n}`;
}

export async function renderPaletteCard(swatches: Swatch[]): Promise<Blob> {
  const width = Math.max(800, swatches.length * 160);
  const height = 360;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  const colW = width / Math.max(1, swatches.length);
  swatches.forEach((swatch, i) => {
    const x = i * colW;
    ctx.fillStyle = swatch.hex;
    ctx.fillRect(x, 0, colW + 1, height);
    ctx.fillStyle = isLightColor(swatch.r, swatch.g, swatch.b) ? "#111827" : "#F9FAFB";
    ctx.font = "600 22px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.fillText(swatch.hex, x + colW / 2, height - 36);
  });

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) throw new Error("Encode failed");
  return blob;
}
