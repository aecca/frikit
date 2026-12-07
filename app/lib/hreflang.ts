export type HreflangProblem = "empty" | "format" | "language" | "region" | "numericRegion";

export type Lookalike = { region: string; code: string };

export type Hreflang =
  | { valid: true; code: string; lookalike?: Lookalike }
  | { valid: false; problem: HreflangProblem; suggestion?: string };

export const xDefault = "x-default";

const languages = new Set(
  "aa ab ae af ak am an ar as av ay az ba be bg bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zu".split(" "),
);

const regions = new Set(
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" "),
);

const scripts = new Set(
  "Arab Armn Beng Cyrl Deva Ethi Geor Grek Gujr Guru Hans Hant Hebr Jpan Khmr Knda Kore Laoo Latn Mlym Mong Mymr Orya Sinh Taml Telu Thaa Thai Tibt".split(" "),
);

const misspelled: Record<string, string> = {
  jp: "ja",
  cn: "zh",
  kr: "ko",
  gr: "el",
  dk: "da",
  cz: "cs",
  ua: "uk",
  rs: "sr",
  al: "sq",
  iw: "he",
  ji: "yi",
  spa: "es",
  eng: "en",
  por: "pt",
  mx: "es-MX",
  pe: "es-PE",
  cl: "es-CL",
  ec: "es-EC",
  uy: "es-UY",
  py: "es-PY",
  gt: "es-GT",
  hn: "es-HN",
  ni: "es-NI",
  do: "es-DO",
  pr: "es-PR",
  us: "en-US",
  gb: "en-GB",
  au: "en-AU",
  nz: "en-NZ",
  at: "de-AT",
};

const regionTypos: Record<string, string> = { UK: "GB" };

const lookalikes: Record<string, Lookalike> = {
  ar: { region: "AR", code: "es-AR" },
  bo: { region: "BO", code: "es-BO" },
  br: { region: "BR", code: "pt-BR" },
  ca: { region: "CA", code: "en-CA" },
  ch: { region: "CH", code: "de-CH" },
  co: { region: "CO", code: "es-CO" },
  cr: { region: "CR", code: "es-CR" },
  cu: { region: "CU", code: "es-CU" },
  pa: { region: "PA", code: "es-PA" },
  se: { region: "SE", code: "sv" },
  uk: { region: "GB", code: "en-GB" },
  ve: { region: "VE", code: "es-VE" },
};

const shape = /^([a-z]{2,3})(?:-([a-z]{4}))?(?:-([a-z]{2}|\d{3}))?$/i;

function invalid(problem: HreflangProblem, suggestion?: string): Hreflang {
  return suggestion ? { valid: false, problem, suggestion } : { valid: false, problem };
}

function titleCase(text: string) {
  return text[0].toUpperCase() + text.slice(1).toLowerCase();
}

function languageFix(language: string, region: string | undefined) {
  const fix = misspelled[language];
  if (!fix || fix.includes("-") || !region || /^\d+$/.test(region)) return fix;
  return `${fix}-${region.toUpperCase()}`;
}

export function readHreflang(raw: string): Hreflang {
  const text = raw.trim().replace(/_/g, "-");
  if (!text) return invalid("empty");
  if (text.toLowerCase() === xDefault) return { valid: true, code: xDefault };
  const match = shape.exec(text);
  if (!match) return invalid("format");
  const [, written, script, region] = match;
  const language = written.toLowerCase();
  if (!languages.has(language)) return invalid("language", languageFix(language, region));
  if (script && !scripts.has(titleCase(script))) return invalid("region");
  if (region && /^\d+$/.test(region)) return invalid("numericRegion", script ? `${language}-${titleCase(script)}` : language);
  const country = region?.toUpperCase();
  if (country && !regions.has(country)) {
    const fix = regionTypos[country];
    return invalid("region", fix && `${language}-${fix}`);
  }
  const code = [language, script && titleCase(script), country].filter(Boolean).join("-");
  const lookalike = script || country ? undefined : lookalikes[language];
  return lookalike ? { valid: true, code, lookalike } : { valid: true, code };
}
