import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { zipSync } from "fflate";
import * as mupdf from "mupdf";

const [out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

let seed = 20261208;
const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
function checkDigit(ten) {
  const sum = [...ten].reduce((total, digit, index) => total + Number(digit) * weights[index], 0);
  const digit = 11 - (sum % 11);
  return digit === 10 ? 0 : digit === 11 ? 1 : digit;
}
const prefixes = ["10", "15", "17", "20"];
const rucs = [];
for (let index = 0; index < 5000; index += 1) {
  const ten = prefixes[Math.floor(random() * prefixes.length)] + String(Math.floor(random() * 1e8)).padStart(8, "0");
  const valid = `${ten}${checkDigit(ten)}`;
  rucs.push(index % 5 === 4 ? `${ten}${(checkDigit(ten) + 1) % 10}` : valid);
}
writeFileSync(join(out, "rucs.json"), JSON.stringify(rucs));

const samples = "app/tools/invoice-xml/samples";
const files = Object.fromEntries(readdirSync(samples).filter((name) => name.endsWith(".xml")).sort().map((name) => [name, readFileSync(join(samples, name))]));
writeFileSync(join(out, "facturas.zip"), zipSync(files));

function photoPdf(pages, size, noise) {
  const document = new mupdf.PDFDocument();
  for (let page = 0; page < pages; page += 1) {
    const pixmap = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, size, size], false);
    const pixels = pixmap.getPixels();
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const at = (y * size + x) * 3;
        const grain = Math.floor(random() * (2 * noise + 1)) - noise;
        pixels[at] = Math.max(0, Math.min(255, (x / size) * 255 + grain));
        pixels[at + 1] = Math.max(0, Math.min(255, (y / size) * 255 + grain));
        pixels[at + 2] = (page * 40 + 80 + grain) & 255;
      }
    }
    const image = document.addImage(new mupdf.Image(pixmap));
    const resources = document.addObject({ XObject: { Photo: image } });
    document.insertPage(-1, document.addPage([0, 0, 595, 842], 0, resources, "q 495 0 0 495 50 300 cm /Photo Do Q"));
    pixmap.destroy();
  }
  const saved = document.saveToBuffer({ compress: "yes" }).asUint8Array().slice();
  document.destroy();
  return saved;
}
writeFileSync(join(out, "fotos.pdf"), photoPdf(4, 1600, 3));
writeFileSync(join(out, "grande.pdf"), photoPdf(24, 2000, 12));
writeFileSync(join(out, "roto.pdf"), Buffer.from("%PDF-1.7\nnot really a pdf\n"));
for (const name of readdirSync(out)) console.log(name, readFileSync(join(out, name)).length);
