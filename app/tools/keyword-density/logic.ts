import type { Lang } from "~/lib/paths";

export type Term = { term: string; forms: string[]; count: number; percent: number };

export type Density = { words: number; unique: number; single: Term[]; pairs: Term[]; triples: Term[] };

export type KeywordStatus = "missing" | "present" | "repeated";

export type KeywordCheck = { count: number; percent: number; status: KeywordStatus };

export type Prepared = { segments: string[][]; words: number };

type Tally = { count: number; forms: Map<string, number> };

export const listSize = 20;

const repeatedShare = 5;
const repeatedLeast = 3;

const wordPattern = /\p{N}+(?:[.,:]\p{N}+)*|[\p{L}\p{M}\p{N}]+(?:[-'’][\p{L}\p{M}\p{N}]+)*/gu;
const boundary = /[.,;:!?¡¿…()[\]{}"«»“”„\n\r—–\-/|•·]/;

const stopWords: Record<Lang, Set<string>> = {
  es: new Set(
    (
      "a acá ahí al algo algún alguna algunas alguno algunos allá allí ambas ambos ante antes aquel aquella aquellas aquello aquellos aquí así aun aún " +
      "aunque cada como cómo con contra cual cuál cuales cuáles cualquier cuando cuándo cuanta cuánta cuantas cuántas cuanto cuánto cuantos cuántos " +
      "cuya cuyas cuyo cuyos de del desde donde dónde durante e el él ella ellas ello ellos en entre era erais éramos eran eras eres es esa esas ese " +
      "eso esos esta está estaba estabais estábamos estaban estabas estad estamos estáis están estando estar estará estarán estarás estaré estaréis " +
      "estaremos estaría estaríais estaríamos estarían estarías estas estás este esté estéis estemos estén estés esto estos estoy estuve estuviera " +
      "estuvierais estuviéramos estuvieran estuvieras estuvieron estuviese estuvieseis estuviésemos estuviesen estuvieses estuvimos estuviste " +
      "estuvisteis estuvo fue fuera fuerais fuéramos fueran fueras fueron fuese fueseis fuésemos fuesen fueses fui fuimos fuiste fuisteis ha habéis " +
      "haber había habíais habíamos habían habías habida habidas habido habidos habiendo habrá habrán habrás habré habréis habremos habría habríais " +
      "habríamos habrían habrías hacia han has hasta hay haya hayáis hayamos hayan hayas he hemos hube hubiera hubierais hubiéramos hubieran hubieras " +
      "hubieron hubiese hubieseis hubiésemos hubiesen hubieses hubimos hubiste hubisteis hubo la las le les lo los más mas me mediante mi mí mía mías " +
      "mientras mío míos mis misma mismas mismo mismos mucha muchas mucho muchos muy nada ni ningún ninguna ningunas ninguno ningunos no nos nosotras " +
      "nosotros nuestra nuestras nuestro nuestros nunca o os otra otras otro otros para pero poca pocas poco pocos podemos podía podían podría podrían " +
      "por porque pues puede pueden puedes puedo que qué quien quién quienes quiénes se sea seáis seamos sean seas según ser será serán serás seré " +
      "seréis seremos sería seríais seríamos serían serías si sí siempre sin sino sobre sois solo sólo somos son soy su sus suya suyas suyo suyos " +
      "también tan tanta tantas tanto tantos te tendrá tendrán tendrás tendré tendréis tendremos tendría tendríais tendríamos tendrían tendrías tened " +
      "tenéis tenemos tener tenga tengáis tengamos tengan tengas tengo tenía teníais teníamos tenían tenías tenida tenidas tenido tenidos teniendo ti " +
      "tiene tienen tienes toda todas todo todos tras tu tú tus tuve tuviera tuvierais tuviéramos tuvieran tuvieras tuvieron tuviese tuvieseis " +
      "tuviésemos tuviesen tuvieses tuvimos tuviste tuvisteis tuvo tuya tuyas tuyo tuyos u un una unas uno unos usted ustedes vosotras vosotros " +
      "vuestra vuestras vuestro vuestros y ya yo"
    ).split(" "),
  ),
  pt: new Set(
    (
      "a à ao aos aí ainda ali apenas após aquela aquelas aquele aqueles aqui aquilo as às assim até cá cada com como contra cuja cujas cujo cujos da " +
      "daquela daquelas daquele daqueles daquilo das de dela delas dele deles depois desde dessa dessas desse desses desta destas deste destes disso " +
      "disto do dos durante e é ela elas ele eles em então entre era eram éramos essa essas esse esses esta está estamos estão estar estas estava " +
      "estavam estávamos este esteja estejam estejamos estes esteve estive estivemos estiver estivera estiveram estivéramos estiverem estivermos " +
      "estivesse estivessem estivéssemos estou eu foi fomos for fora foram fôramos forem formos fosse fossem fôssemos fui há haja hajam hajamos hão " +
      "havemos haver hei houve houvemos houver houvera houverá houveram houvéramos houverão houverei houverem houveremos houveria houveriam " +
      "houveríamos houvermos houvesse houvessem houvéssemos isso isto já lá lhe lhes mais mas me mesma mesmas mesmo mesmos meu meus minha minhas " +
      "muita muitas muito muitos na naquela naquelas naquele naqueles naquilo não nas nem nessa nessas nesse nesses nesta nestas neste nestes nisso " +
      "nisto no nos nós nossa nossas nosso nossos num numa numas nuns o onde os ou outra outras outro outros para pela pelas pelo pelos perante pode " +
      "podem pois por porque pouca poucas pouco poucos pra pro quais qual qualquer quando quanto que quem são se seja sejam sejamos sem sempre ser " +
      "será serão serei seremos seria seriam seríamos seu seus só sob sobre somos sou sua suas também tanta tantas tanto tantos tão te tem têm temos " +
      "tenha tenham tenhamos tenho terá terão terei teremos teria teriam teríamos teu teus teve tinha tinham tínhamos tive tivemos tiver tivera " +
      "tiveram tivéramos tiverem tivermos tivesse tivessem tivéssemos toda todas todo todos tu tua tuas tudo um uma umas uns você vocês vos"
    ).split(" "),
  ),
  en: new Set(
    (
      "a about above across after afterwards again against all almost along also although always am among an and another any anyone anything are " +
      "aren't around as at be became because been before being below beside besides between beyond both but by can can't cannot could couldn't did " +
      "didn't do does doesn't doing don't down during each either else ever every few for from further had hadn't has hasn't have haven't having he " +
      "he'd he'll he's her here here's hers herself him himself his how how's however i i'd i'll i'm i've if in inside instead into is isn't it it'd " +
      "it'll it's its itself just let's may me might mightn't more most much must mustn't my myself neither no nor not now of off often on once only " +
      "onto or other others otherwise our ours ourselves out outside over own per perhaps rather same shall shan't she she'd she'll she's should " +
      "shouldn't since so some such than that that'll that's the their theirs them themselves then there there's therefore these they they'd " +
      "they'll they're they've this those though through thus to too toward towards under unless until up upon us very via was wasn't we we'd we'll " +
      "we're we've were weren't what what's whatever when when's where where's whereas whether which while who who's whom whose why why's will with " +
      "within without won't would wouldn't yet you you'd you'll you're you've your yours yourself yourselves"
    ).split(" "),
  ),
};

const pluralEndings: Record<Lang, [string, string][]> = {
  es: [
    ["ces", "z"],
    ["es", ""],
    ["s", ""],
  ],
  pt: [
    ["oes", "ao"],
    ["aes", "ao"],
    ["ns", "m"],
    ["eis", "il"],
    ["is", "l"],
    ["is", "il"],
    ["es", ""],
    ["s", ""],
  ],
  en: [
    ["ies", "y"],
    ["ves", "f"],
    ["ves", "fe"],
    ["es", ""],
    ["s", ""],
  ],
};

const keptApart: Record<Lang, Set<string>> = { es: new Set(), pt: new Set(), en: new Set(["news", "means", "series", "species"]) };

const htmlTag =
  /<(?:!doctype\s+html|\/?(?:html|head|body|main|header|footer|nav|aside|section|article|div|p|span|a|h[1-6]|ul|ol|li|dl|dt|dd|table|thead|tbody|tr|td|th|img|br|hr|strong|em|b|i|u|small|blockquote|figure|figcaption|form|label|button|input|select|option|textarea|script|style|meta|link|title|picture|source|svg|iframe|noscript|template)\b)[^>]*>/i;
const tagPattern = /<!--[\s\S]*?(?:-->|$)|<[!?][^>]*>|<(\/?)([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
const rawText = new Set(["script", "style", "textarea", "title"]);
const hiddenElements = new Set(["head", "script", "style", "noscript", "template", "svg", "math", "iframe", "object", "canvas", "title"]);
const voidElements = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const inlineElements = new Set([
  "a",
  "abbr",
  "b",
  "bdi",
  "bdo",
  "cite",
  "code",
  "data",
  "del",
  "dfn",
  "em",
  "font",
  "i",
  "ins",
  "kbd",
  "mark",
  "q",
  "s",
  "samp",
  "small",
  "span",
  "strong",
  "sub",
  "sup",
  "time",
  "u",
  "var",
  "wbr",
]);
const namedEntities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  shy: "",
  aacute: "á",
  eacute: "é",
  iacute: "í",
  oacute: "ó",
  uacute: "ú",
  Aacute: "Á",
  Eacute: "É",
  Iacute: "Í",
  Oacute: "Ó",
  Uacute: "Ú",
  agrave: "à",
  Agrave: "À",
  acirc: "â",
  ecirc: "ê",
  ocirc: "ô",
  Acirc: "Â",
  Ecirc: "Ê",
  Ocirc: "Ô",
  atilde: "ã",
  otilde: "õ",
  Atilde: "Ã",
  Otilde: "Õ",
  ntilde: "ñ",
  Ntilde: "Ñ",
  uuml: "ü",
  Uuml: "Ü",
  ccedil: "ç",
  Ccedil: "Ç",
  iexcl: "¡",
  iquest: "¿",
  laquo: "«",
  raquo: "»",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  middot: "·",
  bull: "•",
  copy: "©",
  reg: "®",
  trade: "™",
  euro: "€",
  deg: "°",
  ordf: "ª",
  ordm: "º",
};

export function looksLikeHtml(text: string) {
  return htmlTag.test(text);
}

function decodeEntities(text: string) {
  return text.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z][a-z\d]*));?/gi, (whole, decimal?: string, hex?: string, name?: string) => {
    if (decimal || hex) {
      const code = decimal ? Number.parseInt(decimal, 10) : Number.parseInt(hex ?? "", 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return namedEntities[name ?? ""] ?? whole;
  });
}

function hiddenByAttribute(attributes: string) {
  return /(?:^|\s)hidden(?:\s|=|\/|$)/i.test(attributes) || /\sstyle\s*=\s*(["'])[^"']*display\s*:\s*none/i.test(attributes);
}

export function visibleText(html: string) {
  const parts: string[] = [];
  let skipping: { name: string; depth: number } | null = null;
  let last = 0;
  const pattern = new RegExp(tagPattern);
  for (let match = pattern.exec(html); match; match = pattern.exec(html)) {
    if (!skipping) parts.push(html.slice(last, match.index).replace(/\s+/g, " "));
    last = match.index + match[0].length;
    const [whole, closing, rawName, attributes = ""] = match;
    if (!rawName) continue;
    const name = rawName.toLowerCase();
    if (!closing && rawText.has(name)) {
      const end = html.toLowerCase().indexOf(`</${name}`, last);
      const stop = end === -1 ? html.length : end;
      const hidden = skipping !== null || name !== "textarea" || hiddenByAttribute(attributes);
      if (!hidden) parts.push(`\n${html.slice(last, stop).replace(/\s+/g, " ")}\n`);
      pattern.lastIndex = stop;
      last = stop;
      continue;
    }
    if (skipping) {
      if (skipping.name === "head" && name === "body" && !closing) skipping = null;
      else if (name === skipping.name && !whole.endsWith("/>")) skipping.depth += closing ? -1 : 1;
      if (skipping && skipping.depth === 0) skipping = null;
      if (skipping) continue;
    }
    if (!closing && !voidElements.has(name) && !whole.endsWith("/>") && (hiddenElements.has(name) || hiddenByAttribute(attributes))) {
      skipping = { name, depth: 1 };
      continue;
    }
    if (!inlineElements.has(name)) parts.push("\n");
  }
  if (!skipping) parts.push(html.slice(last).replace(/\s+/g, " "));
  return decodeEntities(parts.join(""));
}

export function prepare(text: string, locale: string): Prepared {
  const segments: string[][] = [];
  let current: string[] = [];
  let last = 0;
  for (const match of text.matchAll(wordPattern)) {
    if (current.length > 0 && boundary.test(text.slice(last, match.index))) {
      segments.push(current);
      current = [];
    }
    current.push(match[0].toLocaleLowerCase(locale).replace(/’/g, "'"));
    last = match.index + match[0].length;
  }
  if (current.length > 0) segments.push(current);
  return { segments, words: segments.reduce((sum, words) => sum + words.length, 0) };
}

function bare(word: string) {
  return word.normalize("NFD").replace(/([aeiou])\p{M}+/gu, "$1").normalize("NFC");
}

function length(word: string) {
  return [...word].length;
}

function singularOf(word: string, byBare: Map<string, string>, lang: Lang) {
  const common = stopWords[lang];
  if (common.has(word) || keptApart[lang].has(word) || length(word) < 4) return null;
  const plain = bare(word);
  for (const [ending, replacement] of pluralEndings[lang]) {
    if (!plain.endsWith(ending)) continue;
    const candidate = plain.slice(0, -ending.length) + replacement;
    if (length(candidate) < 3) continue;
    const singular = byBare.get(candidate);
    if (singular !== undefined && singular !== word && !common.has(singular)) return singular;
  }
  return null;
}

function groupsOf(words: Iterable<string>, lang: Lang) {
  const unique = [...new Set(words)];
  const byBare = new Map<string, string>();
  for (const word of unique) {
    const plain = bare(word);
    if (!byBare.has(plain)) byBare.set(plain, word);
  }
  return new Map(unique.map((word) => [word, singularOf(word, byBare, lang) ?? word]));
}

function countGrams(segments: string[][], keyed: string[][], size: number, skip: (gram: string[]) => boolean) {
  const tallies = new Map<string, Tally>();
  segments.forEach((list, row) => {
    for (let index = 0; index + size <= list.length; index++) {
      const gram = list.slice(index, index + size);
      if (skip(gram)) continue;
      const key = keyed[row].slice(index, index + size).join(" ");
      const form = gram.join(" ");
      const tally = tallies.get(key) ?? { count: 0, forms: new Map<string, number>() };
      tally.count++;
      tally.forms.set(form, (tally.forms.get(form) ?? 0) + 1);
      tallies.set(key, tally);
    }
  });
  return tallies;
}

function top(tallies: Map<string, Tally>, words: number, least: number): Term[] {
  return [...tallies.values()]
    .filter((tally) => tally.count >= least)
    .map((tally) => {
      const forms = [...tally.forms].sort((first, second) => second[1] - first[1] || first[0].localeCompare(second[0])).map(([form]) => form);
      return { term: forms[0], forms, count: tally.count, percent: (tally.count / words) * 100 };
    })
    .sort((first, second) => second.count - first.count || first.term.localeCompare(second.term))
    .slice(0, listSize);
}

export function densityOf({ segments, words }: Prepared, lang: Lang, ignoreCommon: boolean): Density {
  const groups = groupsOf(segments.flat(), lang);
  const keyed = segments.map((list) => list.map((word) => groups.get(word) ?? word));
  const common = ignoreCommon ? stopWords[lang] : null;
  const skip = (gram: string[]) => common !== null && (common.has(gram[0]) || common.has(gram[gram.length - 1]));
  const all = countGrams(segments, keyed, 1, () => false);
  return {
    words,
    unique: all.size,
    single: top(common ? countGrams(segments, keyed, 1, skip) : all, words, 1),
    pairs: top(countGrams(segments, keyed, 2, skip), words, 2),
    triples: top(countGrams(segments, keyed, 3, skip), words, 2),
  };
}

export function keywordIn({ segments, words }: Prepared, keyword: string, locale: string, lang: Lang): KeywordCheck | null {
  const target = prepare(keyword, locale).segments.flat();
  if (target.length === 0) return null;
  const groups = groupsOf([...segments.flat(), ...target], lang);
  const keyOf = (word: string) => groups.get(word) ?? word;
  const wanted = target.map(keyOf);
  let count = 0;
  for (const list of segments) {
    const keys = list.map(keyOf);
    for (let index = 0; index + wanted.length <= keys.length; index++) {
      if (wanted.every((word, offset) => keys[index + offset] === word)) count++;
    }
  }
  const percent = words > 0 ? (count / words) * 100 : 0;
  const share = words > 0 ? ((count * target.length) / words) * 100 : 0;
  const status: KeywordStatus = count === 0 ? "missing" : count >= repeatedLeast && share > repeatedShare ? "repeated" : "present";
  return { count, percent, status };
}
