import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";

export type CvStyle = "classic" | "modern" | "executive";

export type CvExperience = {
  id: string;
  role: string;
  company: string;
  period: string;
  highlights: string; // newline-separated bullets
};

export type CvEducation = {
  id: string;
  degree: string;
  school: string;
  period: string;
};

export type CvData = {
  style: CvStyle;
  accentHex: string;
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  summary: string;
  skills: string; // comma-separated
  languages: string; // comma-separated
  experience: CvExperience[];
  education: CvEducation[];
};

export type CvSectionLabels = {
  summary: string;
  experience: string;
  education: string;
  skills: string;
  languages: string;
};

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(clean)) return [0.12, 0.25, 0.45];
  return [
    Number.parseInt(clean.slice(0, 2), 16) / 255,
    Number.parseInt(clean.slice(2, 4), 16) / 255,
    Number.parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function safeAnsi(text: string): string {
  // pdf-lib StandardFonts use WinAnsi; replace unsupported glyphs cleanly so PDF generation never throws
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "-")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const clean = safeAnsi(text);
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function generateCvPdf(data: CvData, labels: CvSectionLabels): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(safeAnsi(data.fullName || "CV"));
  doc.setCreator("frikit.app");

  const fontRegular = await doc.embedFont(data.style === "classic" ? StandardFonts.TimesRoman : StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(data.style === "classic" ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const marginX = 48;
  const contentWidth = pageWidth - marginX * 2;
  const [ar, ag, ab] = hexToRgbTuple(data.accentHex);
  const accent = rgb(ar, ag, ab);
  const ink = rgb(0.12, 0.12, 0.13);
  const muted = rgb(0.4, 0.41, 0.44);
  const rule = rgb(0.84, 0.85, 0.87);

  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - 48;

  const ensureSpace = (needed: number) => {
    if (y - needed < 48) {
      page = doc.addPage([pageWidth, pageHeight]);
      y = pageHeight - 48;
    }
  };

  // Optional executive top bar
  if (data.style === "executive") {
    page.drawRectangle({ x: 0, y: pageHeight - 10, width: pageWidth, height: 10, color: accent });
    y = pageHeight - 52;
  }

  // Name + Headline + Contact
  const nameText = safeAnsi(data.fullName || "Nombre Apellido");
  const nameSize = data.style === "modern" ? 23 : 21;
  page.drawText(nameText, {
    x: marginX,
    y,
    size: nameSize,
    font: fontBold,
    color: data.style === "classic" ? ink : accent,
  });
  y -= 20;

  if (data.headline.trim()) {
    page.drawText(safeAnsi(data.headline), { x: marginX, y, size: 11.5, font: fontRegular, color: muted });
    y -= 16;
  }

  const contactParts = [data.email, data.phone, data.location, data.website].map(safeAnsi).filter(Boolean);
  if (contactParts.length > 0) {
    for (const line of wrapText(contactParts.join("  |  "), fontRegular, 9.2, contentWidth)) {
      page.drawText(line, { x: marginX, y, size: 9.2, font: fontRegular, color: muted });
      y -= 13;
    }
  }

  y -= 6;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: data.style === "modern" ? 1.6 : 0.8,
    color: data.style === "classic" ? rule : accent,
  });
  y -= 18;

  const drawHeading = (title: string) => {
    ensureSpace(34);
    page.drawText(safeAnsi(title).toUpperCase(), {
      x: marginX,
      y,
      size: 10,
      font: fontBold,
      color: data.style === "classic" ? ink : accent,
    });
    y -= 5;
    page.drawLine({ start: { x: marginX, y }, end: { x: pageWidth - marginX, y }, thickness: 0.6, color: rule });
    y -= 14;
  };

  // Summary
  if (data.summary.trim()) {
    drawHeading(labels.summary);
    for (const line of wrapText(data.summary, fontRegular, 10, contentWidth)) {
      ensureSpace(15);
      page.drawText(line, { x: marginX, y, size: 10, font: fontRegular, color: ink });
      y -= 14;
    }
    y -= 10;
  }

  // Experience
  const validExp = data.experience.filter((e) => e.role.trim() || e.company.trim());
  if (validExp.length > 0) {
    drawHeading(labels.experience);
    for (const exp of validExp) {
      ensureSpace(44);
      const roleLine = safeAnsi(exp.role);
      const periodLine = safeAnsi(exp.period);
      page.drawText(roleLine, { x: marginX, y, size: 10.8, font: fontBold, color: ink });
      if (periodLine) {
        const pw = fontRegular.widthOfTextAtSize(periodLine, 9.2);
        page.drawText(periodLine, { x: pageWidth - marginX - pw, y, size: 9.2, font: fontRegular, color: muted });
      }
      y -= 14;
      if (exp.company.trim()) {
        page.drawText(safeAnsi(exp.company), { x: marginX, y, size: 9.8, font: fontRegular, color: muted });
        y -= 13;
      }
      const bullets = exp.highlights
        .split(/\r?\n/)
        .map((b) => b.replace(/^[-•*]\s*/, "").trim())
        .filter(Boolean);
      for (const bullet of bullets) {
        const wrapped = wrapText(bullet, fontRegular, 9.6, contentWidth - 14);
        wrapped.forEach((line, idx) => {
          ensureSpace(14);
          if (idx === 0) page.drawText("-", { x: marginX + 3, y, size: 9.6, font: fontBold, color: accent });
          page.drawText(line, { x: marginX + 14, y, size: 9.6, font: fontRegular, color: ink });
          y -= 13.5;
        });
      }
      y -= 8;
    }
  }

  // Education
  const validEdu = data.education.filter((e) => e.degree.trim() || e.school.trim());
  if (validEdu.length > 0) {
    drawHeading(labels.education);
    for (const edu of validEdu) {
      ensureSpace(32);
      page.drawText(safeAnsi(edu.degree), { x: marginX, y, size: 10.4, font: fontBold, color: ink });
      const periodLine = safeAnsi(edu.period);
      if (periodLine) {
        const pw = fontRegular.widthOfTextAtSize(periodLine, 9.2);
        page.drawText(periodLine, { x: pageWidth - marginX - pw, y, size: 9.2, font: fontRegular, color: muted });
      }
      y -= 14;
      if (edu.school.trim()) {
        page.drawText(safeAnsi(edu.school), { x: marginX, y, size: 9.6, font: fontRegular, color: muted });
        y -= 14;
      }
      y -= 4;
    }
  }

  // Skills
  if (data.skills.trim()) {
    drawHeading(labels.skills);
    const items = data.skills
      .split(",")
      .map((s) => safeAnsi(s))
      .filter(Boolean)
      .join("  ·  ");
    for (const line of wrapText(items, fontRegular, 9.8, contentWidth)) {
      ensureSpace(14);
      page.drawText(line, { x: marginX, y, size: 9.8, font: fontRegular, color: ink });
      y -= 14;
    }
    y -= 8;
  }

  // Languages
  if (data.languages.trim()) {
    drawHeading(labels.languages);
    const items = data.languages
      .split(",")
      .map((s) => safeAnsi(s))
      .filter(Boolean)
      .join("  ·  ");
    for (const line of wrapText(items, fontRegular, 9.8, contentWidth)) {
      ensureSpace(14);
      page.drawText(line, { x: marginX, y, size: 9.8, font: fontRegular, color: ink });
      y -= 14;
    }
  }

  return doc.save();
}
