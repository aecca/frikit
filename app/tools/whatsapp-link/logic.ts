export type CountryOption = { code: string; dial: string; name: string };

export const countryDialCodes: CountryOption[] = [
  { code: "PE", dial: "51", name: "Perú (+51)" },
  { code: "MX", dial: "52", name: "México (+52)" },
  { code: "CO", dial: "57", name: "Colombia (+57)" },
  { code: "AR", dial: "54", name: "Argentina (+54)" },
  { code: "CL", dial: "56", name: "Chile (+56)" },
  { code: "EC", dial: "593", name: "Ecuador (+593)" },
  { code: "UY", dial: "598", name: "Uruguay (+598)" },
  { code: "BR", dial: "55", name: "Brasil (+55)" },
  { code: "BO", dial: "591", name: "Bolivia (+591)" },
  { code: "PY", dial: "595", name: "Paraguay (+595)" },
  { code: "VE", dial: "58", name: "Venezuela (+58)" },
  { code: "PA", dial: "507", name: "Panamá (+507)" },
  { code: "CR", dial: "506", name: "Costa Rica (+506)" },
  { code: "GT", dial: "502", name: "Guatemala (+502)" },
  { code: "SV", dial: "503", name: "El Salvador (+503)" },
  { code: "HN", dial: "504", name: "Honduras (+504)" },
  { code: "NI", dial: "505", name: "Nicaragua (+505)" },
  { code: "DO", dial: "1", name: "Rep. Dominicana (+1)" },
  { code: "ES", dial: "34", name: "España (+34)" },
  { code: "US", dial: "1", name: "Estados Unidos (+1)" },
  { code: "OTHER", dial: "", name: "Otro / completo" },
];

export function normalizeWhatsAppDigits(dial: string, rawPhone: string): string {
  const trimmed = rawPhone.trim();
  if (!trimmed) return "";
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  if (trimmed.startsWith("+") || !dial) return digits.replace(/^0+/, "");
  const cleanLocal = digits.replace(/^0+/, "");
  if (cleanLocal.startsWith(dial) && cleanLocal.length >= dial.length + 7) return cleanLocal;
  return `${dial}${cleanLocal}`;
}

export function isValidWhatsAppPhone(digits: string): boolean {
  return digits.length >= 7 && digits.length <= 15;
}

export function buildWhatsAppUrl(digits: string, message: string): string {
  if (!isValidWhatsAppPhone(digits)) return "";
  const base = `https://wa.me/${digits}`;
  const cleanMsg = message.trim();
  return cleanMsg ? `${base}?text=${encodeURIComponent(cleanMsg)}` : base;
}
