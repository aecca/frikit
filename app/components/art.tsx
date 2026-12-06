import { cn } from "cn";
import { useId, type ComponentType } from "react";
import { catEars, catHead, catNose } from "~/components/logo";
import type { Format } from "~/lib/formats";
import type { Category } from "~/lib/types";

export type ArtId = Format | Category;

const ink = "var(--art-ink)";
const paper = "var(--art-paper)";
const soft = "var(--art-soft)";
const muted = "var(--art-muted)";
const brand = "var(--brand)";
const width = 2.5;

const line = { fill: "none", stroke: ink, strokeWidth: width, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const outlined = { stroke: ink, strokeWidth: width, strokeLinejoin: "round" } as const;
const faint = { fill: "none", stroke: muted, strokeWidth: width, strokeLinecap: "round" } as const;
const accent = { fill: "none", stroke: brand, strokeWidth: 3.5, strokeLinecap: "round" } as const;

function roundRect(x: number, y: number, w: number, h: number, r: number) {
  return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 -${r} ${r}h-${w - 2 * r}a${r} ${r} 0 0 1 -${r} -${r}v-${h - 2 * r}a${r} ${r} 0 0 1 ${r} -${r}z`;
}

function bars(heights: number[], x: number, step: number, center: number, pick: (index: number) => boolean) {
  return heights
    .map((height, index) => (pick(index) ? `M${x + index * step} ${center - height / 2}V${center + height / 2}` : ""))
    .join("");
}

function grid(rows: string[], x: number, y: number, cell: number, size: number) {
  return rows
    .flatMap((row, rowIndex) =>
      [...row].map((mark, column) => (mark === "1" ? roundRect(x + column * cell, y + rowIndex * cell, size, size, 1.5) : "")),
    )
    .join("");
}

const checker = Array.from({ length: 8 }, (_, row) =>
  Array.from({ length: 12 }, (_, column) =>
    (row + column) % 2 === 0 ? `M${102 + column * 8} ${104 + row * 8}h8v${Math.min(8, 60 - row * 8)}h-8z` : "",
  ).join(""),
).join("");

const song = [10, 22, 36, 26, 46, 32, 18, 40, 24, 12];
const songInk = bars(song, 105, 10, 132, (index) => index % 3 !== 1);
const songBrand = bars(song, 105, 10, 132, (index) => index % 3 === 1);

const clip = [6, 12, 20, 14, 24, 16, 10, 22, 14, 8, 16, 6];
const clipInk = bars(clip, 106, 8, 174, (index) => index % 4 !== 2);
const clipBrand = bars(clip, 106, 8, 174, (index) => index % 4 === 2);

const qrModules = grid(
  [
    "0001011000",
    "0000101000",
    "0001100000",
    "1011010011",
    "0100111010",
    "1101001101",
    "0010110110",
    "0001010110",
    "0000111001",
    "0001001101",
  ],
  105,
  105,
  9,
  7,
);

const keyTops = [104, 128, 153, 177].flatMap((x) => [146, 165, 184].map((y) => ({ x, y })));
const keys = keyTops.slice(0, -1).map(({ x, y }) => roundRect(x, y, 19, 14, 4)).join("");

const thinBars = [108, 113, 124, 131, 140, 151, 158, 169, 176, 186, 192].map((x) => `M${x} 106V140`).join("");
const thickBars = [118, 135.5, 163.5, 181].map((x) => `M${x} 106V140`).join("");

function Finder({ x, y }: { x: number; y: number }) {
  return (
    <>
      <rect x={x + 1.25} y={y + 1.25} width="24.5" height="24.5" rx="6" fill={paper} {...outlined} />
      <rect x={x + 8.5} y={y + 8.5} width="10" height="10" rx="2.5" fill={brand} />
    </>
  );
}

function Mountains({ d }: { d: string }) {
  return <path d={d} fill={paper} {...outlined} />;
}

function JpgBody() {
  return (
    <>
      <rect x="102" y="104" width="96" height="60" rx="6" fill={soft} />
      <circle cx="178" cy="120" r="8" fill={brand} />
      <Mountains d="M106 160L130 132L145 147L157 137L194 160Z" />
      <path d="M126 180H168" {...faint} />
    </>
  );
}

function PngBody() {
  const id = useId();
  return (
    <>
      <clipPath id={id}>
        <rect x="102" y="104" width="96" height="60" rx="6" />
      </clipPath>
      <rect x="102" y="104" width="96" height="60" rx="6" fill={paper} />
      <path d={checker} fill={soft} clipPath={`url(#${id})`} />
      <path d="M126 164Q126 141 150 141Q174 141 174 164Z" fill={brand} {...outlined} />
      <circle cx="150" cy="124" r="11" fill={brand} {...outlined} />
      <path d="M126 180H168" {...faint} />
    </>
  );
}

function WebpBody() {
  return (
    <>
      <rect x="102" y="104" width="96" height="42" rx="6" fill={soft} />
      <circle cx="180" cy="116" r="6.5" fill={brand} />
      <Mountains d="M106 142L127 122L139 134L150 126L194 142Z" />
      <path d="M104 156H196" fill="none" stroke={muted} strokeWidth="5" strokeLinecap="round" />
      <path d="M104 166H136" fill="none" stroke={brand} strokeWidth="5" strokeLinecap="round" />
    </>
  );
}

function HeicBody() {
  return (
    <>
      <rect x="102" y="104" width="96" height="60" rx="10" fill={soft} />
      <Mountains d="M106 160L130 132L145 147L157 137L194 160Z" />
      <rect x="110" y="110" width="28" height="28" rx="8" fill={paper} {...outlined} />
      <circle cx="118.5" cy="118.5" r="4" fill={ink} />
      <circle cx="129.5" cy="129.5" r="4" fill={ink} />
      <circle cx="129.5" cy="118.5" r="2.2" fill={brand} />
      <path d="M126 180H168" {...faint} />
    </>
  );
}

function SvgBody() {
  return (
    <>
      <path d="M106 162L118 110M194 138L170 108" stroke={muted} strokeWidth="1.8" />
      <path d="M106 162C118 110 170 108 194 138" {...line} />
      <circle cx="118" cy="110" r="4.5" fill={brand} />
      <circle cx="170" cy="108" r="4.5" fill={brand} />
      <rect x="101" y="157" width="10" height="10" rx="2" fill={paper} stroke={ink} strokeWidth="2" />
      <rect x="189" y="133" width="10" height="10" rx="2" fill={paper} stroke={ink} strokeWidth="2" />
    </>
  );
}

function Mp4Body() {
  return (
    <>
      <rect x="102" y="104" width="96" height="56" rx="6" fill={soft} />
      <path d="M143 120V144L162 132Z" fill={brand} stroke={brand} strokeWidth="3" strokeLinejoin="round" />
      <path d="M134 174H196" {...faint} />
      <path d="M134 174H162" fill="none" stroke={brand} strokeWidth="3" strokeLinecap="round" />
      <circle cx="162" cy="174" r="4.5" fill={paper} stroke={ink} strokeWidth="2" />
    </>
  );
}

function Mp3Body() {
  return (
    <>
      <path d={songInk} {...line} strokeWidth="3.5" />
      <path d={songBrand} {...accent} />
      <path d="M134 178H176" {...faint} />
    </>
  );
}

function JsonBody() {
  return (
    <>
      <path d="M108 104Q100 104 100 112V130Q100 136 94 137Q100 138 100 144V160Q100 168 108 168" {...line} />
      <path d="M192 104Q200 104 200 112V130Q200 136 206 137Q200 138 200 144V160Q200 168 192 168" {...line} />
      <path d="M114 118H134M114 137H128M114 156H140" {...line} />
      <path d="M144 118H172M138 137H162M150 156H178" {...accent} />
    </>
  );
}

function CsvBody() {
  return (
    <>
      <path d="M102 120V110Q102 104 108 104H192Q198 104 198 110V120Z" fill={brand} />
      <rect x="102" y="104" width="96" height="72" rx="6" {...line} />
      <path d="M102 120H198M102 138H198M102 157H198M134 104V176M166 104V176" {...line} />
    </>
  );
}

function QrBody() {
  return (
    <>
      <path d={qrModules} fill={ink} />
      <Finder x={104} y={104} />
      <Finder x={167} y={104} />
      <Finder x={104} y={167} />
    </>
  );
}

function WordBody() {
  return (
    <>
      <rect x="102" y="104" width="38" height="32" rx="6" fill={brand} />
      <text x="121" y="126" textAnchor="middle" fontSize="19" fontWeight="700" fill={paper}>
        W
      </text>
      <path d="M148 112H196M148 126H190M104 148H196M104 162H184M104 176H168" {...faint} />
    </>
  );
}

function PdfBody() {
  return (
    <>
      <rect x="102" y="104" width="58" height="12" rx="4" fill={brand} />
      <path d="M104 130H196M104 144H196M104 158H180M104 172H190" {...faint} />
    </>
  );
}

function ImagesBody() {
  return (
    <>
      <rect x="110" y="112" width="80" height="52" rx="5" fill={soft} />
      <circle cx="172" cy="126" r="6.5" fill={brand} />
      <Mountains d="M114 160L133 137L146 150L156 142L186 160Z" />
      <path
        d="M104 120V106H118M182 106H196V120M104 156V170H118M182 170H196V156"
        fill="none"
        stroke={brand}
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </>
  );
}

function MediaBody() {
  return (
    <>
      <circle cx="150" cy="130" r="20" fill={brand} {...outlined} />
      <path d="M144 120V140L160 130Z" fill={paper} stroke={paper} strokeWidth="2" strokeLinejoin="round" />
      <path d={clipInk} {...line} strokeWidth="3" />
      <path d={clipBrand} {...accent} strokeWidth="3" />
    </>
  );
}

function TextBody() {
  return (
    <>
      <text x="104" y="144" fontSize="40" fontWeight="650" letterSpacing="-1" fill={ink}>
        Aa
      </text>
      <path d="M162 112V148" {...accent} strokeWidth="3" />
      <path d="M104 166H196M104 180H184" {...faint} />
    </>
  );
}

function DataBody() {
  return (
    <>
      <path d="M102 122V110Q102 104 108 104H172Q178 104 178 110V122Z" fill={brand} />
      <rect x="102" y="104" width="76" height="62" rx="6" {...line} />
      <path d="M102 122H178M102 144H178M127 104V166M152 104V166" {...line} />
      <rect x="150" y="152" width="50" height="34" rx="9" fill={paper} {...outlined} />
      <path
        d="M168 160Q164 160 164 163V166Q164 169 161 169Q164 169 164 172V175Q164 178 168 178M182 160Q186 160 186 163V166Q186 169 189 169Q186 169 186 172V175Q186 178 182 178"
        {...accent}
        strokeWidth="2.5"
      />
    </>
  );
}

function CalculatorsBody() {
  return (
    <>
      <rect x="104" y="104" width="92" height="32" rx="6" fill={soft} />
      <text x="188" y="126" textAnchor="end" fontSize="17" fontWeight="650" fill={ink}>
        18 %
      </text>
      <path d={keys} fill={paper} stroke={ink} strokeWidth="2" />
      <rect x="177" y="184" width="19" height="14" rx="4" fill={brand} stroke={ink} strokeWidth="2" />
    </>
  );
}

function DocumentsBody() {
  return (
    <>
      <rect x="100" y="110" width="100" height="64" rx="8" fill={paper} {...outlined} />
      <rect x="110" y="122" width="28" height="36" rx="5" fill={soft} />
      <circle cx="124" cy="134" r="6" fill={paper} />
      <path d="M114 158Q114 146 124 146Q134 146 134 158Z" fill={paper} />
      <path d="M148 128H188M148 140H180M148 152H186" {...faint} />
      <circle cx="194" cy="172" r="12" fill={brand} {...outlined} />
      <path d="M188 172L192.5 176.5L200 168" fill="none" stroke={paper} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
}

function GeneratorsBody() {
  return (
    <>
      <path d={thinBars} stroke={ink} strokeWidth="2" />
      <path d={thickBars} stroke={ink} strokeWidth="4.5" />
      <path d="M146 106V140" stroke={brand} strokeWidth="4.5" />
      <rect x="104" y="154" width="92" height="28" rx="8" fill={paper} {...outlined} />
      <path d="M114 168a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M127 168a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M140 168a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M153 168a4 4 0 1 0 8 0a4 4 0 1 0 -8 0" fill={brand} />
      <path d="M170 160V176" stroke={ink} strokeWidth="2" strokeLinecap="round" />
    </>
  );
}

function DevBody() {
  return (
    <>
      <text x="104" y="124" fontSize="20" fontWeight="650" fill={brand}>
        {"</>"}
      </text>
      <path d="M104 142H138M116 156H160M140 170H186M104 184H128" {...line} />
      <path d="M144 142H176" {...accent} strokeWidth={width} />
      <path d="M116 170H134" {...faint} />
    </>
  );
}

const arts: Record<ArtId, { Body: ComponentType; tag?: string }> = {
  jpg: { Body: JpgBody, tag: ".jpg" },
  png: { Body: PngBody, tag: ".png" },
  webp: { Body: WebpBody, tag: ".webp" },
  heic: { Body: HeicBody, tag: ".heic" },
  svg: { Body: SvgBody, tag: ".svg" },
  mp4: { Body: Mp4Body, tag: ".mp4" },
  mp3: { Body: Mp3Body, tag: ".mp3" },
  json: { Body: JsonBody, tag: ".json" },
  csv: { Body: CsvBody, tag: ".csv" },
  qr: { Body: QrBody },
  word: { Body: WordBody, tag: ".docx" },
  pdf: { Body: PdfBody, tag: ".pdf" },
  images: { Body: ImagesBody },
  media: { Body: MediaBody },
  text: { Body: TextBody },
  data: { Body: DataBody },
  calculators: { Body: CalculatorsBody },
  documents: { Body: DocumentsBody },
  generators: { Body: GeneratorsBody },
  dev: { Body: DevBody },
};

function Cat() {
  return (
    <g className="art-cat">
      <g transform="translate(98.96 11.68) scale(1.22)">
        <path d={catHead} fill={brand} stroke={ink} strokeWidth="2.05" strokeLinejoin="round" />
        <path d={catEars} fill="#1d1a18" opacity=".18" />
        <rect x="9" y="27" width="20" height="17" rx="7" fill="#fff" />
        <rect x="35" y="27" width="20" height="17" rx="7" fill="#fff" />
        <path d="M29 32Q32 29 35 32" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
        <g fill="#1d1a18" transform="translate(-0.8 1.6)">
          <circle cx="20" cy="36" r="3.6" />
          <circle cx="44" cy="36" r="3.6" />
        </g>
        <path d={catNose} fill="#1d1a18" stroke="#1d1a18" strokeWidth="2" strokeLinejoin="round" />
      </g>
    </g>
  );
}

function Paws() {
  return (
    <>
      <path
        d="M108 84V80Q108 74 117 74Q126 74 126 80V84Q126 88 122 88H112Q108 88 108 84ZM150 84V80Q150 74 159 74Q168 74 168 80V84Q168 88 164 88H154Q150 88 150 84Z"
        fill={brand}
        {...outlined}
      />
      <path d="M114 83.5V87.5M120 83.5V87.5M156 83.5V87.5M162 83.5V87.5" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />
    </>
  );
}

function Tag({ label }: { label: string }) {
  return (
    <>
      <rect x="70" y="170" width={label.length * 8.6 + 20} height="26" rx="8" fill={paper} {...outlined} />
      <text x="80" y="188" fontSize="14" fontWeight="650" fill={ink}>
        {label}
      </text>
    </>
  );
}

export function Art({ id, className }: { id: ArtId; className?: string }) {
  const { Body, tag } = arts[id];
  return (
    <svg viewBox="0 0 300 225" className={cn("art", className)} aria-hidden>
      <rect x="24" y="64" width="252" height="150" rx="28" fill="var(--art-tile)" />
      <Cat />
      <rect x="92" y="87" width="128" height="126" rx="11" fill={brand} />
      <path d="M97 80H192L214 102V195Q214 206 203 206H97Q86 206 86 195V91Q86 80 97 80Z" fill={paper} {...outlined} />
      <path d="M192 80V93Q192 102 201 102H214" {...line} />
      <Body />
      <Paws />
      {tag && <Tag label={tag} />}
    </svg>
  );
}
