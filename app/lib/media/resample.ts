export const sourceRate = 48000;
export const speechRate = 16000;

const factor = sourceRate / speechRate;

function lowPass(length: number, cutoff: number) {
  const taps = new Float32Array(length);
  const middle = (length - 1) / 2;
  let sum = 0;
  for (let index = 0; index < length; index += 1) {
    const offset = index - middle;
    const sinc = offset === 0 ? 2 * cutoff : Math.sin(2 * Math.PI * cutoff * offset) / (Math.PI * offset);
    const phase = (2 * Math.PI * index) / (length - 1);
    const window = 0.42 - 0.5 * Math.cos(phase) + 0.08 * Math.cos(2 * phase);
    taps[index] = sinc * window;
    sum += taps[index];
  }
  for (let index = 0; index < length; index += 1) taps[index] /= sum;
  return taps;
}

const filter = lowPass(97, 7600 / sourceRate);
export const filterReach = (filter.length - 1) / 2;

export function decimate(input: Float32Array, start: number, count: number) {
  const output = new Float32Array(Math.max(0, Math.floor(count / factor)));
  for (let index = 0; index < output.length; index += 1) {
    const center = start + index * factor;
    let sum = 0;
    for (let tap = 0; tap < filter.length; tap += 1) {
      const position = center - filterReach + tap;
      if (position >= 0 && position < input.length) sum += input[position] * filter[tap];
    }
    output[index] = sum;
  }
  return output;
}

export function interpolate(input: Float32Array, start: number, count: number) {
  const output = new Float32Array(Math.max(0, count) * factor);
  for (let index = 0; index < output.length; index += 1) {
    const center = start * factor + index;
    let sum = 0;
    for (let tap = (((filterReach - center) % factor) + factor) % factor; tap < filter.length; tap += factor) {
      const position = (center - filterReach + tap) / factor;
      if (position >= 0 && position < input.length) sum += input[position] * filter[tap];
    }
    output[index] = sum * factor;
  }
  return output;
}
