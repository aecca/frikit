import type { FileKind } from "./file-kinds";
import { normalize } from "./search";
import { damerauDistance } from "./smart-search";
import { inputsOf, type ToolId, type ToolInfo } from "./types";

export type IntentTool = Pick<ToolInfo, "id" | "input" | "output">;

export type IntentEntry = { tool: IntentTool; name: string; description: string; keywords: string[] };

export type SizeLimit = { value: number; unit: "KB" | "MB"; bytes: number };
export type ImageFormat = "jpeg" | "png" | "webp" | "avif";

export type Intent = {
  steps: ToolId[];
  matches: ToolId[];
  kindOnly: boolean;
  size?: SizeLimit;
  pages?: string;
  width?: number;
  format?: ImageFormat;
};

type Doc = { tool: IntentTool; name: Set<string>; keywords: Set<string>; description: Set<string> };

export type IntentIndex = { docs: Doc[]; idf: Map<string, number> };

type Clause = { stems: string[]; sources: FileKind[]; targets: FileKind[] };

type Direction = { from: Set<FileKind>; to?: FileKind };

type Scored = { id: ToolId; score: number; output?: FileKind; contentHits: number };

const stopWords = new Set(
  (
    "a al algo algun alguna asi ayuda ayudame cada como con cual de del desde deseo donde el en entre es esa esas ese eso esos esta estas este esto estos favor haz hazme hacer la las le les lo los me mi mis muy necesito ni no nos o otra otro para pero podrias por porfa porfavor puedes puedo que quiero quisiera se si sin solo su sus tambien te tengo tiene todo todos tu tus un una unas uno unos usar y ya " +
    "ao aos com da das do dos e ela ele em essa esse eu fazer gostaria isso isto meu meus minha minhas na nas nos os ou pela pelo pra preciso quero sem seu sua uma umas uns voce " +
    "an and any are at be by can could do for from get help how i in into is it its make my need of on or our please some that the them these this those to want we what with would you your all"
  ).split(" "),
);

const kindWords: Record<string, FileKind> = {};
for (const [kind, words] of Object.entries({
  pdf: "pdf pdfs",
  image:
    "foto fotos fotografia fotografias imagen imagenes imagem imagens image images jpg jpgs jpeg png pngs webp heic heif avif captura capturas screenshot screenshots photo photos picture pictures pic pics selfie selfies",
  video: "video videos mp4 mov mkv webm clip clips",
  audio: "audio audios mp3 m4a wav ogg opus voz cancion canciones musica podcast song songs voice grabacion",
  xml: "xml cfdi",
} satisfies Record<FileKind, string>)) {
  for (const word of words.split(" ")) kindWords[word] = kind as FileKind;
}

const targetWords = new Set(["a", "al", "en", "to", "into", "em", "para", "pra", "como", "as"]);

const synonyms: Record<string, string> = {
  une: "unir",
  unelo: "unir",
  unan: "unir",
  merge: "unir",
  fusio: "unir",
  junte: "junta",
  pese: "peso",
  pesen: "peso",
  pesad: "peso",
  pesa: "peso",
  livia: "peso",
  liger: "peso",
  aliger: "peso",
  convi: "conve",
  pasa: "pasar",
  passa: "pasar",
  passe: "pasar",
  pasal: "pasar",
  pasam: "pasar",
  rota: "rotar",
  rotal: "rotar",
  gira: "girar",
  giral: "girar",
  saca: "sacar",
  sacal: "sacar",
  cuent: "conta",
  crea: "crear",
  pon: "poner",
  ponle: "poner",
  ponga: "poner",
  dni: "carne",
  divid: "separ",
  split: "separ",
  bcp: "prest",
  bbva: "prest",
  tcea: "prest",
  hipot: "prest",
  dolar: "cambi",
  dolla: "cambi",
  bcrp: "cambi",
  ptax: "cambi",
  trm: "cambi",
  grafi: "calcu",
  deriv: "calcu",
  integ: "calcu",
  matri: "ecuac",
  estad: "estad",
  regre: "estad",
};

const kindStems = new Set(Object.keys(kindWords).map(stem));

const genericStems = new Set(["pasar", "conve", "cambi", "volve", "dejar", "queda"]);

const sizePattern =
  /(?:\b(?:que\s+)?(?:pese|pesen|pesar|peso|tamano|size)\s+)?(?:\b(?:menos\s+(?:de|que)|maximo(?:\s+de)?|max|hasta|no\s+mas\s+de|como\s+maximo|menor\s+(?:a|que|de)|under|below|less\s+than|at\s+most|up\s+to|maximum(?:\s+of)?|no\s+maximo|ate|abaixo\s+de)\s+)?(\d+(?:[.,]\d+)?)\s*(kb|kbs|kilobytes?|mb|mbs|megas?|megabytes?)\b/;

const pagesPattern = /\b(?:paginas?|pags?|pages?|hojas?|folhas?)\s+((?:\d+\s*(?:-|a|al|hasta|to|ate|y|e|and|,)\s*)*\d+)/;
const widthPattern = /(?:\b(?:ancho|width|largura)\s+)?(\d{2,5})\s*(?:px|pixeles?|pixels?)\b/;
const formatPattern = /\b(?:a|en|to|into|para|pra|em|como)\s+(jpe?g|png|webp|avif)\b/;

const joiners =
  /\s*(?:[,;.]|\by luego\b|\by despues\b|\by tambien\b|\bluego\b|\bdespues\b|\bentonces\b|\band then\b|\bthen\b|\band\b|\be depois\b|\bdepois\b|\by\b|\be\b)\s*/;

function words(text: string) {
  return normalize(text).split(/[^a-z0-9]+/).filter(Boolean);
}

function stem(word: string) {
  if (word.startsWith("transf")) return "conve";
  const base = word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word;
  const short = base.length > 5 ? base.slice(0, 5) : base;
  return synonyms[short] ?? short;
}

function stems(text: string) {
  return new Set(words(text).filter((word) => !stopWords.has(word)).map(stem));
}

export function createIntentIndex(entries: IntentEntry[]): IntentIndex {
  const docs = entries.map((entry) => ({
    tool: entry.tool,
    name: stems(entry.name),
    keywords: stems(entry.keywords.join(" ")),
    description: stems(entry.description),
  }));
  const counts = new Map<string, number>();
  for (const doc of docs) {
    for (const term of new Set([...doc.name, ...doc.keywords, ...doc.description])) counts.set(term, (counts.get(term) ?? 0) + 1);
  }
  const idf = new Map([...counts].map(([term, count]) => [term, Math.log(1 + docs.length / count)]));
  return { docs, idf };
}

function readSize(text: string) {
  const match = sizePattern.exec(text);
  if (!match) return { text };
  const value = Number(match[1].replace(",", "."));
  const unit: SizeLimit["unit"] = match[2].startsWith("m") ? "MB" : "KB";
  const size = value > 0 ? { value, unit, bytes: Math.round(value * (unit === "MB" ? 1_000_000 : 1_000)) } : undefined;
  return { text: text.replace(match[0], " comprimir "), size };
}

function readPages(text: string) {
  const match = pagesPattern.exec(text);
  if (!match) return { text };
  const pages = match[1]
    .replace(/\s*(?:-|\bal\b|\ba\b|\bhasta\b|\bto\b|\bate\b)\s*/g, "-")
    .replace(/\s*(?:,|\by\b|\be\b|\band\b)\s*/g, ", ");
  return { text: text.replace(match[0], ` ${match[0].split(/\s+/)[0]} `), pages };
}

function readWidth(text: string) {
  const match = widthPattern.exec(text);
  if (!match) return { text };
  const value = Number.parseInt(match[1], 10);
  if (!Number.isFinite(value) || value < 16 || value > 16000) return { text };
  return { text: text.replace(match[0], " redimensionar "), width: value };
}

function readFormat(text: string): ImageFormat | undefined {
  const match = formatPattern.exec(text);
  if (!match) return undefined;
  const raw = match[1];
  return raw === "jpg" || raw === "jpeg" ? "jpeg" : (raw as ImageFormat);
}

function clauseOf(text: string): Clause {
  const all = words(text);
  const sources: FileKind[] = [];
  const targets: FileKind[] = [];
  all.forEach((word, index) => {
    const kind = kindWords[word];
    if (!kind) return;
    const list = index > 0 && targetWords.has(all[index - 1]) ? targets : sources;
    if (!list.includes(kind)) list.push(kind);
  });
  return { stems: [...new Set(all.filter((word) => !stopWords.has(word)).map(stem))], sources, targets };
}

function direction(clause: Clause, context: FileKind[]): Direction {
  if (clause.sources.length === 0 && (context.length === 0 || clause.targets.length === 0)) {
    return { from: new Set(clause.targets.length > 0 ? clause.targets : context) };
  }
  const from = new Set(clause.sources.length > 0 ? clause.sources : context);
  return { from, to: clause.targets.find((kind) => !from.has(kind)) ?? clause.targets[0] };
}

function isContent(term: string) {
  return !kindStems.has(term) && !genericStems.has(term);
}

function rank(index: IntentIndex, clause: Clause, context: FileKind[], chosen: FileKind[] = []): Scored[] {
  const { from, to } = direction(clause, context);
  const content = clause.stems.some(isContent);
  const accepted = new Set(chosen);
  return index.docs
    .filter((doc) => accepted.size === 0 || inputsOf(doc.tool.input).some((kind) => accepted.has(kind)))
    .map((doc) => {
      let score = 0;
      let hits = 0;
      let contentHits = 0;
      for (const term of clause.stems) {
        let weight = doc.name.has(term) ? 3 : doc.keywords.has(term) ? 2 : doc.description.has(term) ? 0.75 : 0;
        let idfKey = term;
        // Typo-tolerant fallback (Damerau-Levenshtein distance <= 1 for content stems >= 4 chars)
        if (weight === 0 && term.length >= 4 && isContent(term)) {
          for (const candidate of doc.name) {
            if (candidate.length >= 4 && damerauDistance(term, candidate, 1) <= 1) {
              weight = 2.2;
              idfKey = candidate;
              break;
            }
          }
          if (weight === 0) {
            for (const candidate of doc.keywords) {
              if (candidate.length >= 4 && damerauDistance(term, candidate, 1) <= 1) {
                weight = 1.5;
                idfKey = candidate;
                break;
              }
            }
          }
        }
        if (weight === 0) continue;
        score += weight * (index.idf.get(idfKey) ?? 0);
        hits += 1;
        if (isContent(term)) contentHits += 1;
      }
      if (hits === 0) return { id: doc.tool.id, score: 0, output: doc.tool.output, contentHits };
      score += (3 * clause.stems.filter((term) => doc.name.has(term)).length) / doc.name.size;
      const takes = inputsOf(doc.tool.input);
      if (from.size > 0) score += takes.some((kind) => from.has(kind)) ? 2 : takes.length > 0 ? -3 : -1.5;
      if (to) score += doc.tool.output === to ? 2.5 : doc.tool.output ? -1 : -0.5;
      if (content && contentHits === 0) score /= 2;
      return { id: doc.tool.id, score, output: doc.tool.output, contentHits };
    })
    .filter((scored) => scored.score > 0)
    .sort((a, b) => b.score - a.score);
}

function confident(ranked: Scored[]) {
  const [best, second] = ranked;
  if (!best || best.score < 5) return undefined;
  return !second || best.score - second.score >= 1.5 ? best : undefined;
}

export function understand(index: IntentIndex, request: string, kinds: FileKind[] = []): Intent {
  const normalized = normalize(request);
  const format = readFormat(normalized);
  const sized = readSize(normalized);
  const widthed = readWidth(sized.text);
  const paged = readPages(widthed.text);
  const text = paged.text;
  const whole = clauseOf(text);
  const requestKinds = whole.sources.length > 0 ? whole.sources : kinds;

  const steps: ToolId[] = [];
  let previous: FileKind | undefined;
  for (const part of text.split(joiners)) {
    const clause = clauseOf(part);
    if (clause.stems.length === 0) continue;
    const best = confident(rank(index, clause, previous ? [previous] : requestKinds, previous ? [] : kinds));
    if (!best || steps.at(-1) === best.id) continue;
    steps.push(best.id);
    previous = best.output ?? previous;
  }

  const ranked = rank(index, whole, requestKinds, kinds);
  const cut = (ranked[0]?.score ?? 0) * 0.4;
  const matches = ranked
    .filter((scored) => scored.score >= cut)
    .slice(0, 6)
    .map((scored) => scored.id);
  const kindOnly = steps.length === 0 && ranked.length > 0 && ranked[0].contentHits === 0 && whole.stems.some(isContent);
  return { steps: steps.slice(0, 4), matches, kindOnly, size: sized.size, pages: paged.pages, width: widthed.width, format };
}
