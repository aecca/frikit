import type { Lang } from "./paths";

export type PdfProblem = "protected" | "broken";

export const pdfProblems: Record<Lang, Record<PdfProblem, string>> = {
  es: { protected: "Tiene contraseña o está protegido.", broken: "No se pudo abrir: el archivo está dañado." },
  pt: { protected: "Tem senha ou está protegido.", broken: "Não foi possível abrir: o arquivo está danificado." },
  en: { protected: "It has a password or is protected.", broken: "It could not be opened: the file is damaged." },
};
