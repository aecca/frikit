export type WavLayout = { sampleRate: number; channels: number; bitsPerSample: number; dataStart: number; frames: number };

function tag(bytes: Uint8Array, offset: number) {
  return String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
}

export function readWavLayout(head: Uint8Array, fileSize: number): WavLayout | null {
  if (head.length < 12 || tag(head, 0) !== "RIFF" || tag(head, 8) !== "WAVE") return null;
  const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
  let format: Omit<WavLayout, "dataStart" | "frames"> | null = null;
  let offset = 12;
  while (offset + 8 <= head.length) {
    const id = tag(head, offset);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (id === "fmt " && body + 16 <= head.length) {
      format = {
        channels: view.getUint16(body + 2, true),
        sampleRate: view.getUint32(body + 4, true),
        bitsPerSample: view.getUint16(body + 14, true),
      };
    }
    if (id === "data") {
      if (!format || format.channels < 1 || format.bitsPerSample !== 16) return null;
      const available = Math.max(0, fileSize - body);
      const bytes = size === 0 || size === 0xffffffff ? available : Math.min(size, available);
      return { ...format, dataStart: body, frames: Math.floor(bytes / (2 * format.channels)) };
    }
    offset = body + size + (size % 2);
  }
  return null;
}

export function wavFile(chunks: Int16Array<ArrayBuffer>[], sampleRate: number) {
  const length = chunks.reduce((total, chunk) => total + chunk.byteLength, 0);
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const write = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1) view.setUint8(offset + index, text.charCodeAt(index));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + length, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, length, true);
  return new Blob([header, ...chunks], { type: "audio/wav" });
}

export function toFloat(samples: Int16Array) {
  const result = new Float32Array(samples.length);
  for (let index = 0; index < samples.length; index += 1) result[index] = samples[index] / 32768;
  return result;
}

export function toInt16(samples: Float32Array) {
  const result = new Int16Array(samples.length);
  for (let index = 0; index < samples.length; index += 1) result[index] = Math.round(Math.max(-1, Math.min(1, samples[index])) * 32767);
  return result;
}
