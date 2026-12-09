const widths = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

const startC = 105;
const switchToB = 100;
const stop = 106;
const digitInB = 16;

export function code128Values(digits: string) {
  if (!/^\d+$/.test(digits)) throw new Error("Code 128 here takes digits only");
  const values = [startC];
  const even = digits.length - (digits.length % 2);
  for (let index = 0; index < even; index += 2) values.push(Number(digits.slice(index, index + 2)));
  if (even < digits.length) values.push(switchToB, Number(digits[even]) + digitInB);
  const check = values.reduce((sum, value, index) => sum + value * Math.max(index, 1), 0) % 103;
  return [...values, check, stop];
}

export type Bars = { modules: number; bars: [start: number, width: number][] };

export function code128Bars(digits: string): Bars {
  const bars: [number, number][] = [];
  let position = 0;
  for (const value of code128Values(digits)) {
    [...widths[value]].forEach((width, index) => {
      if (index % 2 === 0) bars.push([position, Number(width)]);
      position += Number(width);
    });
  }
  return { modules: position, bars };
}
