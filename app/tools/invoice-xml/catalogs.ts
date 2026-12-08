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

export const brazilPurposes: Record<string, { type: DocumentType; name?: string }> = {
  "1": { type: "invoice", name: "NF-e" },
  "2": { type: "invoice", name: "NF-e complementar" },
  "3": { type: "invoice", name: "NF-e de ajuste" },
  "4": { type: "credit", name: "NF-e de devolução" },
  "5": { type: "credit" },
  "6": { type: "debit" },
};

export const brazilOperations: Record<string, string> = {
  "0": "Entrada",
  "1": "Saída",
};

export const brazilRegimes: Record<string, string> = {
  "1": "Simples Nacional",
  "2": "Simples Nacional, excesso sublimite de receita bruta",
  "3": "Regime Normal",
  "4": "Simples Nacional - Microempreendedor Individual - MEI",
};

export const brazilPaymentMeans: Record<string, string> = {
  "01": "Dinheiro",
  "02": "Cheque",
  "03": "Cartão de Crédito",
  "04": "Cartão de Débito",
  "05": "Cartão da Loja (Private Label), Crediário Digital, Outros Crediários",
  "10": "Vale Alimentação",
  "11": "Vale Refeição",
  "12": "Vale Presente",
  "13": "Vale Combustível",
  "14": "Duplicata Mercantil",
  "15": "Boleto Bancário",
  "16": "Depósito Bancário",
  "17": "Pagamento Instantâneo (PIX) - Dinâmico",
  "18": "TED (Transferência Eletrônica Disponível)",
  "19": "Programa de fidelidade, Cashback, Crédito Virtual",
  "20": "Pagamento Instantâneo (PIX) - Estático",
  "21": "Crédito em Loja",
  "22": "Pagamento Eletrônico não Informado - falha de hardware do sistema emissor",
  "23": "Pagamento Instantâneo (PIX) - Automático",
  "24": 'TEF - "Book Transfer"',
  "90": "Sem Pagamento",
  "91": "Pagamento Posterior",
  "99": "Outros",
};

export const chileDocumentTypes: Record<string, DocumentType> = {
  "33": "invoice",
  "34": "invoice",
  "46": "invoice",
  "39": "receipt",
  "41": "receipt",
  "52": "transfer",
  "56": "debit",
  "61": "credit",
  "110": "export",
  "111": "debit",
  "112": "credit",
};

export const chileDocumentNames: Record<string, string> = {
  "30": "Factura",
  "32": "Factura de venta bienes y servicios no afectos o exentos de IVA",
  "33": "Factura Electrónica",
  "34": "Factura No Afecta o Exenta Electrónica",
  "35": "Boleta",
  "38": "Boleta exenta",
  "39": "Boleta Electrónica",
  "40": "Liquidación Factura",
  "41": "Boleta Exenta Electrónica",
  "43": "Liquidación-Factura Electrónica",
  "45": "Factura de compra",
  "46": "Factura de Compra Electrónica",
  "48": "Comprobante de pago electrónico",
  "50": "Guía de Despacho",
  "52": "Guía de Despacho Electrónica",
  "55": "Nota de débito",
  "56": "Nota de Débito Electrónica",
  "60": "Nota de crédito",
  "61": "Nota de Crédito Electrónica",
  "103": "Liquidación",
  "110": "Factura de Exportación Electrónica",
  "111": "Nota de Débito de Exportación Electrónica",
  "112": "Nota de Crédito de Exportación Electrónica",
  "801": "Orden de Compra",
  "802": "Nota de pedido",
  "803": "Contrato",
  "804": "Resolución",
  "805": "Proceso ChileCompra",
  "806": "Ficha ChileCompra",
  "807": "DUS",
  "808": "B/L (Conocimiento de embarque)",
  "809": "AWB (Air Waybill)",
  "810": "MIC/DTA",
  "811": "Carta de Porte",
  "812": "Resolución del SNA donde califica Servicios de Exportación",
  "813": "Pasaporte",
  "814": "Certificado de Depósito Bolsa Prod. Chile",
  "815": "Vale de Prenda Bolsa Prod. Chile",
  "820": "Código de Inscripción en el Registro de Acuerdos con Plazo de Pago Excepcional",
  "821": "Geo Referencia Predio",
  "822": "ROL Avalúo Predio",
  "823": "Plan de Manejo – CONAF",
};

export const chileReferenceReasons: Record<string, string> = {
  "1": "Anula Documento de Referencia",
  "2": "Corrige Texto Documento de Referencia",
  "3": "Corrige montos",
};

export const chileTaxes: Record<string, { name: string; kind: "tax" | "withholding" }> = {
  "14": { name: "IVA de margen de comercialización", kind: "tax" },
  "15": { name: "IVA", kind: "withholding" },
  "17": { name: "IVA anticipado faenamiento carne", kind: "tax" },
  "18": { name: "IVA anticipado carne", kind: "tax" },
  "19": { name: "IVA anticipado harina", kind: "tax" },
  "23": { name: "Impuesto adicional Art. 37 letras a, b, c", kind: "tax" },
  "24": { name: "Impuesto Art. 42 letra b) licores", kind: "tax" },
  "25": { name: "Impuesto Art. 42 letra c) vinos", kind: "tax" },
  "26": { name: "Impuesto Art. 42 letra c) cervezas", kind: "tax" },
  "27": { name: "Impuesto Art. 42 letra a) bebidas analcohólicas", kind: "tax" },
  "271": { name: "Impuesto Art. 42 letra a) inciso segundo", kind: "tax" },
  "28": { name: "Impuesto específico diésel", kind: "tax" },
  "30": { name: "IVA legumbres", kind: "withholding" },
  "301": { name: "IVA legumbres", kind: "withholding" },
  "31": { name: "IVA silvestres", kind: "withholding" },
  "32": { name: "IVA ganado", kind: "withholding" },
  "321": { name: "IVA ganado", kind: "withholding" },
  "33": { name: "IVA madera", kind: "withholding" },
  "331": { name: "IVA madera", kind: "withholding" },
  "34": { name: "IVA trigo", kind: "withholding" },
  "341": { name: "IVA trigo", kind: "withholding" },
  "35": { name: "Impuesto específico gasolina", kind: "tax" },
  "36": { name: "IVA arroz", kind: "withholding" },
  "361": { name: "IVA arroz", kind: "withholding" },
  "37": { name: "IVA hidrobiológicas", kind: "withholding" },
  "371": { name: "IVA hidrobiológicas", kind: "withholding" },
  "38": { name: "IVA chatarra", kind: "withholding" },
  "39": { name: "IVA PPA", kind: "withholding" },
  "41": { name: "IVA construcción", kind: "withholding" },
  "44": { name: "Impuesto adicional Art. 37 letras e, h, i, l", kind: "tax" },
  "45": { name: "Impuesto adicional Art. 37 letra j", kind: "tax" },
  "46": { name: "IVA oro", kind: "withholding" },
  "47": { name: "IVA cartones", kind: "withholding" },
  "48": { name: "IVA frambuesas", kind: "withholding" },
  "481": { name: "IVA frambuesas", kind: "withholding" },
  "49": { name: "IVA factura de compra sin retención", kind: "withholding" },
  "50": { name: "IVA de margen de comercialización de instrumentos de prepago", kind: "tax" },
  "51": { name: "Impuesto gas natural comprimido", kind: "tax" },
  "52": { name: "Impuesto gas licuado de petróleo", kind: "tax" },
  "53": { name: "suplementeros (Art. 74 N° 5 Ley de la Renta)", kind: "withholding" },
};

export const chileCurrencies: Record<string, string> = {
  "DOLAR USA": "USD",
  EURO: "EUR",
  "PESO CL": "CLP",
};

export const chilePaymentMeans: Record<string, string> = {
  CH: "Cheque",
  CF: "Cheque a fecha",
  LT: "Letra",
  EF: "Efectivo",
  PE: "Pago a Cta. Cte.",
  TC: "Tarjeta Crédito",
  OT: "Otro",
};

export const ecuadorDocumentTypes: Record<string, DocumentType> = {
  "01": "invoice",
  "04": "credit",
  "05": "debit",
};

export const ecuadorDocumentNames: Record<string, string> = {
  "01": "Factura",
  "03": "Liquidación de compra de bienes y prestación de servicios",
  "04": "Nota de crédito",
  "05": "Nota de débito",
  "06": "Guía de remisión",
  "07": "Comprobante de retención",
};

export const ecuadorIdentity: Record<string, string> = {
  "04": "RUC",
  "05": "Cédula",
  "06": "Pasaporte",
  "07": "Venta a consumidor final",
  "08": "Identificación del exterior",
};

export const ecuadorTaxes: Record<string, string> = {
  "2": "IVA",
  "3": "ICE",
  "5": "IRBPNR",
};

export const ecuadorVatRates: Record<string, number | "unaffected" | "exempt"> = {
  "0": 0,
  "2": 12,
  "3": 14,
  "4": 15,
  "5": 5,
  "6": "unaffected",
  "7": "exempt",
  "10": 13,
};

export const ecuadorPaymentMeans: Record<string, string> = {
  "01": "Sin utilización del sistema financiero",
  "15": "Compensación de deudas",
  "16": "Tarjeta de débito",
  "17": "Dinero electrónico",
  "18": "Tarjeta prepago",
  "19": "Tarjeta de crédito",
  "20": "Otros con utilización del sistema financiero",
  "21": "Endoso de títulos",
};
