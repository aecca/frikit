import { type PDFFont, PDFDocument, type RGB, rgb, StandardFonts } from "pdf-lib";
import { fileSlug } from "~/lib/files";
import { charsetOf, printableText, wrapText } from "~/lib/pdf-text";
import { recordOf, textOf } from "~/lib/stored";

export const cvStyles = ["classic", "modern", "executive"] as const;
export type CvStyle = (typeof cvStyles)[number];

export const accents = [
  { name: "graphite", hex: "#1f2937" },
  { name: "blue", hex: "#1d4ed8" },
  { name: "teal", hex: "#0f766e" },
  { name: "rust", hex: "#9a3412" },
  { name: "violet", hex: "#6d28d9" },
] as const;
export type AccentName = (typeof accents)[number]["name"];

export type CvExperience = { id: string; role: string; company: string; period: string; highlights: string };
export type CvEducation = { id: string; degree: string; school: string; period: string };

export type CvData = {
  style: CvStyle;
  accent: AccentName;
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  summary: string;
  skills: string;
  languages: string;
  experience: CvExperience[];
  education: CvEducation[];
};

export type CvLabels = { title: string; summary: string; experience: string; education: string; skills: string; languages: string };

export function blankExperience(id: string): CvExperience {
  return { id, role: "", company: "", period: "", highlights: "" };
}

export function blankEducation(id: string): CvEducation {
  return { id, degree: "", school: "", period: "" };
}

export const emptyCv: CvData = {
  style: "modern",
  accent: "blue",
  fullName: "",
  headline: "",
  email: "",
  phone: "",
  location: "",
  website: "",
  summary: "",
  skills: "",
  languages: "",
  experience: [blankExperience("experience-0")],
  education: [blankEducation("education-0")],
};

function entries(value: unknown) {
  return Array.isArray(value) ? value.slice(0, 40).map(recordOf) : [];
}

export function readCv(raw: unknown): CvData {
  const value = recordOf(raw);
  const experience = entries(value.experience).map((item, index) => ({
    id: textOf(item.id, 80) || `experience-${index}`,
    role: textOf(item.role, 300),
    company: textOf(item.company, 300),
    period: textOf(item.period, 120),
    highlights: textOf(item.highlights),
  }));
  const education = entries(value.education).map((item, index) => ({
    id: textOf(item.id, 80) || `education-${index}`,
    degree: textOf(item.degree, 300),
    school: textOf(item.school, 300),
    period: textOf(item.period, 120),
  }));
  return {
    style: cvStyles.find((style) => style === value.style) ?? emptyCv.style,
    accent: accents.find((accent) => accent.name === value.accent)?.name ?? emptyCv.accent,
    fullName: textOf(value.fullName, 300),
    headline: textOf(value.headline, 300),
    email: textOf(value.email, 300),
    phone: textOf(value.phone, 120),
    location: textOf(value.location, 300),
    website: textOf(value.website, 300),
    summary: textOf(value.summary),
    skills: textOf(value.skills),
    languages: textOf(value.languages),
    experience: experience.length > 0 ? experience : emptyCv.experience,
    education: education.length > 0 ? education : emptyCv.education,
  };
}

export function cvTexts(cv: CvData) {
  return [
    cv.fullName,
    cv.headline,
    cv.email,
    cv.phone,
    cv.location,
    cv.website,
    cv.summary,
    cv.skills,
    cv.languages,
    ...cv.experience.flatMap((item) => [item.role, item.company, item.period, item.highlights]),
    ...cv.education.flatMap((item) => [item.degree, item.school, item.period]),
  ];
}

export function isBlankCv(cv: CvData) {
  return cvTexts(cv).every((text) => text.trim() === "");
}

export function cvFileName(fullName: string, prefix: string) {
  const slug = fileSlug(fullName);
  return slug ? `${prefix}-${slug}.pdf` : `${prefix}.pdf`;
}

export function listItems(text: string) {
  const items: string[] = [];
  let depth = 0;
  let current = "";
  for (const character of text) {
    if (character === "(" || character === "[") depth += 1;
    if ((character === ")" || character === "]") && depth > 0) depth -= 1;
    if ((character === "," && depth === 0) || character === "\n") {
      items.push(current);
      current = "";
    } else current += character;
  }
  items.push(current);
  return items.map((item) => item.replace(/\s+/g, " ").trim()).filter(Boolean);
}

export function bulletItems(text: string) {
  return text
    .split("\n")
    .map((line) => line.replace(/^\s*[-•*·–—]\s*/, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export function paragraphs(text: string) {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function colorOf(hex: string): RGB {
  return rgb(Number.parseInt(hex.slice(1, 3), 16) / 255, Number.parseInt(hex.slice(3, 5), 16) / 255, Number.parseInt(hex.slice(5, 7), 16) / 255);
}

const pageWidth = 595.28;
const pageHeight = 841.89;
const margin = 48;
const contentWidth = pageWidth - margin * 2;
const ink = rgb(0.12, 0.12, 0.13);
const muted = rgb(0.4, 0.41, 0.44);
const rule = rgb(0.84, 0.85, 0.87);

type Line = { text: string; size: number; font: PDFFont; color: RGB; x?: number; step: number };

export async function generateCvPdf(data: CvData, labels: CvLabels, lang: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const classic = data.style === "classic";
  const regular = await doc.embedFont(classic ? StandardFonts.TimesRoman : StandardFonts.Helvetica);
  const bold = await doc.embedFont(classic ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold);
  const charset = charsetOf(regular);
  const print = (text: string) => printableText(text, charset).replace(/\s+/g, " ").trim();
  const accent = colorOf(accents.find((item) => item.name === data.accent)?.hex ?? accents[1].hex);
  const strong = classic ? ink : accent;

  doc.setTitle(print(data.fullName) || labels.title);
  doc.setLanguage(lang);
  doc.setCreator("frikit.app");

  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  function room(height: number) {
    if (y - height >= margin) return;
    page = doc.addPage([pageWidth, pageHeight]);
    y = pageHeight - margin;
  }

  function draw(line: Line) {
    page.drawText(line.text, { x: line.x ?? margin, y, size: line.size, font: line.font, color: line.color });
    y -= line.step;
  }

  function block(text: string, size: number, font: PDFFont, color: RGB, step: number, width = contentWidth, x = margin) {
    return wrapText(print(text), font, size, width).map((line): Line => ({ text: line, size, font, color, x, step }));
  }

  function heading(title: string, following: number) {
    room(32 + following);
    page.drawText(print(title.toLocaleUpperCase(lang)), { x: margin, y, size: 10, font: bold, color: strong });
    y -= 5;
    page.drawLine({ start: { x: margin, y }, end: { x: pageWidth - margin, y }, thickness: 0.6, color: rule });
    y -= 14;
  }

  function entry(title: string, period: string, subtitle: string, titleSize: number) {
    const when = print(period);
    const whenWidth = when ? regular.widthOfTextAtSize(when, 9.2) : 0;
    const beside = when !== "" && whenWidth <= contentWidth * 0.45;
    const titleLines = block(title, titleSize, bold, ink, 14, contentWidth - (beside ? whenWidth + 14 : 0));
    const lines = titleLines.length > 0 || !beside ? titleLines : [{ text: "", size: titleSize, font: bold, color: ink, step: 14 }];
    const below = [...(beside ? [] : block(period, 9.2, regular, muted, 13)), ...block(subtitle, 9.8, regular, muted, 13)];
    room((lines.length + below.length) * 14 + 14);
    lines.forEach((line, index) => {
      if (index === 0 && beside) page.drawText(when, { x: pageWidth - margin - whenWidth, y, size: 9.2, font: regular, color: muted });
      draw(line);
    });
    below.forEach(draw);
  }

  if (data.style === "executive") {
    page.drawRectangle({ x: 0, y: pageHeight - 10, width: pageWidth, height: 10, color: accent });
    y = pageHeight - 52;
  }

  const nameSize = data.style === "modern" ? 23 : 21;
  const nameLines = block(data.fullName, nameSize, bold, strong, nameSize * 1.1);
  nameLines.forEach((line, index) => draw(index === nameLines.length - 1 ? { ...line, step: 20 } : line));
  for (const line of block(data.headline, 11.5, regular, muted, 16)) draw(line);
  const contact = [data.email, data.phone, data.location, data.website].map(print).filter(Boolean).join(" · ");
  for (const line of block(contact, 9.2, regular, muted, 13)) draw(line);

  y -= 6;
  page.drawLine({
    start: { x: margin, y },
    end: { x: pageWidth - margin, y },
    thickness: data.style === "modern" ? 1.6 : 0.8,
    color: classic ? rule : accent,
  });
  y -= 18;

  const summary = paragraphs(data.summary).map((paragraph) => block(paragraph, 10, regular, ink, 14));
  if (summary.length > 0) {
    heading(labels.summary, 14);
    summary.forEach((lines, index) => {
      if (index > 0) y -= 5;
      for (const line of lines) {
        room(14);
        draw(line);
      }
    });
    y -= 10;
  }

  const jobs = data.experience.filter((item) => [item.role, item.company, item.period, item.highlights].some((text) => text.trim()));
  if (jobs.length > 0) {
    heading(labels.experience, 42);
    for (const job of jobs) {
      entry(job.role, job.period, job.company, 10.8);
      for (const bullet of bulletItems(job.highlights)) {
        block(bullet, 9.6, regular, ink, 13.5, contentWidth - 14, margin + 14).forEach((line, index) => {
          room(14);
          if (index === 0) page.drawText("•", { x: margin + 3, y, size: 9.6, font: bold, color: strong });
          draw(line);
        });
      }
      y -= 8;
    }
  }

  const studies = data.education.filter((item) => [item.degree, item.school, item.period].some((text) => text.trim()));
  if (studies.length > 0) {
    heading(labels.education, 30);
    for (const study of studies) {
      entry(study.degree, study.period, study.school, 10.4);
      y -= 6;
    }
  }

  for (const [title, text] of [
    [labels.skills, data.skills],
    [labels.languages, data.languages],
  ] as const) {
    const items = listItems(text).map(print).filter(Boolean);
    if (items.length === 0) continue;
    heading(title, 14);
    for (const line of block(items.join(" · "), 9.8, regular, ink, 14)) {
      room(14);
      draw(line);
    }
    y -= 8;
  }

  return doc.save();
}
