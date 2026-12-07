const a = 6378137;
const f = 1 / 298.257223563;
const b = a * (1 - f);
const e2 = f * (2 - f);
const e = Math.sqrt(e2);
const radians = Math.PI / 180;

function authalicQ(sinPhi: number) {
  const es = e * sinPhi;
  return (1 - e2) * (sinPhi / (1 - es * es) - Math.log((1 - es) / (1 + es)) / (2 * e));
}

const qPole = authalicQ(1);
const authalicRadiusSquared = (a * a * qPole) / 2;
const meanRadius = (2 * a + b) / 3;

export const earthSurfaceM2 = 4 * Math.PI * authalicRadiusSquared;

function normalizeLon(lon: number) {
  const reduced = ((lon % 360) + 540) % 360 - 180;
  return reduced === -180 ? 180 : reduced;
}

function lonDifference(from: number, to: number) {
  return normalizeLon(to - from);
}

function vincenty(lon1: number, lat1: number, lon2: number, lat2: number) {
  const L = lonDifference(lon1, lon2) * radians;
  const U1 = Math.atan((1 - f) * Math.tan(lat1 * radians));
  const U2 = Math.atan((1 - f) * Math.tan(lat2 * radians));
  const sinU1 = Math.sin(U1);
  const cosU1 = Math.cos(U1);
  const sinU2 = Math.sin(U2);
  const cosU2 = Math.cos(U2);
  let lambda = L;
  let sinSigma = 0;
  let cosSigma = 0;
  let sigma = 0;
  let cosSqAlpha = 0;
  let cos2SigmaM = 0;
  for (let iteration = 0; iteration < 200; iteration += 1) {
    const sinLambda = Math.sin(lambda);
    const cosLambda = Math.cos(lambda);
    sinSigma = Math.hypot(cosU2 * sinLambda, cosU1 * sinU2 - sinU1 * cosU2 * cosLambda);
    if (sinSigma === 0) return 0;
    cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLambda;
    sigma = Math.atan2(sinSigma, cosSigma);
    const sinAlpha = (cosU1 * cosU2 * sinLambda) / sinSigma;
    cosSqAlpha = 1 - sinAlpha * sinAlpha;
    cos2SigmaM = cosSqAlpha === 0 ? 0 : cosSigma - (2 * sinU1 * sinU2) / cosSqAlpha;
    const C = (f / 16) * cosSqAlpha * (4 + f * (4 - 3 * cosSqAlpha));
    const previous = lambda;
    lambda = L + (1 - C) * f * sinAlpha * (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM)));
    if (Math.abs(lambda) > Math.PI) return null;
    if (Math.abs(lambda - previous) < 1e-12) {
      const uSq = (cosSqAlpha * (a * a - b * b)) / (b * b);
      const A = 1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
      const B = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
      const deltaSigma =
        B *
        sinSigma *
        (cos2SigmaM +
          (B / 4) *
            (cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM) - (B / 6) * cos2SigmaM * (-3 + 4 * sinSigma * sinSigma) * (-3 + 4 * cos2SigmaM * cos2SigmaM)));
      return b * A * (sigma - deltaSigma);
    }
  }
  return null;
}

function greatCircle(lon1: number, lat1: number, lon2: number, lat2: number) {
  const dLat = (lat2 - lat1) * radians;
  const dLon = lonDifference(lon1, lon2) * radians;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * radians) * Math.cos(lat2 * radians) * Math.sin(dLon / 2) ** 2;
  return 2 * meanRadius * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function distanceM(lon1: number, lat1: number, lon2: number, lat2: number) {
  const dLon = lonDifference(lon1, lon2);
  if (Math.abs(lat2 - lat1) < 0.01 && Math.abs(dLon) < 0.01 && Math.abs(lat1) < 89) {
    const phi = ((lat1 + lat2) / 2) * radians;
    const sinPhi = Math.sin(phi);
    const w = 1 - e2 * sinPhi * sinPhi;
    const north = ((a * (1 - e2)) / (w * Math.sqrt(w))) * (lat2 - lat1) * radians;
    const east = (a / Math.sqrt(w)) * Math.cos(phi) * dLon * radians;
    return Math.hypot(north, east);
  }
  return vincenty(lon1, lat1, lon2, lat2) ?? greatCircle(lon1, lat1, lon2, lat2);
}

export function pathLengthM(positions: readonly (readonly number[])[]) {
  let total = 0;
  for (let index = 1; index < positions.length; index += 1) {
    const from = positions[index - 1];
    const to = positions[index];
    total += distanceM(from[0], from[1], to[0], to[1]);
  }
  return total;
}

function transit(lon1: number, lon2: number) {
  const from = normalizeLon(lon1);
  const to = normalizeLon(lon2);
  const delta = lonDifference(from, to);
  if (delta > 0 && ((from < 0 && to >= 0) || (from > 0 && to === 0))) return 1;
  if (delta < 0 && from >= 0 && to < 0) return -1;
  return 0;
}

export function ringAreaM2(ring: readonly (readonly number[])[]) {
  const count = ring.length;
  if (count < 3) return 0;
  const halves = new Float64Array(count);
  for (let index = 0; index < count; index += 1) {
    const ratio = Math.max(-1, Math.min(1, authalicQ(Math.sin(ring[index][1] * radians)) / qPole));
    halves[index] = Math.tan(Math.asin(ratio) / 2);
  }
  let excess = 0;
  let crossings = 0;
  for (let index = 0; index < count; index += 1) {
    const next = (index + 1) % count;
    const dLon = lonDifference(ring[index][0], ring[next][0]) * radians;
    excess += 2 * Math.atan2(Math.tan(dLon / 2) * (halves[index] + halves[next]), 1 + halves[index] * halves[next]);
    crossings += transit(ring[index][0], ring[next][0]);
  }
  if (crossings % 2 !== 0) excess += (excess < 0 ? 1 : -1) * 2 * Math.PI;
  if (excess > 2 * Math.PI) excess -= 4 * Math.PI;
  else if (excess <= -2 * Math.PI) excess += 4 * Math.PI;
  return Math.abs(excess) * authalicRadiusSquared;
}

export function polygonAreaM2(rings: readonly (readonly (readonly number[])[])[]) {
  if (rings.length === 0) return 0;
  let area = ringAreaM2(rings[0]);
  for (let index = 1; index < rings.length; index += 1) area -= ringAreaM2(rings[index]);
  return Math.max(0, area);
}
