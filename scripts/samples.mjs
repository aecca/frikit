import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as mupdf from "mupdf";
import { PDFDocument, rgb, setWordSpacing, StandardFonts } from "pdf-lib";
import QRCode from "qrcode";
import { writeXlsx } from "../app/lib/xlsx.ts";
import { budgetXlsx } from "../app/tools/excel-to-pdf/sample.ts";

if (process.platform !== "darwin") throw new Error("Este script usa afconvert y swiftc: córrelo en macOS.");

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const output = join(root, "public", "ejemplos");
const invoices = join(root, "app", "tools", "invoice-xml", "samples");
const work = mkdtempSync(join(tmpdir(), "frikit-ejemplos-"));
const budget = 3 * 1024 * 1024;
const rate = 44100;
const A4 = [595.28, 841.89];

const money = new Intl.NumberFormat("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tenths = new Intl.NumberFormat("es-PE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat("es-PE");
const soles = (value) => `S/ ${money.format(value)}`;
const hex = (value) => rgb(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255);
const ink = hex(0x1f1b18);
const soft = hex(0x6b625b);
const rule = hex(0xd9d1c7);
const brand = hex(0x3b2418);
const copper = hex(0xc8743a);
const cream = hex(0xf6e7d4);
const paper = hex(0xfbf8f3);
const navy = hex(0x1d3557);
const mist = hex(0xeef2f7);
const white = rgb(1, 1, 1);

const logo = {
  mountains: "M84 318L188 176L234 236L292 144L428 318Z",
  snow: "M292 144L329 191L312 203L298 186L282 204L262 191Z",
  handle: "M364 326H384C410 326 428 344 428 366C428 390 410 406 384 406H320",
  cup: "M136 300H364V318C364 384 314 432 250 432C186 432 136 384 136 318Z",
};

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function run(command, args) {
  execFileSync(command, args, { stdio: ["ignore", "ignore", "inherit"] });
}

function save(name, data) {
  writeFileSync(join(output, name), data);
}

function wrap(text, font, size, width) {
  const lines = [];
  let current = "";
  for (const word of text.split(" ")) {
    const next = current ? `${current} ${word}` : word;
    if (current && font.widthOfTextAtSize(next, size) > width) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawLine(page, text, { x, y, width, font, size, color = ink, justify = false }) {
  const gaps = text.split(" ").length - 1;
  const spread = justify && gaps > 0 ? (width - font.widthOfTextAtSize(text, size)) / gaps : 0;
  if (spread > 0) page.pushOperators(setWordSpacing(spread));
  page.drawText(text, { x, y, size, font, color });
  if (spread > 0) page.pushOperators(setWordSpacing(0));
}

function drawRight(page, text, { x, y, font, size, color = ink }) {
  page.drawText(text, { x: x - font.widthOfTextAtSize(text, size), y, size, font, color });
}

function drawCentered(page, text, { x, y, font, size, color = ink }) {
  page.drawText(text, { x: x - font.widthOfTextAtSize(text, size) / 2, y, size, font, color });
}

function drawLogo(page, { x, y, size }) {
  const scale = size / 512;
  page.drawRectangle({ x, y: y - size, width: size, height: size, color: brand });
  page.drawSvgPath(logo.mountains, { x, y, scale, color: copper });
  page.drawSvgPath(logo.snow, { x, y, scale, color: cream });
  page.drawSvgPath(logo.handle, { x, y, scale, borderColor: cream, borderWidth: 26, borderLineCap: 1 });
  page.drawSvgPath(logo.cup, { x, y, scale, color: cream });
}

async function documentOf(title, date) {
  const doc = await PDFDocument.create();
  doc.setTitle(title, { showInWindowTitleBar: true });
  doc.setLanguage("es-PE");
  doc.setCreationDate(date);
  doc.setModificationDate(date);
  return doc;
}

function flow(doc, { top = 78, bottom = 72, margin = 72 } = {}) {
  const [pageWidth, pageHeight] = A4;
  const width = pageWidth - margin * 2;
  const state = { page: doc.addPage(A4), y: pageHeight - top };
  const room = (height) => {
    if (state.y - height >= bottom) return;
    state.page = doc.addPage(A4);
    state.y = pageHeight - top;
  };
  return {
    room,
    cursor() {
      return { page: state.page, y: state.y };
    },
    jump(y) {
      state.y = y;
    },
    space(amount) {
      state.y -= amount;
    },
    centered(text, font, size, { color = ink, after = 0 } = {}) {
      room(size * 1.5);
      state.y -= size * 1.2;
      drawCentered(state.page, text, { x: pageWidth / 2, y: state.y, font, size, color });
      state.y -= after;
    },
    paragraph(text, { font, size = 11, indent = 0, label, leading = 1.42, color = ink, after = 7, keep = 0, justify = true }) {
      const lines = wrap(text, font, size, width - indent);
      room(size * leading * (Math.min(lines.length, 2) + keep));
      lines.forEach((line, index) => {
        room(size * leading);
        state.y -= size * leading;
        if (label && index === 0) state.page.drawText(label, { x: margin, y: state.y, size, font, color });
        drawLine(state.page, line, { x: margin + indent, y: state.y, width: width - indent, font, size, color, justify: justify && index < lines.length - 1 });
      });
      state.y -= after;
    },
    signatures(parties, fonts) {
      room(130);
      state.y -= 90;
      const column = width / parties.length;
      parties.forEach((lines, index) => {
        const center = margin + column * index + column / 2;
        state.page.drawLine({ start: { x: center - 92, y: state.y }, end: { x: center + 92, y: state.y }, thickness: 0.7, color: ink });
        lines.forEach((text, row) => {
          drawCentered(state.page, text, { x: center, y: state.y - 15 - row * 13, font: row === 0 ? fonts.bold : fonts.body, size: 10, color: row === 0 ? ink : soft });
        });
      });
      state.y -= 60;
    },
  };
}

const parties = {
  client: "CAFÉ ALTURA S.A.C., con domicilio en Av. Grau 318, Barranco, Lima, representada por su gerenta general, Rosa María Quispe Huamán, a quien en adelante se denominará EL CLIENTE",
  provider: "ESTUDIO PIXEL ANDINO E.I.R.L., con domicilio en Jr. Las Begonias 285, San Isidro, Lima, representado por su titular, Martín Vargas Ríos, a quien en adelante se denominará EL PROVEEDOR",
};

function contractClauses(revised) {
  return [
    ["PRIMERA. OBJETO", [["", "EL PROVEEDOR se obliga a diseñar, desarrollar y poner en funcionamiento la tienda en línea de EL CLIENTE, que incluirá el catálogo de productos, el carrito de compras, los pagos con tarjeta y billetera digital, y un panel para administrar los pedidos."]]],
    [
      "SEGUNDA. PLAZO",
      [["", `El servicio se ejecutará en un plazo de ${revised ? "sesenta (60)" : "cuarenta y cinco (45)"} días calendario, contados desde la firma del presente contrato. Concluida la entrega, EL PROVEEDOR brindará mantenimiento a la tienda durante doce (12) meses.`]],
    ],
    [
      "TERCERA. RETRIBUCIÓN Y FORMA DE PAGO",
      [
        [
          "",
          revised
            ? "EL CLIENTE pagará a EL PROVEEDOR la suma total de S/ 13,800.00 (trece mil ochocientos y 00/100 soles), incluido el IGV, en dos armadas: 50 % a la firma del contrato y 50 % a la entrega de la tienda en línea."
            : "EL CLIENTE pagará a EL PROVEEDOR la suma total de S/ 12,500.00 (doce mil quinientos y 00/100 soles), incluido el IGV, en tres armadas: 40 % a la firma del contrato, 40 % a la entrega de la tienda en línea y 20 % a los treinta (30) días de su puesta en marcha.",
        ],
        ["", "Los pagos se harán mediante transferencia bancaria a la cuenta que EL PROVEEDOR indique por escrito."],
      ],
    ],
    [
      "CUARTA. OBLIGACIONES DEL PROVEEDOR",
      [
        ["a)", "Entregar la tienda en línea operativa, con los contenidos aprobados por EL CLIENTE."],
        ["b)", "Capacitar al personal de EL CLIENTE en el uso del panel de administración."],
        ["c)", `Atender las solicitudes de soporte en un plazo máximo de ${revised ? "un (1) día hábil" : "dos (2) días hábiles"}.`],
        ...(revised ? [["d)", "Hacer copias de seguridad semanales de la tienda y de sus pedidos."]] : []),
      ],
    ],
    [
      "QUINTA. OBLIGACIONES DEL CLIENTE",
      [
        ["a)", "Entregar a tiempo los textos, las fotografías y los precios de sus productos."],
        ["b)", "Revisar y aprobar cada entrega en un plazo máximo de cinco (5) días hábiles."],
        ["c)", "Pagar la retribución en los plazos establecidos."],
      ],
    ],
    ["SEXTA. PROPIEDAD INTELECTUAL", [["", "Una vez pagada la totalidad de la retribución, los diseños, textos y demás materiales creados para la tienda en línea serán de propiedad de EL CLIENTE."]]],
    ["SÉPTIMA. CONFIDENCIALIDAD", [["", "Las partes mantendrán en reserva la información comercial a la que tengan acceso con motivo del presente contrato, durante su vigencia y hasta dos (2) años después de su terminación."]]],
    ["OCTAVA. RESOLUCIÓN", [["", "Cualquiera de las partes podrá resolver el contrato si la otra incumple alguna de sus obligaciones y no corrige el incumplimiento dentro de los quince (15) días calendario siguientes a la comunicación escrita que se le envíe."]]],
    ["NOVENA. SOLUCIÓN DE CONTROVERSIAS", [["", "Las partes procurarán resolver de buena fe cualquier discrepancia. De no llegar a un acuerdo, se someterán a la competencia de los jueces y tribunales de Lima."]]],
  ];
}

async function contract(revised) {
  const date = revised ? "24 de noviembre de 2026" : "18 de noviembre de 2026";
  const doc = await documentOf(revised ? "Contrato de prestación de servicios (revisado)" : "Contrato de prestación de servicios", new Date(revised ? "2026-11-24T15:00:00Z" : "2026-11-18T15:00:00Z"));
  const fonts = { body: await doc.embedFont(StandardFonts.TimesRoman), bold: await doc.embedFont(StandardFonts.TimesRomanBold), italic: await doc.embedFont(StandardFonts.TimesRomanItalic) };
  const page = flow(doc);
  page.centered("CONTRATO DE PRESTACIÓN DE SERVICIOS", fonts.bold, 15);
  page.centered("Diseño y mantenimiento de la tienda en línea", fonts.italic, 12, { after: 18 });
  page.paragraph(`Conste por el presente documento el contrato de prestación de servicios que celebran, de una parte, ${parties.client}; y, de la otra parte, ${parties.provider}, en los términos y condiciones siguientes:`, { font: fonts.body, after: 10 });
  for (const [heading, paragraphs] of contractClauses(revised)) {
    page.paragraph(heading, { font: fonts.bold, size: 11, after: 1, keep: 2, justify: false });
    for (const [label, text] of paragraphs) page.paragraph(text, { font: fonts.body, label: label || undefined, indent: label ? 18 : 0, after: label ? 3 : 7 });
    page.space(5);
  }
  page.paragraph(`En señal de conformidad, las partes firman el presente contrato en dos ejemplares de igual valor, en Lima, el ${date}.`, { font: fonts.body, keep: 8 });
  page.signatures(
    [
      ["Rosa María Quispe Huamán", "EL CLIENTE", "Café Altura S.A.C."],
      ["Martín Vargas Ríos", "EL PROVEEDOR", "Estudio Pixel Andino E.I.R.L."],
    ],
    fonts,
  );
  return doc.save();
}

async function annex() {
  const doc = await documentOf("Anexo 1: alcance y cronograma del servicio", new Date("2026-11-18T15:00:00Z"));
  const fonts = { body: await doc.embedFont(StandardFonts.TimesRoman), bold: await doc.embedFont(StandardFonts.TimesRomanBold), italic: await doc.embedFont(StandardFonts.TimesRomanItalic) };
  const page = flow(doc);
  page.centered("ANEXO 1", fonts.bold, 15);
  page.centered("ALCANCE Y CRONOGRAMA DEL SERVICIO", fonts.bold, 13, { after: 6 });
  page.centered("Contrato de prestación de servicios entre Café Altura S.A.C. y Estudio Pixel Andino E.I.R.L.", fonts.italic, 11, { after: 18 });
  page.paragraph("Las partes acuerdan el siguiente cronograma de trabajo, contado en semanas desde la firma del contrato. Cada etapa termina con la aprobación por escrito de EL CLIENTE.", { font: fonts.body, after: 14 });
  const { page: current, y: start } = page.cursor();
  const stages = [
    ["1", "Diseño de la página de inicio y de las fichas de producto", "1 y 2"],
    ["2", "Carga del catálogo: 60 productos con fotos, descripciones y precios", "3"],
    ["3", "Carrito de compras y pagos con tarjeta y billetera digital", "4"],
    ["4", "Panel de pedidos, pruebas y capacitación del personal", "5"],
    ["5", "Puesta en marcha y acompañamiento durante la primera semana", "6"],
  ];
  const left = 72;
  const right = A4[0] - 72;
  const columns = [left, left + 52, right - 70, right];
  let y = start;
  const row = 30;
  current.drawRectangle({ x: left, y: y - row, width: right - left, height: row, color: hex(0xece6dd) });
  [["Etapa", columns[0]], ["Entregable", columns[1]], ["Semanas", columns[2]]].forEach(([text, x]) => current.drawText(text, { x: x + 8, y: y - 19, size: 10.5, font: fonts.bold, color: ink }));
  for (const [stage, deliverable, weeks] of stages) {
    y -= row;
    current.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 0.6, color: rule });
    current.drawText(stage, { x: columns[0] + 8, y: y - 19, size: 10.5, font: fonts.body, color: ink });
    current.drawText(deliverable, { x: columns[1] + 8, y: y - 19, size: 10.5, font: fonts.body, color: ink });
    current.drawText(weeks, { x: columns[2] + 8, y: y - 19, size: 10.5, font: fonts.body, color: ink });
  }
  y -= row;
  current.drawRectangle({ x: left, y, width: right - left, height: row * (stages.length + 1), borderColor: hex(0xb9ada0), borderWidth: 0.8 });
  for (const x of columns.slice(1, 3)) current.drawLine({ start: { x, y }, end: { x, y: y + row * (stages.length + 1) }, thickness: 0.6, color: rule });
  page.jump(y - 28);
  page.paragraph("MANTENIMIENTO INCLUIDO DURANTE DOCE (12) MESES", { font: fonts.bold, after: 2, keep: 2, justify: false });
  for (const item of [
    "Cambios de precios, fotos y textos a pedido de EL CLIENTE.",
    "Copias de seguridad mensuales de la tienda.",
    "Soporte por correo electrónico y por teléfono en horario de oficina.",
    "Un informe mensual de visitas y ventas en línea.",
  ]) {
    page.paragraph(item, { font: fonts.body, label: "•", indent: 16, after: 2 });
  }
  page.space(8);
  page.paragraph("Los trabajos que no figuren en este anexo se cotizarán por separado y solo se harán con la aprobación por escrito de EL CLIENTE.", { font: fonts.body });
  page.signatures(
    [
      ["Rosa María Quispe Huamán", "EL CLIENTE"],
      ["Martín Vargas Ríos", "EL PROVEEDOR"],
    ],
    fonts,
  );
  return doc.save();
}

const months = [
  ["Ene", 186400],
  ["Feb", 172900],
  ["Mar", 205300],
  ["Abr", 219800],
  ["May", 236700],
  ["Jun", 263500],
];

const branches = [
  ["Miraflores", 512300, 6],
  ["Barranco", 398200, 38],
  ["San Isidro", 374100, 5],
];

const bestSellers = [
  ["Capuchino", 18940, 11],
  ["Café americano", 21380, 8.5],
  ["Latte", 13120, 12],
  ["Croissant de mantequilla", 16870, 7.5],
  ["Sándwich de jamón y queso", 7410, 15.5],
  ["Torta de chocolate", 6980, 14],
  ["Empanada de pollo", 9650, 9],
  ["Jugo de naranja", 6420, 10],
];

async function report() {
  const doc = await documentOf("Informe de ventas, primer semestre 2026", new Date("2026-07-10T15:00:00Z"));
  const body = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const [width, height] = A4;
  const total = months.reduce((sum, [, value]) => sum + value, 0);
  const tickets = 96420;

  const cover = doc.addPage(A4);
  cover.drawRectangle({ x: 0, y: 0, width, height, color: paper });
  cover.drawRectangle({ x: 0, y: height * 0.38, width, height: height * 0.62, color: brand });
  drawLogo(cover, { x: 64, y: height - 72, size: 84 });
  cover.drawText("Informe de ventas", { x: 64, y: height * 0.38 + 150, size: 40, font: bold, color: cream });
  cover.drawText("Primer semestre 2026", { x: 64, y: height * 0.38 + 112, size: 20, font: body, color: copper });
  cover.drawRectangle({ x: 64, y: height * 0.38 + 72, width: 64, height: 4, color: copper });
  cover.drawText("Café Altura S.A.C.", { x: 64, y: 230, size: 16, font: bold, color: ink });
  cover.drawText("Preparado por el área de Finanzas", { x: 64, y: 206, size: 11.5, font: body, color: soft });
  cover.drawText("Lima, julio de 2026", { x: 64, y: 188, size: 11.5, font: body, color: soft });

  const section = (title) => {
    const page = doc.addPage(A4);
    page.drawText("Café Altura · Informe de ventas, primer semestre 2026", { x: 64, y: height - 48, size: 8.5, font: body, color: soft });
    page.drawLine({ start: { x: 64, y: height - 58 }, end: { x: width - 64, y: height - 58 }, thickness: 0.6, color: rule });
    page.drawText(title, { x: 64, y: height - 112, size: 24, font: bold, color: brand });
    return page;
  };
  const text = (page, content, y, size = 11.5) => {
    const lines = wrap(content, body, size, width - 128);
    lines.forEach((line, index) => page.drawText(line, { x: 64, y: y - index * size * 1.5, size, font: body, color: ink }));
    return y - lines.length * size * 1.5;
  };

  const summary = section("Resumen del semestre");
  const cards = [
    ["Ventas totales", `S/ ${whole.format(total)}`, "14 % más que en el primer semestre de 2025"],
    ["Tickets emitidos", whole.format(tickets), "Unos 533 tickets por día"],
    ["Ticket promedio", soles(total / tickets), "4 % más que en 2025"],
    ["Local con más ventas", "Miraflores", "40 % de las ventas del semestre"],
  ];
  cards.forEach(([label, value, note], index) => {
    const x = 64 + (index % 2) * 238;
    const y = height - 160 - Math.floor(index / 2) * 128;
    summary.drawRectangle({ x, y: y - 108, width: 226, height: 108, color: hex(0xf4efe8) });
    summary.drawRectangle({ x, y: y - 108, width: 4, height: 108, color: copper });
    summary.drawText(label, { x: x + 18, y: y - 28, size: 10, font: body, color: soft });
    summary.drawText(value, { x: x + 18, y: y - 60, size: 23, font: bold, color: brand });
    summary.drawText(note, { x: x + 18, y: y - 86, size: 9, font: body, color: soft });
  });
  let y = text(summary, `Las ventas del primer semestre sumaron S/ ${whole.format(total)}, un 14 % más que en el mismo periodo de 2025. El crecimiento vino sobre todo del local de Barranco, que en su primer año completo ya aporta el 31 % de las ventas.`, height - 440);
  y = text(summary, "Las bebidas calientes siguen siendo la categoría principal, con más de la mitad de las ventas. Junio fue el mejor mes del semestre gracias a la campaña de invierno.", y - 14);
  text(summary, "En las páginas siguientes están las ventas por mes, por local y por producto, y los próximos pasos que proponemos para el segundo semestre.", y - 14);

  const monthly = section("Ventas por mes");
  const chart = { x: 104, y: 380, width: width - 168, height: 280 };
  const top = 300000;
  for (let step = 0; step <= 6; step += 1) {
    const level = chart.y + (chart.height * step) / 6;
    monthly.drawLine({ start: { x: chart.x, y: level }, end: { x: chart.x + chart.width, y: level }, thickness: step === 0 ? 0.9 : 0.4, color: step === 0 ? soft : rule });
    drawRight(monthly, step === 0 ? "0" : `${(top * step) / 6 / 1000} mil`, { x: chart.x - 8, y: level - 3, font: body, size: 8.5, color: soft });
  }
  const slot = chart.width / months.length;
  months.forEach(([month, value], index) => {
    const barHeight = (value / top) * chart.height;
    const x = chart.x + slot * index + slot * 0.2;
    monthly.drawRectangle({ x, y: chart.y, width: slot * 0.6, height: barHeight, color: index === months.length - 1 ? copper : brand });
    drawCentered(monthly, `${tenths.format(value / 1000)} mil`, { x: x + slot * 0.3, y: chart.y + barHeight + 7, font: bold, size: 9, color: ink });
    drawCentered(monthly, month, { x: x + slot * 0.3, y: chart.y - 17, font: body, size: 10, color: soft });
  });
  monthly.drawText("Ventas en soles", { x: chart.x, y: chart.y + chart.height + 22, size: 9, font: body, color: soft });
  text(monthly, "Las ventas crecieron todos los meses desde marzo. Febrero fue el mes más bajo por las vacaciones de verano, como cada año, y junio cerró con el mejor resultado del semestre.", 320);

  const shops = section("Ventas por local");
  const columns = [64, 270, 370, width - 64];
  const heads = ["Local", "Ventas", "Participación", "Frente a 2025"];
  let row = height - 160;
  shops.drawRectangle({ x: 64, y: row - 30, width: width - 128, height: 30, color: brand });
  heads.forEach((head, index) => (index === 0 ? shops.drawText(head, { x: columns[0] + 10, y: row - 19, size: 10, font: bold, color: cream }) : drawRight(shops, head, { x: columns[index] + (index === 3 ? -10 : 60), y: row - 19, font: bold, size: 10, color: cream })));
  for (const [name, value, growth] of branches) {
    row -= 30;
    shops.drawText(name, { x: columns[0] + 10, y: row - 19, size: 10.5, font: body, color: ink });
    drawRight(shops, `S/ ${whole.format(value)}`, { x: columns[1] + 60, y: row - 19, font: body, size: 10.5 });
    drawRight(shops, `${tenths.format((value / total) * 100)} %`, { x: columns[2] + 60, y: row - 19, font: body, size: 10.5 });
    drawRight(shops, `+${growth} %`, { x: columns[3] - 10, y: row - 19, font: body, size: 10.5 });
    shops.drawLine({ start: { x: 64, y: row - 30 }, end: { x: width - 64, y: row - 30 }, thickness: 0.5, color: rule });
  }
  row -= 30;
  shops.drawText("Total", { x: columns[0] + 10, y: row - 19, size: 10.5, font: bold, color: ink });
  drawRight(shops, `S/ ${whole.format(total)}`, { x: columns[1] + 60, y: row - 19, font: bold, size: 10.5 });
  drawRight(shops, "100 %", { x: columns[2] + 60, y: row - 19, font: bold, size: 10.5 });
  drawRight(shops, "+14 %", { x: columns[3] - 10, y: row - 19, font: bold, size: 10.5 });
  row -= 80;
  shops.drawText("Participación en las ventas del semestre", { x: 64, y: row, size: 11, font: bold, color: ink });
  branches.forEach(([name, value], index) => {
    const share = value / total;
    const barY = row - 40 - index * 42;
    shops.drawText(name, { x: 64, y: barY + 4, size: 10, font: body, color: soft });
    shops.drawRectangle({ x: 150, y: barY, width: 300, height: 16, color: hex(0xf0ebe4) });
    shops.drawRectangle({ x: 150, y: barY, width: 300 * share * 2, height: 16, color: index === 1 ? copper : brand });
    shops.drawText(`${Math.round(share * 100)} %`, { x: 150 + 300 * share * 2 + 8, y: barY + 4, size: 10, font: bold, color: ink });
  });
  text(shops, "Barranco fue el local que más creció: en su primer año completo ya superó a San Isidro y se acerca a Miraflores, sobre todo por las ventas de fin de semana.", row - 190);

  const products = section("Productos más vendidos");
  row = height - 160;
  const productColumns = [64, 96, width - 200, width - 64];
  products.drawRectangle({ x: 64, y: row - 30, width: width - 128, height: 30, color: brand });
  products.drawText("#", { x: productColumns[0] + 10, y: row - 19, size: 10, font: bold, color: cream });
  products.drawText("Producto", { x: productColumns[1] + 10, y: row - 19, size: 10, font: bold, color: cream });
  drawRight(products, "Unidades", { x: productColumns[2] + 40, y: row - 19, font: bold, size: 10, color: cream });
  drawRight(products, "Ventas", { x: productColumns[3] - 10, y: row - 19, font: bold, size: 10, color: cream });
  bestSellers.forEach(([name, units, price], index) => {
    row -= 28;
    if (index % 2 === 1) products.drawRectangle({ x: 64, y: row - 28, width: width - 128, height: 28, color: hex(0xf7f3ee) });
    products.drawText(String(index + 1), { x: productColumns[0] + 10, y: row - 18, size: 10.5, font: bold, color: copper });
    products.drawText(name, { x: productColumns[1] + 10, y: row - 18, size: 10.5, font: body, color: ink });
    drawRight(products, whole.format(units), { x: productColumns[2] + 40, y: row - 18, font: body, size: 10.5 });
    drawRight(products, `S/ ${whole.format(units * price)}`, { x: productColumns[3] - 10, y: row - 18, font: body, size: 10.5 });
  });
  text(products, "Los ocho productos de la tabla explican el 81 % de las ventas del semestre. El capuchino superó al café americano en ventas, aunque el americano sigue siendo el más pedido en unidades.", row - 70);

  const next = section("Próximos pasos");
  const steps = [
    ["Tienda en línea.", "Lanzarla en el segundo semestre para recibir pedidos de oficinas y de eventos."],
    ["Horario extendido en Barranco.", "Atender hasta las 11 p. m. los viernes y sábados desde agosto."],
    ["Compra de café en grano.", "Renegociar el precio con el proveedor para todo 2027."],
    ["Clientes frecuentes.", "Lanzar una tarjeta de puntos en los tres locales."],
  ];
  row = height - 170;
  steps.forEach(([lead, detail], index) => {
    next.drawCircle({ x: 78, y: row + 4, size: 13, color: index === 0 ? copper : brand });
    drawCentered(next, String(index + 1), { x: 78, y: row, font: bold, size: 11, color: cream });
    next.drawText(lead, { x: 104, y: row + 6, size: 12, font: bold, color: ink });
    next.drawText(detail, { x: 104, y: row - 11, size: 11, font: body, color: soft });
    row -= 64;
  });
  text(next, "Si tienes preguntas sobre este informe, escríbele al área de Finanzas.", row - 30);

  return doc.save();
}

const movements = [
  ["02/11", "Depósito de ventas, local Miraflores", 0, 684230],
  ["02/11", "Depósito de ventas, local San Isidro", 0, 491870],
  ["03/11", "Pago a Tostaduría Valle Alto S.A.C.", 745000, 0],
  ["04/11", "Pago de alquiler, local Barranco", 650000, 0],
  ["04/11", "Depósito de ventas, local Barranco", 0, 523610],
  ["06/11", "Abono de ventas con tarjeta", 0, 931245],
  ["07/11", "Pago a Lácteos La Pradera E.I.R.L.", 238060, 0],
  ["09/11", "Comisión de mantenimiento de cuenta", 2500, 0],
  ["11/11", "Depósito de ventas, local Miraflores", 0, 710580],
  ["12/11", "Pago de servicio de luz", 128490, 0],
  ["13/11", "Abono de ventas con billetera digital", 0, 386420],
  ["15/11", "Pago de planilla, primera quincena", 1860000, 0],
  ["15/11", "Abono de ventas con tarjeta", 0, 1028415],
  ["16/11", "Pago a Distribuidora El Trigal S.A.C.", 391240, 0],
  ["18/11", "Pago de impuestos mensuales", 987000, 0],
  ["19/11", "Depósito de ventas, local San Isidro", 0, 560425],
  ["22/11", "Abono de ventas con billetera digital", 0, 412780],
  ["23/11", "Pago de servicio de agua", 64230, 0],
  ["25/11", "Depósito de ventas, local Barranco", 0, 601890],
  ["26/11", "Pago a Estudio Pixel Andino E.I.R.L.", 690000, 0],
  ["27/11", "Abono de ventas con tarjeta", 0, 1104660],
  ["28/11", "Transferencia de Inversiones Patio S.A.C.", 0, 104500],
  ["29/11", "Depósito de ventas, local Miraflores", 0, 789340],
  ["30/11", "Pago de planilla, segunda quincena", 1860000, 0],
  ["30/11", "Impuesto a las transacciones financieras", 1485, 0],
  ["30/11", "Intereses a favor", 0, 1862],
];

async function statement() {
  const doc = await documentOf("Estado de cuenta, noviembre de 2026", new Date("2026-12-01T12:00:00Z"));
  const body = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const [width, height] = A4;
  const page = doc.addPage(A4);
  const opening = 4821540;
  const credits = movements.reduce((sum, item) => sum + item[3], 0);
  const debits = movements.reduce((sum, item) => sum + item[2], 0);
  const closing = opening + credits - debits;
  const cents = (value) => money.format(value / 100);

  page.drawRectangle({ x: 48, y: height - 62, width: 26, height: 26, color: navy });
  page.drawSvgPath("M0 26L9 10L14 17L19 8L26 26Z", { x: 48, y: height - 36, color: hex(0x8fb3d9) });
  page.drawText("Banco Cordillera", { x: 84, y: height - 56, size: 19, font: bold, color: navy });
  drawRight(page, "ESTADO DE CUENTA", { x: width - 48, y: height - 46, font: bold, size: 11, color: navy });
  drawRight(page, "Noviembre de 2026", { x: width - 48, y: height - 60, font: body, size: 9.5, color: soft });

  page.drawRectangle({ x: 48, y: height - 148, width: width - 96, height: 66, color: mist });
  const details = [
    ["Titular", "Café Altura S.A.C.", 64, height - 104],
    ["Producto", "Cuenta corriente en soles", 320, height - 104],
    ["Número de cuenta", "***-***-3456", 64, height - 132],
    ["Período", "Del 01/11/2026 al 30/11/2026", 320, height - 132],
  ];
  for (const [label, value, x, y] of details) {
    page.drawText(label, { x, y: y + 2, size: 7.5, font: body, color: soft });
    page.drawText(value, { x, y: y - 9, size: 9.5, font: bold, color: ink });
  }

  const totals = [
    ["Saldo anterior", opening],
    ["Total de abonos", credits],
    ["Total de cargos", debits],
    ["Saldo final", closing],
  ];
  const boxWidth = (width - 96 - 3 * 10) / 4;
  totals.forEach(([label, value], index) => {
    const x = 48 + index * (boxWidth + 10);
    page.drawRectangle({ x, y: height - 214, width: boxWidth, height: 52, borderColor: hex(0xc9d3e0), borderWidth: 0.8, color: index === 3 ? navy : white });
    page.drawText(label, { x: x + 10, y: height - 180, size: 8, font: body, color: index === 3 ? hex(0xc9d8ea) : soft });
    page.drawText(`S/ ${cents(value)}`, { x: x + 10, y: height - 201, size: 11.5, font: bold, color: index === 3 ? white : ink });
  });

  page.drawText("Movimientos", { x: 48, y: height - 246, size: 11, font: bold, color: navy });
  const right = { charge: 404, credit: 476, balance: width - 56 };
  let y = height - 256;
  page.drawRectangle({ x: 48, y: y - 20, width: width - 96, height: 20, color: navy });
  page.drawText("Fecha", { x: 56, y: y - 14, size: 8.5, font: bold, color: white });
  page.drawText("Descripción", { x: 96, y: y - 14, size: 8.5, font: bold, color: white });
  page.drawText("Operación", { x: 284, y: y - 14, size: 8.5, font: bold, color: white });
  drawRight(page, "Cargos", { x: right.charge, y: y - 14, font: bold, size: 8.5, color: white });
  drawRight(page, "Abonos", { x: right.credit, y: y - 14, font: bold, size: 8.5, color: white });
  drawRight(page, "Saldo", { x: right.balance, y: y - 14, font: bold, size: 8.5, color: white });
  y -= 20;
  const random = seeded(7);
  let balance = opening;
  movements.forEach(([date, description, charge, credit], index) => {
    balance += credit - charge;
    if (index % 2 === 1) page.drawRectangle({ x: 48, y: y - 18, width: width - 96, height: 18, color: hex(0xf5f7fa) });
    page.drawText(date, { x: 56, y: y - 12.5, size: 8.5, font: body, color: ink });
    page.drawText(description, { x: 96, y: y - 12.5, size: 8.5, font: body, color: ink });
    page.drawText(String(1000000 + Math.floor(random() * 8999999)), { x: 284, y: y - 12.5, size: 8.5, font: body, color: soft });
    if (charge) drawRight(page, cents(charge), { x: right.charge, y: y - 12.5, font: body, size: 8.5 });
    if (credit) drawRight(page, cents(credit), { x: right.credit, y: y - 12.5, font: body, size: 8.5 });
    drawRight(page, cents(balance), { x: right.balance, y: y - 12.5, font: body, size: 8.5 });
    y -= 18;
  });
  page.drawLine({ start: { x: 48, y }, end: { x: width - 48, y }, thickness: 0.8, color: navy });
  const notes = wrap("Revisa tus movimientos. Si encuentras alguna diferencia, comunícate con el banco dentro de los 30 días siguientes a la fecha de corte. Este documento es un ejemplo y no tiene valor legal.", body, 7.5, width - 96);
  notes.forEach((line, index) => page.drawText(line, { x: 48, y: 64 - index * 10, size: 7.5, font: body, color: soft }));
  return doc.save();
}

async function request() {
  const doc = await documentOf("Formulario de solicitud", new Date("2026-11-28T15:00:00Z"));
  const body = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const [width, height] = A4;
  const page = doc.addPage(A4);
  const form = doc.getForm();
  const left = 56;
  const full = width - 112;
  drawCentered(page, "FORMULARIO DE SOLICITUD", { x: width / 2, y: height - 72, font: bold, size: 17, color: ink });
  drawCentered(page, "Llena tus datos, describe tu pedido y adjunta los documentos que lo sustentan.", { x: width / 2, y: height - 92, font: body, size: 9.5, color: soft });
  let y = height - 118;
  const section = (title) => {
    y -= 26;
    page.drawRectangle({ x: left, y: y - 6, width: full, height: 22, color: hex(0xefeae3) });
    page.drawText(title, { x: left + 8, y: y + 1, size: 10, font: bold, color: ink });
    y -= 14;
  };
  const field = (name, x, fieldWidth, lines = 1) => {
    page.drawText(name, { x, y: y - 12, size: 8.5, font: body, color: soft });
    const boxHeight = lines === 1 ? 20 : 15 * lines + 8;
    const input = form.createTextField(name);
    if (lines > 1) input.enableMultiline();
    input.addToPage(page, { x, y: y - 18 - boxHeight, width: fieldWidth, height: boxHeight, font: body, borderWidth: 0.8, borderColor: hex(0xb9b1a6), backgroundColor: white });
    input.setFontSize(10);
    return 18 + boxHeight + 8;
  };
  const row = (...cells) => {
    const used = Math.max(...cells.map(([name, x, fieldWidth, lines]) => field(name, x, fieldWidth, lines)));
    y -= used;
  };
  const half = (full - 16) / 2;
  section("1. Datos de quien presenta la solicitud");
  row(["Nombres y apellidos", left, full]);
  row(["Tipo y número de documento", left, half], ["Teléfono", left + half + 16, half]);
  row(["Correo electrónico", left, full]);
  row(["Dirección", left, full]);
  section("2. Pedido");
  row(["Asunto", left, full]);
  row(["Detalle del pedido", left, full, 6]);
  section("3. Documentos que adjunta");
  y -= 8;
  for (const name of ["Copia del documento de identidad", "Recibo o comprobante de pago"]) {
    const box = form.createCheckBox(name);
    box.addToPage(page, { x: left + 4, y: y - 14, width: 12, height: 12, borderWidth: 0.8, borderColor: hex(0xb9b1a6), backgroundColor: white });
    page.drawText(name, { x: left + 24, y: y - 11, size: 10, font: body, color: ink });
    y -= 22;
  }
  const other = form.createCheckBox("Otros documentos");
  other.addToPage(page, { x: left + 4, y: y - 14, width: 12, height: 12, borderWidth: 0.8, borderColor: hex(0xb9b1a6), backgroundColor: white });
  page.drawText("Otros:", { x: left + 24, y: y - 11, size: 10, font: body, color: ink });
  const detail = form.createTextField("Otros documentos que adjunta");
  detail.addToPage(page, { x: left + 64, y: y - 17, width: full - 64, height: 18, font: body, borderWidth: 0, backgroundColor: white });
  page.drawLine({ start: { x: left + 64, y: y - 17 }, end: { x: left + full, y: y - 17 }, thickness: 0.6, color: hex(0xb9b1a6) });
  y -= 22;
  section("4. Firma");
  const signatureTop = y;
  row(["Lugar y fecha", left, half]);
  page.drawLine({ start: { x: left + half + 40, y: signatureTop - 38 }, end: { x: left + full - 24, y: signatureTop - 38 }, thickness: 0.7, color: ink });
  drawCentered(page, "Firma de quien presenta la solicitud", { x: left + (half + 40 + full - 24) / 2, y: signatureTop - 51, font: body, size: 8.5, color: soft });
  form.updateFieldAppearances(body);
  return doc.save();
}

async function scanned() {
  const doc = await documentOf("Contrato de arrendamiento", new Date("2025-02-20T15:00:00Z"));
  const image = await doc.embedJpg(readFileSync(join(work, "escaneo.jpg")));
  const page = doc.addPage(A4);
  page.drawImage(image, { x: 0, y: 0, width: A4[0], height: A4[1] });
  return doc.save();
}

function restricted(bytes) {
  const doc = mupdf.Document.openDocument(bytes, "application/pdf");
  const pdf = doc.asPDF();
  pdf.setMetaData("info:Title", "Contrato de prestación de servicios (protegido)");
  const saved = pdf.saveToBuffer("encrypt=aes-256,owner-password=altura-2026-solo-lectura,user-password=,permissions=-3904,compress=yes,garbage=compact").asUint8Array().slice();
  doc.destroy();
  return saved;
}

const shops = [
  ["Miraflores", 1.3],
  ["Barranco", 1.05],
  ["San Isidro", 0.95],
];

const menu = [
  ["Café americano", "Bebidas calientes", 8.5, 34],
  ["Capuchino", "Bebidas calientes", 11, 30],
  ["Latte", "Bebidas calientes", 12, 21],
  ["Chocolate caliente", "Bebidas calientes", 12.5, 9],
  ["Jugo de naranja", "Bebidas frías", 10, 10],
  ["Limonada de hierbabuena", "Bebidas frías", 9.5, 8],
  ["Croissant de mantequilla", "Panadería", 7.5, 27],
  ["Empanada de pollo", "Salados", 9, 15],
  ["Sándwich de jamón y queso", "Salados", 15.5, 12],
  ["Torta de chocolate", "Postres", 14, 11],
  ["Alfajor de maicena", "Postres", 4.5, 14],
];

function sales(days, perShop, seed) {
  const random = seeded(seed);
  const rows = [];
  for (const day of days) {
    const weekend = [0, 6].includes(new Date(Date.UTC(2026, 10, day)).getUTCDay()) ? 1.25 : 1;
    for (const [shop, size] of shops) {
      const picked = menu.map((item, index) => [random(), index]).sort((a, b) => a[0] - b[0]).slice(0, perShop).map(([, index]) => menu[index]).sort((a, b) => menu.indexOf(a) - menu.indexOf(b));
      for (const [product, category, price, base] of picked) {
        const quantity = Math.max(1, Math.round(base * size * weekend * (0.7 + random() * 0.6)));
        rows.push({ day, shop, product, category, quantity, price, total: Math.round(quantity * price * 100) / 100 });
      }
    }
  }
  return rows;
}

function salesCsv() {
  const rows = sales([2, 3], 6, 11);
  const head = "Fecha,Local,Producto,Categoría,Cantidad,Precio unitario,Total";
  const lines = rows.map((item) => [`2026-11-${String(item.day).padStart(2, "0")}`, item.shop, item.product, item.category, item.quantity, item.price.toFixed(2), item.total.toFixed(2)].join(","));
  return `${[head, ...lines].join("\n")}\n`;
}

function salesXlsx() {
  const rows = sales(
    Array.from({ length: 30 }, (_, index) => index + 1),
    5,
    23,
  );
  const serial = (day) => (Date.UTC(2026, 10, day) - Date.UTC(1899, 11, 30)) / 86400000;
  const detail = {
    name: "Ventas de noviembre",
    columns: [
      { header: "Fecha", kind: "date", width: 12 },
      { header: "Local", kind: "text", width: 14 },
      { header: "Producto", kind: "text", width: 28 },
      { header: "Categoría", kind: "text", width: 18 },
      { header: "Cantidad", kind: "number", width: 10 },
      { header: "Precio unitario", kind: "money", width: 15 },
      { header: "Total", kind: "money", width: 12 },
    ],
    rows: rows.map((item) => [{ value: serial(item.day), format: "dd/mm/yyyy" }, item.shop, item.product, item.category, item.quantity, item.price, item.total]),
  };
  const byShop = shops.map(([shop]) => {
    const own = rows.filter((item) => item.shop === shop);
    return [shop, own.reduce((sum, item) => sum + item.quantity, 0), Math.round(own.reduce((sum, item) => sum + item.total, 0) * 100) / 100];
  });
  const summary = {
    name: "Resumen por local",
    columns: [
      { header: "Local", kind: "text", width: 14 },
      { header: "Unidades", kind: "number", width: 12 },
      { header: "Ventas", kind: "money", width: 14 },
    ],
    rows: [...byShop, ["Total", byShop.reduce((sum, item) => sum + item[1], 0), Math.round(byShop.reduce((sum, item) => sum + item[2], 0) * 100) / 100]],
  };
  return writeXlsx([detail, summary]);
}

const expenses = `Fecha,Concepto,Monto
2026-03-01,Uber viaje oficina,28.50
2026-03-02,Amazon Web Services nube,420.00
2026-03-03,Supermercado Wong compra,185.40
2026-03-04,Cabify aeropuerto,62.00
2026-03-05,Cloudflare Pro mensual,80.00
2026-03-06,Restaurante almuerzo equipo,142.00
2026-03-07,SUNAT pago impuestos,510.00
2026-03-08,Luz del Sur recibo,195.80
2026-03-09,Figma suscripcion anual,150.00
2026-03-10,Pago proveedor externo,310.00
`;

function writeWave(file, samples) {
  const data = Buffer.alloc(44 + samples.length * 2);
  data.write("RIFF", 0, "ascii");
  data.writeUInt32LE(36 + samples.length * 2, 4);
  data.write("WAVEfmt ", 8, "ascii");
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36, "ascii");
  data.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((value, index) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value)) * 32767), 44 + index * 2));
  writeFileSync(file, data);
}

function silence(seconds) {
  return new Float32Array(Math.round(seconds * rate));
}

function place(track, sound, seconds, gain = 1) {
  const start = Math.round(seconds * rate);
  if (start + sound.length > track.length) throw new Error("El sonido no cabe en la pista");
  sound.forEach((value, index) => {
    track[start + index] += value * gain;
  });
}

function noise(length, seed, { cutoff, level, brown = false, swell }) {
  const random = seeded(seed);
  const samples = new Float32Array(length);
  const smoothing = 1 - Math.exp((-2 * Math.PI * cutoff) / rate);
  let low = 0;
  let walk = 0;
  let energy = 0;
  for (let index = 0; index < length; index += 1) {
    const white = random() * 2 - 1;
    walk = brown ? walk * 0.995 + white * 0.08 : white;
    low += smoothing * (walk - low);
    samples[index] = low;
    energy += low * low;
  }
  const scale = level / Math.sqrt(energy / length);
  for (let index = 0; index < length; index += 1) {
    const time = index / rate;
    samples[index] *= scale * (swell ? swell(time) : 1);
  }
  return samples;
}

function mix(track, layer) {
  layer.forEach((value, index) => {
    track[index] += value;
  });
}

function finish(track, peak = 0.89) {
  const fade = Math.round(0.03 * rate);
  for (let index = 0; index < fade; index += 1) {
    track[index] *= index / fade;
    track[track.length - 1 - index] *= index / fade;
  }
  const loudest = track.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  return track.map((value) => (value * peak) / loudest);
}

function encode(samples, file, bitrate) {
  const wave = join(work, "mezcla.wav");
  writeWave(wave, samples);
  run("afconvert", ["-f", "m4af", "-d", "aac", "-b", String(bitrate), wave, file]);
}

function tone(frequency, seconds) {
  const samples = new Float32Array(Math.round(seconds * rate));
  for (let index = 0; index < samples.length; index += 1) {
    const time = index / rate;
    const envelope = Math.min(1, time / 0.008) * Math.exp(-3.2 * time);
    const phase = 2 * Math.PI * frequency * time;
    samples[index] = envelope * (Math.sin(phase) + 0.28 * Math.sin(2 * phase) + 0.08 * Math.sin(3 * phase));
  }
  return samples;
}

function tune(notes, beat) {
  const ring = 1;
  const track = silence(notes.length * beat + ring);
  notes.forEach((note, index) => {
    place(track, tone(440 * 2 ** ((note - 69) / 12), ring), index * beat, 0.3);
  });
  return track;
}

function melodyNote(notes, beat, file) {
  const music = tune(notes, beat);
  const track = silence(music.length / rate + 0.7);
  place(track, music, 0.35);
  mix(track, noise(track.length, 3, { cutoff: 3000, level: 0.0015 }));
  encode(finish(track), file, 48000);
}

function soundtrack(notes, beat, seconds, at, seed, file) {
  const music = tune(notes, beat);
  const track = silence(seconds);
  place(track, music, at, 0.6 / music.reduce((max, value) => Math.max(max, Math.abs(value)), 0));
  mix(track, noise(track.length, seed, { cutoff: 380, level: 0.035, brown: true, swell: (time) => 0.75 + 0.25 * Math.sin(time * 2.1) }));
  mix(track, noise(track.length, seed + 1, { cutoff: 5000, level: 0.006 }));
  encode(finish(track, 0.8), file, 64000);
}

const texts = {
  receipt: {
    header: ["CAFÉ ALTURA", "Cafetería y pastelería", "Av. Grau 318, Barranco, Lima"],
    number: "RECIBO N.° 001-000482",
    fields: [
      ["Fecha:", "28/11/2026"],
      ["Cliente:", "Inversiones Patio S.A.C."],
      ["Atendió:", "Lucía Mendoza"],
    ],
    items: [
      ["Descripción", "Importe"],
      ["Desayuno buffet para 20 personas", "S/ 700.00"],
      ["Café pasado, 3 termos de 2 litros", "S/ 105.00"],
      ["Bocaditos dulces, un ciento", "S/ 180.00"],
      ["Movilidad y montaje", "S/ 60.00"],
    ],
    total: ["TOTAL", "S/ 1,045.00"],
    words: "Son: mil cuarenta y cinco y 00/100 soles",
    payment: "Forma de pago: transferencia bancaria",
    signature: "Recibí conforme",
    stamp: "PAGADO",
  },
  scan: {
    title: "CONTRATO DE ARRENDAMIENTO DE LOCAL COMERCIAL",
    paragraphs: [
      "Conste por el presente documento el contrato de arrendamiento que celebran, de una parte, Inversiones Malecón S.A.C., a quien en adelante se denominará LA ARRENDADORA, y, de la otra parte, Café Altura S.A.C., a quien en adelante se denominará LA ARRENDATARIA, en los términos siguientes:",
      "PRIMERA. LA ARRENDADORA es propietaria del local comercial ubicado en Av. Grau 318, Barranco, Lima, de 120 metros cuadrados, que da en arrendamiento a LA ARRENDATARIA para el funcionamiento de una cafetería.",
      "SEGUNDA. El plazo del arrendamiento es de tres (3) años, desde el 1 de marzo de 2025 hasta el 28 de febrero de 2028.",
      "TERCERA. La renta mensual es de S/ 6,500.00 (seis mil quinientos y 00/100 soles), que LA ARRENDATARIA pagará por adelantado dentro de los primeros cinco (5) días de cada mes.",
      "CUARTA. LA ARRENDATARIA entrega como garantía el equivalente a dos (2) meses de renta, que se le devolverá al terminar el contrato, después de verificar el estado del local.",
      "QUINTA. LA ARRENDATARIA podrá hacer mejoras en el local con autorización escrita de LA ARRENDADORA. Las mejoras quedarán en beneficio del inmueble, sin derecho a reembolso.",
      "SEXTA. Los servicios de luz y agua, y los arbitrios municipales, serán pagados por LA ARRENDATARIA mientras dure el contrato.",
      "En señal de conformidad, las partes firman el presente documento en Lima, el 20 de febrero de 2025.",
    ],
    signatures: ["LA ARRENDADORA", "LA ARRENDATARIA"],
  },
};

mkdirSync(output, { recursive: true });
for (const name of readdirSync(output)) rmSync(join(output, name), { recursive: true, force: true });

const wifi = QRCode.create("WIFI:T:WPA;S:CafeAltura-Clientes;P:altura2026cafe;;", { errorCorrectionLevel: "M" });
texts.card = {
  brand: "CAFÉ ALTURA",
  title: "Wi-Fi para clientes",
  network: "Red: CafeAltura-Clientes",
  hint: "Escanea el código con la cámara de tu celular",
  size: wifi.modules.size,
  cells: Array.from(wifi.modules.data, (cell) => (cell ? "1" : "0")).join(""),
};
writeFileSync(join(work, "textos.json"), JSON.stringify(texts));

melodyNote([72, 76, 79, 81, 79, 76, 74, 72, 74, 76, 79, 76, 74, 72, 67, 72], 0.42, join(output, "melodia.m4a"));
melodyNote([60, 64, 67, 72, 57, 60, 64, 69, 53, 57, 60, 65, 55, 59, 62, 67, 60], 0.26, join(output, "acordes.m4a"));
soundtrack([67, 72, 76, 74, 72, 67], 0.45, 4.5, 0.6, 21, join(work, "atardecer.m4a"));
soundtrack([69, 72, 76, 79, 76], 0.4, 3.5, 0.35, 31, join(work, "ciudad.m4a"));

const helper = join(work, "samples");
run("swiftc", ["-O", "-suppress-warnings", "-o", helper, join(root, "scripts", "samples.swift")]);
run(helper, [output, work]);
for (const name of ["atardecer.mp4", "ciudad.mp4"]) copyFileSync(join(work, name), join(output, name));

const agreement = await contract(false);
save("contrato.pdf", agreement);
save("contrato-revisado.pdf", await contract(true));
save("contrato-restringido.pdf", restricted(agreement));
save("contrato-escaneado.pdf", await scanned());
save("anexo.pdf", await annex());
save("informe.pdf", await report());
save("estado-de-cuenta.pdf", await statement());
save("solicitud.pdf", await request());
save("ventas.csv", salesCsv());
save("ventas.xlsx", salesXlsx());
save("presupuesto.xlsx", budgetXlsx());
save("gastos.csv", expenses);
save("logo.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="116" fill="#3b2418"/><path d="${logo.mountains}" fill="#c8743a"/><path d="${logo.snow}" fill="#f6e7d4"/><path d="${logo.handle}" fill="none" stroke="#f6e7d4" stroke-width="26" stroke-linecap="round"/><path d="${logo.cup}" fill="#f6e7d4"/></svg>\n`);

for (const [source, name] of [
  ["pe-factura.xml", "factura-peru.xml"],
  ["mx-ingreso-40.xml", "cfdi-mexico.xml"],
  ["co-factura.xml", "factura-colombia.xml"],
  ["br-nfe-proc.xml", "nfe-brasil.xml"],
  ["cl-envio-dte.xml", "factura-chile.xml"],
  ["ec-autorizacion-factura.xml", "factura-ecuador.xml"],
]) {
  copyFileSync(join(invoices, source), join(output, name));
}

rmSync(work, { recursive: true, force: true });

let total = 0;
for (const name of readdirSync(output).sort()) {
  const size = statSync(join(output, name)).size;
  total += size;
  console.log(`${name.padEnd(28)}${(size / 1024).toFixed(1).padStart(9)} KB`);
}
console.log(`${"Total".padEnd(28)}${(total / 1024).toFixed(1).padStart(9)} KB`);
if (total > budget) throw new Error(`Los ejemplos pesan ${(total / 1048576).toFixed(2)} MB y el límite es 3 MB`);
