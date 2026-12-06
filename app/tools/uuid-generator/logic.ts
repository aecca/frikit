export const versions = ["v4", "v7"] as const;

export type UuidVersion = (typeof versions)[number];

export type UuidFormat = { uppercase: boolean; hyphens: boolean };

export type RandomBytes = (length: number) => Uint8Array;

export const countRange = { min: 1, max: 1000 };

const secureBytes: RandomBytes = (length) => crypto.getRandomValues(new Uint8Array(length));

function toText(bytes: Uint8Array) {
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function uuidV4(random: RandomBytes = secureBytes) {
  const bytes = random(16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return toText(bytes);
}

export function createUuidV7(now: () => number = Date.now, random: RandomBytes = secureBytes) {
  let tick = -Infinity;
  let counter = 0;

  function seed() {
    const [high, low] = random(2);
    return ((high & 0x07) << 8) | low;
  }

  return () => {
    const time = Math.floor(now());
    if (time > tick) {
      tick = time;
      counter = seed();
    } else if (counter < 0xfff) {
      counter += 1;
    } else {
      tick += 1;
      counter = seed();
    }
    const bytes = random(16);
    let rest = tick;
    for (let index = 5; index >= 0; index--) {
      bytes[index] = rest % 256;
      rest = Math.floor(rest / 256);
    }
    bytes[6] = 0x70 | (counter >> 8);
    bytes[7] = counter & 0xff;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    return toText(bytes);
  };
}

export const uuidV7 = createUuidV7();

export function generateUuids(version: UuidVersion, count: number) {
  return Array.from({ length: count }, () => (version === "v4" ? uuidV4() : uuidV7()));
}

export function formatUuid(uuid: string, { uppercase, hyphens }: UuidFormat) {
  const text = hyphens ? uuid : uuid.replaceAll("-", "");
  return uppercase ? text.toUpperCase() : text;
}

export function isCount(value: number | null): value is number {
  return value !== null && Number.isInteger(value) && value >= countRange.min && value <= countRange.max;
}

export function uuidFile(uuids: readonly string[]) {
  return new Blob([`${uuids.join("\n")}\n`], { type: "text/plain" });
}

export function fileName(version: UuidVersion) {
  return `uuid-${version}.txt`;
}
