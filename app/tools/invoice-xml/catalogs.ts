import type { Code, DocumentType } from "./model";

export function coded(code: string | undefined, names: Record<string, string>): Code | undefined {
  if (!code) return undefined;
  return { code, name: names[code] };
}

export const peruDocumentTypes: Record<string, DocumentType> = {
  "01": "invoice",
  "03": "receipt",
  "07": "credit",
  "08": "debit",
};

export const peruIdentity: Record<string, string> = {
  "0": "Documento tributario de no domiciliado sin RUC",
  "1": "DNI",
  "4": "Carnet de extranjería",
  "6": "RUC",
  "7": "Pasaporte",
  A: "Cédula diplomática de identidad",
  B: "Documento de identidad del país de residencia",
  C: "TIN",
  D: "IN",
  G: "Salvoconducto",
};

export type PeruTaxKind = "tax" | "exonerated" | "unaffected" | "export" | "free";

export const peruTaxes: Record<string, { name: string; kind: PeruTaxKind }> = {
  "1000": { name: "IGV", kind: "tax" },
  "1016": { name: "IVAP", kind: "tax" },
  "2000": { name: "ISC", kind: "tax" },
  "3000": { name: "IR", kind: "tax" },
  "7152": { name: "ICBPER", kind: "tax" },
  "9995": { name: "EXP", kind: "export" },
  "9996": { name: "GRA", kind: "free" },
  "9997": { name: "EXO", kind: "exonerated" },
  "9998": { name: "INA", kind: "unaffected" },
  "9999": { name: "Otros tributos", kind: "tax" },
};

export const peruCreditReasons: Record<string, string> = {
  "01": "Anulación de la operación",
  "02": "Anulación por error en el RUC",
  "03": "Corrección por error en la descripción",
  "04": "Descuento global",
  "05": "Descuento por ítem",
  "06": "Devolución total",
  "07": "Devolución por ítem",
  "08": "Bonificación",
  "09": "Disminución en el valor",
  "10": "Otros conceptos",
  "11": "Ajustes de operaciones de exportación",
  "12": "Ajustes afectos al IVAP",
  "13": "Corrección del monto neto pendiente de pago y/o la(s) fecha(s) de vencimiento del pago único o de las cuotas y/o los montos correspondientes a cada cuota, de ser el caso",
};

export const peruDebitReasons: Record<string, string> = {
  "01": "Intereses por mora",
  "02": "Aumento en el valor",
  "03": "Penalidades / otros conceptos",
};

export const peruDocumentNames: Record<string, string> = {
  "01": "Factura",
  "03": "Boleta de venta",
  "07": "Nota de crédito",
  "08": "Nota de débito",
};

export const mexicoDocumentTypes: Record<string, DocumentType> = {
  I: "invoice",
  E: "credit",
  T: "transfer",
  N: "payroll",
  P: "payment",
};

export const mexicoPaymentMeans: Record<string, string> = {
  "01": "Efectivo",
  "02": "Cheque nominativo",
  "03": "Transferencia electrónica de fondos",
  "12": "Dación en pago",
  "17": "Compensación",
  "30": "Aplicación de anticipo",
  "99": "Por definir",
};

export const mexicoPaymentMethods: Record<string, string> = {
  PUE: "Pago en una sola exhibición",
  PPD: "Pago en parcialidades o diferido",
};

export const mexicoUses: Record<string, string> = {
  G03: "Gastos en general",
  D01: "Honorarios médicos, dentales y gastos hospitalarios",
  D04: "Donativos",
  S01: "Sin efectos fiscales",
};

export const mexicoRegimes: Record<string, string> = {
  "603": "Personas Morales con Fines no Lucrativos",
  "606": "Arrendamiento",
  "616": "Sin obligaciones fiscales",
};

export const mexicoTaxes: Record<string, string> = {
  "001": "ISR",
  "002": "IVA",
  "003": "IEPS",
};

export const mexicoRelations: Record<string, string> = {
  "01": "Nota de crédito de los documentos relacionados",
  "02": "Nota de débito de los documentos relacionados",
  "03": "Devolución de mercancía sobre facturas o traslados previos",
  "04": "Sustitución de los CFDI previos",
  "05": "Traslados de mercancías facturados previamente",
  "06": "Factura generada por los traslados previos",
  "07": "CFDI por aplicación de anticipo",
};

export const colombiaDocumentTypes: Record<string, DocumentType> = {
  "01": "invoice",
  "02": "export",
  "03": "invoice",
  "04": "invoice",
  "91": "credit",
  "92": "debit",
};

export const colombiaIdentity: Record<string, string> = {
  "11": "Registro civil",
  "12": "Tarjeta de identidad",
  "13": "Cédula de ciudadanía",
  "21": "Tarjeta de extranjería",
  "22": "Cédula de extranjería",
  "31": "NIT",
  "41": "Pasaporte",
  "42": "Documento de identificación extranjero",
  "47": "PEP",
  "48": "PPT",
  "50": "NIT de otro país",
  "91": "NUIP",
};

export const colombiaTaxes: Record<string, string> = {
  "01": "IVA",
  "02": "IC",
  "03": "ICA",
  "04": "INC",
  "05": "ReteIVA",
  "06": "ReteRenta",
  "07": "ReteICA",
  "08": "IC Porcentual",
  "20": "FtoHorticultura",
  "21": "Timbre",
  "22": "INC Bolsas",
  "23": "INCarbono",
  "24": "INCombustibles",
  "25": "Sobretasa Combustibles",
  "26": "Sordicom",
  "30": "IC Datos",
};

export const colombiaCreditReasons: Record<string, string> = {
  "1": "Devolución parcial de los bienes y/o no aceptación parcial del servicio",
  "2": "Anulación de factura electrónica",
  "3": "Rebaja o descuento parcial o total",
  "4": "Ajuste de precio",
  "5": "Otros",
};

export const colombiaDebitReasons: Record<string, string> = {
  "1": "Intereses",
  "2": "Gastos por cobrar",
  "3": "Cambio del valor",
  "4": "Otros",
};

export const colombiaPaymentMeans: Record<string, string> = {
  "1": "Instrumento no definido",
  "10": "Efectivo",
  "20": "Cheque",
  "23": "Cheque bancario de gerencia",
  "25": "Cheque certificado",
  "26": "Cheque local",
  "30": "Transferencia crédito",
  "31": "Transferencia débito",
  "42": "Consignación bancaria",
  "45": "Transferencia crédito bancario",
  "46": "Transferencia débito interbancario",
  "47": "Transferencia débito bancaria",
  "48": "Tarjeta crédito",
  "49": "Tarjeta débito",
  "71": "Bonos",
  "72": "Vales",
  ZZZ: "Otro",
};
