const sbox = new Uint8Array(256);
const t0 = new Uint32Array(256);
const t1 = new Uint32Array(256);
const t2 = new Uint32Array(256);
const t3 = new Uint32Array(256);

function xtime(value: number) {
  return ((value << 1) ^ (value & 0x80 ? 0x1b : 0)) & 0xff;
}

function buildTables() {
  const exp = new Uint8Array(256);
  const log = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    exp[i] = x;
    log[x] = i;
    x ^= xtime(x);
  }
  for (let a = 0; a < 256; a += 1) {
    const inverse = a === 0 ? 0 : exp[(255 - log[a]) % 255];
    let s = inverse;
    let rotated = inverse;
    for (let k = 0; k < 4; k += 1) {
      rotated = ((rotated << 1) | (rotated >>> 7)) & 0xff;
      s ^= rotated;
    }
    s ^= 0x63;
    sbox[a] = s;
    const double = xtime(s);
    const word = ((double << 24) | (s << 16) | (s << 8) | (double ^ s)) >>> 0;
    t0[a] = word;
    t1[a] = ((word >>> 8) | (word << 24)) >>> 0;
    t2[a] = ((word >>> 16) | (word << 16)) >>> 0;
    t3[a] = ((word >>> 24) | (word << 8)) >>> 0;
  }
}

buildTables();

function subWord(word: number) {
  return ((sbox[word >>> 24] << 24) | (sbox[(word >>> 16) & 0xff] << 16) | (sbox[(word >>> 8) & 0xff] << 8) | sbox[word & 0xff]) >>> 0;
}

function readWord(bytes: Uint8Array, offset: number) {
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
}

function writeWord(bytes: Uint8Array, offset: number, word: number) {
  bytes[offset] = word >>> 24;
  bytes[offset + 1] = word >>> 16;
  bytes[offset + 2] = word >>> 8;
  bytes[offset + 3] = word;
}

function lastRound(a: number, b: number, c: number, d: number) {
  return (sbox[a >>> 24] << 24) | (sbox[(b >>> 16) & 0xff] << 16) | (sbox[(c >>> 8) & 0xff] << 8) | sbox[d & 0xff];
}

export function expandKey(key: Uint8Array) {
  const words = key.length / 4;
  if (words !== 4 && words !== 6 && words !== 8) throw new RangeError("AES keys are 16, 24 or 32 bytes");
  const schedule = new Uint32Array(4 * (words + 7));
  for (let i = 0; i < words; i += 1) schedule[i] = readWord(key, i * 4);
  let rcon = 1;
  for (let i = words; i < schedule.length; i += 1) {
    let temp = schedule[i - 1];
    if (i % words === 0) {
      temp = subWord(((temp << 8) | (temp >>> 24)) >>> 0) ^ (rcon << 24);
      rcon = xtime(rcon);
    } else if (words > 6 && i % words === 4) {
      temp = subWord(temp);
    }
    schedule[i] = schedule[i - words] ^ temp;
  }
  return schedule;
}

export function encryptBlock(schedule: Uint32Array, input: Uint8Array, output: Uint8Array) {
  const rounds = schedule.length / 4 - 1;
  let s0 = readWord(input, 0) ^ schedule[0];
  let s1 = readWord(input, 4) ^ schedule[1];
  let s2 = readWord(input, 8) ^ schedule[2];
  let s3 = readWord(input, 12) ^ schedule[3];
  let k = 4;
  for (let round = 1; round < rounds; round += 1) {
    const n0 = t0[s0 >>> 24] ^ t1[(s1 >>> 16) & 0xff] ^ t2[(s2 >>> 8) & 0xff] ^ t3[s3 & 0xff] ^ schedule[k];
    const n1 = t0[s1 >>> 24] ^ t1[(s2 >>> 16) & 0xff] ^ t2[(s3 >>> 8) & 0xff] ^ t3[s0 & 0xff] ^ schedule[k + 1];
    const n2 = t0[s2 >>> 24] ^ t1[(s3 >>> 16) & 0xff] ^ t2[(s0 >>> 8) & 0xff] ^ t3[s1 & 0xff] ^ schedule[k + 2];
    const n3 = t0[s3 >>> 24] ^ t1[(s0 >>> 16) & 0xff] ^ t2[(s1 >>> 8) & 0xff] ^ t3[s2 & 0xff] ^ schedule[k + 3];
    s0 = n0;
    s1 = n1;
    s2 = n2;
    s3 = n3;
    k += 4;
  }
  writeWord(output, 0, lastRound(s0, s1, s2, s3) ^ schedule[k]);
  writeWord(output, 4, lastRound(s1, s2, s3, s0) ^ schedule[k + 1]);
  writeWord(output, 8, lastRound(s2, s3, s0, s1) ^ schedule[k + 2]);
  writeWord(output, 12, lastRound(s3, s0, s1, s2) ^ schedule[k + 3]);
}

export function littleEndianCtr(key: Uint8Array, data: Uint8Array) {
  const schedule = expandKey(key);
  const output = new Uint8Array(data.length);
  const counter = new Uint8Array(16);
  const stream = new Uint8Array(16);
  for (let offset = 0; offset < data.length; offset += 16) {
    for (let i = 0; i < 16; i += 1) {
      counter[i] += 1;
      if (counter[i] !== 0) break;
    }
    encryptBlock(schedule, counter, stream);
    const end = Math.min(16, data.length - offset);
    for (let i = 0; i < end; i += 1) output[offset + i] = data[offset + i] ^ stream[i];
  }
  return output;
}
