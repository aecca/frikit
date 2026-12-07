export type Family = "sans" | "serif" | "mono";

export type Substitute = { family: Family; scale: number; line: number };

const known: [RegExp, Substitute][] = [
  [/^calibri/, { family: "sans", scale: 0.9, line: 1.22 }],
  [/^aptos/, { family: "sans", scale: 0.97, line: 1.2 }],
  [/^arial narrow/, { family: "sans", scale: 0.82, line: 1.15 }],
  [/^arial black/, { family: "sans", scale: 1.22, line: 1.41 }],
  [/^(arial|helvetica|liberation sans|nimbus sans|arimo)/, { family: "sans", scale: 1, line: 1.15 }],
  [/^verdana/, { family: "sans", scale: 1.13, line: 1.22 }],
  [/^tahoma/, { family: "sans", scale: 0.99, line: 1.21 }],
  [/^trebuchet/, { family: "sans", scale: 1.01, line: 1.16 }],
  [/^segoe/, { family: "sans", scale: 0.98, line: 1.33 }],
  [/^century gothic/, { family: "sans", scale: 1.1, line: 1.23 }],
  [/^gill sans/, { family: "sans", scale: 0.91, line: 1.15 }],
  [/^futura/, { family: "sans", scale: 1.02, line: 1.3 }],
  [/^franklin gothic/, { family: "sans", scale: 0.92, line: 1.13 }],
  [/^(candara|corbel)/, { family: "sans", scale: 0.93, line: 1.22 }],
  [/^open sans/, { family: "sans", scale: 1.04, line: 1.36 }],
  [/^roboto/, { family: "sans", scale: 0.98, line: 1.17 }],
  [/^lato/, { family: "sans", scale: 0.95, line: 1.2 }],
  [/^montserrat/, { family: "sans", scale: 1.12, line: 1.22 }],
  [/^poppins/, { family: "sans", scale: 1.1, line: 1.5 }],
  [/^(times|liberation serif|nimbus roman|tinos)/, { family: "serif", scale: 1, line: 1.15 }],
  [/^cambria/, { family: "serif", scale: 1.1, line: 1.17 }],
  [/^georgia/, { family: "serif", scale: 1.1, line: 1.14 }],
  [/^(book antiqua|palatino)/, { family: "serif", scale: 1.1, line: 1.17 }],
  [/^garamond/, { family: "serif", scale: 0.93, line: 1.12 }],
  [/^baskerville/, { family: "serif", scale: 1, line: 1.14 }],
  [/^constantia/, { family: "serif", scale: 1.05, line: 1.22 }],
  [/^bookman/, { family: "serif", scale: 1.17, line: 1.17 }],
  [/^century/, { family: "serif", scale: 1.12, line: 1.2 }],
  [/^(courier|liberation mono|nimbus mono|cousine)/, { family: "mono", scale: 1, line: 1.13 }],
  [/^consolas/, { family: "mono", scale: 0.92, line: 1.17 }],
];

const faithful = /^(arial(?! narrow| black)|helvetica|liberation (sans|serif|mono)|nimbus (sans|roman|mono)|arimo|tinos|cousine|times|courier|symbol|wingdings|webdings|zapf)/;

export function replaced(name: string) {
  return !faithful.test(name.trim().toLowerCase());
}

export function substitute(name: string): Substitute {
  const key = name.trim().toLowerCase();
  for (const [pattern, found] of known) if (pattern.test(key)) return found;
  if (/mono|code|consol|typewriter|courier/.test(key)) return { family: "mono", scale: 1, line: 1.15 };
  if (/serif/.test(key) && !/sans/.test(key)) return { family: "serif", scale: 1, line: 1.15 };
  if (/roman|times|garamond|antiqua|caslon|bodoni|didot|minion|merriweather|playfair|lora|crimson|slab|book|georgia|cambria|palatino/.test(key)) return { family: "serif", scale: 1, line: 1.15 };
  return { family: "sans", scale: 1, line: 1.15 };
}
