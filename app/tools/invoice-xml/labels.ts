import type { Lang } from "~/lib/paths";
import type { Code, Country, DocumentType, Receipt } from "./model";
import type { SatCancellable, SatCancellation, SatListed, SatState } from "./sat";

export type Vocabulary = {
  countries: Record<Country, string>;
  authorities: Record<Country, string>;
  types: Record<DocumentType, string>;
  sections: {
    seller: string;
    buyer: string;
    items: string;
    totals: string;
    payment: string;
    payments: string;
    references: string;
    notes: string;
    ids: string;
  };
  issued: string;
  due: string;
  series: string;
  nature: string;
  currency: string;
  noCurrency: string;
  exchangeRate: string;
  place: string;
  use: string;
  taxId: string;
  stateRegistration: string;
  tradeName: string;
  activity: string;
  address: string;
  postalCode: string;
  regime: string;
  code: string;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  per: (quantity: string) => string;
  discount: string;
  amount: string;
  free: string;
  subtotal: string;
  services: string;
  freight: string;
  insurance: string;
  charges: string;
  taxable: string;
  exonerated: string;
  unaffected: string;
  exported: string;
  givenFree: string;
  exempt: (name: string) => string;
  tax: string;
  included: (name: string) => string;
  withheld: (name: string) => string;
  perception: string;
  withPerception: string;
  prepaid: string;
  rounding: string;
  tip: string;
  total: string;
  paidTotal: string;
  sbsRate: string;
  publishedOn: (date: string) => string;
  inSoles: string;
  sbsStatus: { loading: string; failed: string; later: string; missing: string };
  form: string;
  cash: string;
  credit: string;
  means: (country: Country) => string;
  method: string;
  conditions: string;
  paymentDue: string;
  pending: string;
  installment: (number: number) => string;
  dueOn: (date: string) => string;
  detraction: string;
  paidOn: (date: string) => string;
  operation: string;
  installmentNumber: string;
  previousBalance: string;
  paid: string;
  balance: string;
  modifies: string;
  related: string;
  referenced: string;
  order: string;
  despatch: string;
  reason: string;
  stamped: string;
  issuerCertificate: string;
  authorityCertificate: string;
  certifier: string;
  fiscalFolio: string;
  accessKey: string;
  digest: string;
  issuerSeal: string;
  satSeal: string;
  stampChain: string;
  environment: string;
  environments: { production: string; testing: string };
  emission: string;
  normalEmission: string;
  authorization: (country: Country) => string;
  validated: (country: Country, date?: string) => string;
  rejected: (country: Country, date?: string) => string;
  answer: (receipt: Pick<Receipt, "authority" | "status">, date?: string) => string;
  sat: {
    states: Record<SatState, string>;
    cancellable: Record<SatCancellable, string>;
    cancellation: Record<SatCancellation, string>;
    listed: Record<SatListed, string>;
  };
  testing: string;
  footer: string;
  page: (number: number, total: number) => string;
  sheets: { documents: string; lines: string };
  columns: {
    file: string;
    country: string;
    type: string;
    number: string;
    issued: string;
    due: string;
    seller: string;
    sellerId: string;
    buyer: string;
    buyerId: string;
    currency: string;
    subtotal: string;
    discount: string;
    taxes: string;
    withheld: string;
    total: string;
    sbsRate: string;
    sbsDate: string;
    inSoles: string;
    related: string;
    status: string;
    sat: string;
    uniqueId: string;
    accessKey: string;
    code: string;
    description: string;
    quantity: string;
    unit: string;
    unitPrice: string;
    lineDiscount: string;
    amount: string;
  };
};

export const vocabulary: Record<Lang, Vocabulary> = {
  es: {
    countries: { PE: "Perú", MX: "México", CO: "Colombia", BR: "Brasil", CL: "Chile", EC: "Ecuador" },
    authorities: { PE: "SUNAT", MX: "SAT", CO: "DIAN", BR: "SEFAZ", CL: "SII", EC: "SRI" },
    types: {
      invoice: "Factura",
      receipt: "Boleta de venta",
      credit: "Nota de crédito",
      debit: "Nota de débito",
      export: "Factura de exportación",
      transfer: "Traslado de mercancías",
      payment: "Recibo de pago",
      payroll: "Recibo de nómina",
      other: "Comprobante",
    },
    sections: {
      seller: "Emisor",
      buyer: "Cliente",
      items: "Detalle",
      totals: "Totales",
      payment: "Pago",
      payments: "Pagos recibidos",
      references: "Referencias",
      notes: "Notas",
      ids: "Identificadores",
    },
    issued: "Fecha de emisión",
    due: "Vencimiento",
    series: "Serie",
    nature: "Naturaleza de la operación",
    currency: "Moneda",
    noCurrency: "No aplica",
    exchangeRate: "Tipo de cambio",
    place: "Lugar de expedición",
    use: "Uso del CFDI",
    taxId: "Documento",
    stateRegistration: "Inscripción estatal",
    tradeName: "Nombre comercial",
    activity: "Giro",
    address: "Dirección",
    postalCode: "Código postal",
    regime: "Régimen fiscal",
    code: "Código",
    description: "Descripción",
    quantity: "Cantidad",
    unit: "Unidad",
    unitPrice: "Valor unitario",
    per: (quantity) => `por ${quantity}`,
    discount: "Descuento",
    amount: "Importe",
    free: "Gratis",
    subtotal: "Subtotal",
    services: "Servicios",
    freight: "Flete",
    insurance: "Seguro",
    charges: "Cargos",
    taxable: "Monto gravado",
    exonerated: "Monto exonerado",
    unaffected: "Monto inafecto",
    exported: "Monto exportado",
    givenFree: "Entregado gratis",
    exempt: (name) => `${name} exento`,
    tax: "Impuesto",
    included: (name) => `${name} incluido`,
    withheld: (name) => `Retención ${name}`,
    perception: "Percepción",
    withPerception: "Total con percepción",
    prepaid: "Anticipos",
    rounding: "Redondeo",
    tip: "Propina",
    total: "Total",
    paidTotal: "Total pagado",
    sbsRate: "Tipo de cambio SBS (venta)",
    publishedOn: (date) => `publicado el ${date}`,
    inSoles: "Total en soles",
    sbsStatus: {
      loading: "Consultando…",
      failed: "No se pudo consultar",
      later: "Aún no disponible",
      missing: "Sin dato para esa fecha",
    },
    form: "Forma de pago",
    cash: "Contado",
    credit: "Crédito",
    means: (country) => (country === "MX" || country === "EC" ? "Forma de pago" : "Medio de pago"),
    method: "Método de pago",
    conditions: "Condiciones de pago",
    paymentDue: "Vencimiento del pago",
    pending: "Pendiente de pago",
    installment: (number) => `Cuota ${number}`,
    dueOn: (date) => `vence el ${date}`,
    detraction: "Detracción",
    paidOn: (date) => `Pago del ${date}`,
    operation: "Número de operación",
    installmentNumber: "Parcialidad",
    previousBalance: "Saldo anterior",
    paid: "Pagado",
    balance: "Saldo pendiente",
    modifies: "Modifica a",
    related: "CFDI relacionado",
    referenced: "NF-e referenciada",
    order: "Orden de compra",
    despatch: "Guía de remisión",
    reason: "Motivo",
    stamped: "Fecha de timbrado",
    issuerCertificate: "Certificado del emisor",
    authorityCertificate: "Certificado del SAT",
    certifier: "RFC del proveedor de certificación",
    fiscalFolio: "Folio fiscal (UUID)",
    accessKey: "Clave de acceso",
    digest: "Valor resumen",
    issuerSeal: "Sello digital del CFDI",
    satSeal: "Sello digital del SAT",
    stampChain: "Cadena original del complemento de certificación digital del SAT",
    environment: "Ambiente",
    environments: { production: "Producción", testing: "Pruebas" },
    emission: "Emisión",
    normalEmission: "Normal",
    authorization: (country) => (country === "BR" ? "Protocolo de autorización" : "Número de autorización"),
    validated: (country, date) => {
      const text = country === "BR" ? "Autorizada por la SEFAZ" : country === "EC" ? "Autorizada por el SRI" : "Validada por la DIAN";
      return date ? `${text} el ${date}` : text;
    },
    rejected: (country, date) => {
      const text = country === "BR" ? "Uso denegado por la SEFAZ" : country === "EC" ? "No autorizada por el SRI" : "Rechazada por la DIAN";
      return date ? `${text} el ${date}` : text;
    },
    answer: ({ authority, status }, date) => {
      const text =
        authority === "DIAN"
          ? { accepted: "Validada por la DIAN", observed: "Validada por la DIAN", rejected: "Rechazada por la DIAN", other: "Sin respuesta clara de la DIAN" }[status]
          : { accepted: "Aceptada por SUNAT", observed: "Aceptada con observaciones por SUNAT", rejected: "Rechazada por SUNAT", other: "Sin respuesta clara de SUNAT" }[status];
      return date ? `${text} el ${date}` : text;
    },
    sat: {
      states: { active: "Vigente", cancelled: "Cancelado", missing: "No encontrado" },
      cancellable: { direct: "Cancelable sin aceptación", approval: "Cancelable con aceptación", none: "No cancelable" },
      cancellation: {
        pending: "Cancelación en proceso",
        rejected: "Cancelación rechazada por el receptor",
        approved: "Con aceptación del receptor",
        expired: "Por plazo vencido",
        direct: "Sin aceptación del receptor",
      },
      listed: {
        issuer: "El emisor está en la lista del SAT de empresas que facturan operaciones simuladas (artículo 69-B del CFF)",
        third: "Un RFC a cuenta de terceros está en la lista del SAT de empresas que facturan operaciones simuladas (artículo 69-B del CFF)",
        both: "El emisor y un RFC a cuenta de terceros están en la lista del SAT de empresas que facturan operaciones simuladas (artículo 69-B del CFF)",
      },
    },
    testing: "Es un documento de prueba: no tiene efectos tributarios.",
    footer: "Copia legible generada a partir del XML.",
    page: (number, total) => `Página ${number} de ${total}`,
    sheets: { documents: "Comprobantes", lines: "Detalle" },
    columns: {
      file: "Archivo",
      country: "País",
      type: "Tipo",
      number: "Número",
      issued: "Fecha de emisión",
      due: "Vencimiento",
      seller: "Emisor",
      sellerId: "Documento del emisor",
      buyer: "Cliente",
      buyerId: "Documento del cliente",
      currency: "Moneda",
      subtotal: "Subtotal",
      discount: "Descuentos",
      taxes: "Impuestos",
      withheld: "Retenciones",
      total: "Total",
      sbsRate: "Tipo de cambio SBS",
      sbsDate: "Fecha del tipo de cambio",
      inSoles: "Total en soles",
      related: "Documento relacionado",
      status: "Estado",
      sat: "Estado en el SAT",
      uniqueId: "UUID, CUFE o CUDE",
      accessKey: "Clave de acceso",
      code: "Código",
      description: "Descripción",
      quantity: "Cantidad",
      unit: "Unidad",
      unitPrice: "Valor unitario",
      lineDiscount: "Descuento",
      amount: "Importe",
    },
  },
  pt: {
    countries: { PE: "Peru", MX: "México", CO: "Colômbia", BR: "Brasil", CL: "Chile", EC: "Equador" },
    authorities: { PE: "SUNAT", MX: "SAT", CO: "DIAN", BR: "SEFAZ", CL: "SII", EC: "SRI" },
    types: {
      invoice: "Fatura",
      receipt: "Boleta de venda",
      credit: "Nota de crédito",
      debit: "Nota de débito",
      export: "Fatura de exportação",
      transfer: "Remessa de mercadorias",
      payment: "Recibo de pagamento",
      payroll: "Recibo de salário",
      other: "Comprovante",
    },
    sections: {
      seller: "Emitente",
      buyer: "Cliente",
      items: "Itens",
      totals: "Totais",
      payment: "Pagamento",
      payments: "Pagamentos recebidos",
      references: "Referências",
      notes: "Observações",
      ids: "Identificadores",
    },
    issued: "Data de emissão",
    due: "Vencimento",
    series: "Série",
    nature: "Natureza da operação",
    currency: "Moeda",
    noCurrency: "Não se aplica",
    exchangeRate: "Taxa de câmbio",
    place: "Local de emissão",
    use: "Uso do CFDI",
    taxId: "Documento",
    stateRegistration: "Inscrição estadual",
    tradeName: "Nome fantasia",
    activity: "Atividade",
    address: "Endereço",
    postalCode: "Código postal",
    regime: "Regime fiscal",
    code: "Código",
    description: "Descrição",
    quantity: "Quantidade",
    unit: "Unidade",
    unitPrice: "Valor unitário",
    per: (quantity) => `por ${quantity}`,
    discount: "Desconto",
    amount: "Valor",
    free: "Grátis",
    subtotal: "Subtotal",
    services: "Serviços",
    freight: "Frete",
    insurance: "Seguro",
    charges: "Acréscimos",
    taxable: "Valor tributado",
    exonerated: "Valor isento",
    unaffected: "Valor não tributado",
    exported: "Valor exportado",
    givenFree: "Entregue grátis",
    exempt: (name) => `${name} isento`,
    tax: "Imposto",
    included: (name) => `${name} incluso`,
    withheld: (name) => `Retenção ${name}`,
    perception: "Percepção",
    withPerception: "Total com percepção",
    prepaid: "Adiantamentos",
    rounding: "Arredondamento",
    tip: "Gorjeta",
    total: "Total",
    paidTotal: "Total pago",
    sbsRate: "Taxa de câmbio SBS (venda)",
    publishedOn: (date) => `publicada em ${date}`,
    inSoles: "Total em soles",
    sbsStatus: {
      loading: "Consultando…",
      failed: "Não foi possível consultar",
      later: "Ainda não disponível",
      missing: "Sem dado para essa data",
    },
    form: "Forma de pagamento",
    cash: "À vista",
    credit: "A prazo",
    means: () => "Meio de pagamento",
    method: "Método de pagamento",
    conditions: "Condições de pagamento",
    paymentDue: "Vencimento do pagamento",
    pending: "Valor pendente",
    installment: (number) => `Parcela ${number}`,
    dueOn: (date) => `vence em ${date}`,
    detraction: "Detração",
    paidOn: (date) => `Pagamento de ${date}`,
    operation: "Número da operação",
    installmentNumber: "Parcela",
    previousBalance: "Saldo anterior",
    paid: "Pago",
    balance: "Saldo pendente",
    modifies: "Altera",
    related: "CFDI relacionado",
    referenced: "NF-e referenciada",
    order: "Pedido de compra",
    despatch: "Guia de remessa",
    reason: "Motivo",
    stamped: "Data de certificação",
    issuerCertificate: "Certificado do emitente",
    authorityCertificate: "Certificado do SAT",
    certifier: "RFC do certificador",
    fiscalFolio: "Folio fiscal (UUID)",
    accessKey: "Chave de acesso",
    digest: "Valor resumo (hash)",
    issuerSeal: "Selo digital do CFDI",
    satSeal: "Selo digital do SAT",
    stampChain: "Cadeia original do complemento de certificação digital do SAT",
    environment: "Ambiente",
    environments: { production: "Produção", testing: "Testes" },
    emission: "Emissão",
    normalEmission: "Normal",
    authorization: (country) => (country === "BR" ? "Protocolo de autorização" : "Número de autorização"),
    validated: (country, date) => {
      const text = country === "BR" ? "Autorizada pela SEFAZ" : country === "EC" ? "Autorizada pelo SRI" : "Validada pela DIAN";
      return date ? `${text} em ${date}` : text;
    },
    rejected: (country, date) => {
      const text = country === "BR" ? "Uso denegado pela SEFAZ" : country === "EC" ? "Não autorizada pelo SRI" : "Rejeitada pela DIAN";
      return date ? `${text} em ${date}` : text;
    },
    answer: ({ authority, status }, date) => {
      const text =
        authority === "DIAN"
          ? { accepted: "Validada pela DIAN", observed: "Validada pela DIAN", rejected: "Rejeitada pela DIAN", other: "Sem resposta clara da DIAN" }[status]
          : { accepted: "Aceita pela SUNAT", observed: "Aceita com observações pela SUNAT", rejected: "Rejeitada pela SUNAT", other: "Sem resposta clara da SUNAT" }[status];
      return date ? `${text} em ${date}` : text;
    },
    sat: {
      states: { active: "Vigente", cancelled: "Cancelado", missing: "Não encontrado" },
      cancellable: {
        direct: "Cancelável sem aceite do receptor",
        approval: "Cancelável com aceite do receptor",
        none: "Não cancelável",
      },
      cancellation: {
        pending: "Cancelamento em andamento",
        rejected: "Cancelamento recusado pelo receptor",
        approved: "Com aceite do receptor",
        expired: "Por prazo vencido",
        direct: "Sem aceite do receptor",
      },
      listed: {
        issuer: "O emitente está na lista do SAT de empresas que faturam operações simuladas (artigo 69-B do CFF)",
        third: "Um RFC por conta de terceiros está na lista do SAT de empresas que faturam operações simuladas (artigo 69-B do CFF)",
        both: "O emitente e um RFC por conta de terceiros estão na lista do SAT de empresas que faturam operações simuladas (artigo 69-B do CFF)",
      },
    },
    testing: "É um documento de teste: não tem efeito fiscal.",
    footer: "Cópia legível gerada a partir do XML.",
    page: (number, total) => `Página ${number} de ${total}`,
    sheets: { documents: "Documentos", lines: "Itens" },
    columns: {
      file: "Arquivo",
      country: "País",
      type: "Tipo",
      number: "Número",
      issued: "Data de emissão",
      due: "Vencimento",
      seller: "Emitente",
      sellerId: "Documento do emitente",
      buyer: "Cliente",
      buyerId: "Documento do cliente",
      currency: "Moeda",
      subtotal: "Subtotal",
      discount: "Descontos",
      taxes: "Impostos",
      withheld: "Retenções",
      total: "Total",
      sbsRate: "Taxa de câmbio SBS",
      sbsDate: "Data da taxa de câmbio",
      inSoles: "Total em soles",
      related: "Documento relacionado",
      status: "Situação",
      sat: "Situação no SAT",
      uniqueId: "UUID, CUFE ou CUDE",
      accessKey: "Chave de acesso",
      code: "Código",
      description: "Descrição",
      quantity: "Quantidade",
      unit: "Unidade",
      unitPrice: "Valor unitário",
      lineDiscount: "Desconto",
      amount: "Valor",
    },
  },
  en: {
    countries: { PE: "Peru", MX: "Mexico", CO: "Colombia", BR: "Brazil", CL: "Chile", EC: "Ecuador" },
    authorities: { PE: "SUNAT", MX: "SAT", CO: "DIAN", BR: "SEFAZ", CL: "SII", EC: "SRI" },
    types: {
      invoice: "Invoice",
      receipt: "Sales receipt",
      credit: "Credit note",
      debit: "Debit note",
      export: "Export invoice",
      transfer: "Transfer of goods",
      payment: "Payment receipt",
      payroll: "Payroll receipt",
      other: "Document",
    },
    sections: {
      seller: "Issuer",
      buyer: "Customer",
      items: "Items",
      totals: "Totals",
      payment: "Payment",
      payments: "Payments received",
      references: "References",
      notes: "Notes",
      ids: "Identifiers",
    },
    issued: "Issue date",
    due: "Due date",
    series: "Series",
    nature: "Nature of operation",
    currency: "Currency",
    noCurrency: "Not applicable",
    exchangeRate: "Exchange rate",
    place: "Place of issue",
    use: "CFDI use",
    taxId: "ID",
    stateRegistration: "State registration",
    tradeName: "Trade name",
    activity: "Line of business",
    address: "Address",
    postalCode: "Postal code",
    regime: "Tax regime",
    code: "Code",
    description: "Description",
    quantity: "Quantity",
    unit: "Unit",
    unitPrice: "Unit price",
    per: (quantity) => `per ${quantity}`,
    discount: "Discount",
    amount: "Amount",
    free: "Free",
    subtotal: "Subtotal",
    services: "Services",
    freight: "Freight",
    insurance: "Insurance",
    charges: "Charges",
    taxable: "Taxable amount",
    exonerated: "Exempt amount",
    unaffected: "Non-taxable amount",
    exported: "Export amount",
    givenFree: "Given for free",
    exempt: (name) => `${name} exempt`,
    tax: "Tax",
    included: (name) => `${name} included`,
    withheld: (name) => `${name} withheld`,
    perception: "Perception",
    withPerception: "Total with perception",
    prepaid: "Prepaid",
    rounding: "Rounding",
    tip: "Tip",
    total: "Total",
    paidTotal: "Total paid",
    sbsRate: "SBS exchange rate (selling)",
    publishedOn: (date) => `published on ${date}`,
    inSoles: "Total in soles",
    sbsStatus: {
      loading: "Checking…",
      failed: "Could not be checked",
      later: "Not available yet",
      missing: "No rate for that date",
    },
    form: "Payment terms",
    cash: "Upfront",
    credit: "On credit",
    means: () => "Payment method",
    method: "Payment schedule",
    conditions: "Payment conditions",
    paymentDue: "Payment due",
    pending: "Amount due",
    installment: (number) => `Installment ${number}`,
    dueOn: (date) => `due ${date}`,
    detraction: "Detraction",
    paidOn: (date) => `Payment on ${date}`,
    operation: "Transaction number",
    installmentNumber: "Installment",
    previousBalance: "Previous balance",
    paid: "Paid",
    balance: "Balance due",
    modifies: "Amends",
    related: "Related CFDI",
    referenced: "Referenced NF-e",
    order: "Purchase order",
    despatch: "Delivery note",
    reason: "Reason",
    stamped: "Certified on",
    issuerCertificate: "Issuer certificate",
    authorityCertificate: "SAT certificate",
    certifier: "Certifier RFC",
    fiscalFolio: "Fiscal folio (UUID)",
    accessKey: "Access key",
    digest: "Digest value (hash)",
    issuerSeal: "CFDI digital seal",
    satSeal: "SAT digital seal",
    stampChain: "Original string of the SAT digital certification",
    environment: "Environment",
    environments: { production: "Production", testing: "Testing" },
    emission: "Issuance",
    normalEmission: "Normal",
    authorization: (country) => (country === "BR" ? "Authorization protocol" : "Authorization number"),
    validated: (country, date) => {
      const text = country === "BR" ? "Authorized by SEFAZ" : country === "EC" ? "Authorized by SRI" : "Validated by DIAN";
      return date ? `${text} on ${date}` : text;
    },
    rejected: (country, date) => {
      const text = country === "BR" ? "Use denied by SEFAZ" : country === "EC" ? "Not authorized by SRI" : "Rejected by DIAN";
      return date ? `${text} on ${date}` : text;
    },
    answer: ({ authority, status }, date) => {
      const text =
        authority === "DIAN"
          ? { accepted: "Validated by DIAN", observed: "Validated by DIAN", rejected: "Rejected by DIAN", other: "No clear answer from DIAN" }[status]
          : { accepted: "Accepted by SUNAT", observed: "Accepted with remarks by SUNAT", rejected: "Rejected by SUNAT", other: "No clear answer from SUNAT" }[status];
      return date ? `${text} on ${date}` : text;
    },
    sat: {
      states: { active: "Valid", cancelled: "Cancelled", missing: "Not found" },
      cancellable: {
        direct: "Can be cancelled without the receiver's acceptance",
        approval: "Cancelling needs the receiver's acceptance",
        none: "Can't be cancelled",
      },
      cancellation: {
        pending: "Cancellation pending",
        rejected: "Cancellation rejected by the receiver",
        approved: "With the receiver's acceptance",
        expired: "The receiver didn't answer in time",
        direct: "Without the receiver's acceptance",
      },
      listed: {
        issuer: "The issuer is on the SAT's list of companies that invoice simulated transactions (article 69-B of the CFF)",
        third: "A third-party RFC is on the SAT's list of companies that invoice simulated transactions (article 69-B of the CFF)",
        both: "The issuer and a third-party RFC are on the SAT's list of companies that invoice simulated transactions (article 69-B of the CFF)",
      },
    },
    testing: "This is a test document: it has no tax effect.",
    footer: "Readable copy generated from the XML.",
    page: (number, total) => `Page ${number} of ${total}`,
    sheets: { documents: "Documents", lines: "Line items" },
    columns: {
      file: "File",
      country: "Country",
      type: "Type",
      number: "Number",
      issued: "Issue date",
      due: "Due date",
      seller: "Issuer",
      sellerId: "Issuer ID",
      buyer: "Customer",
      buyerId: "Customer ID",
      currency: "Currency",
      subtotal: "Subtotal",
      discount: "Discounts",
      taxes: "Taxes",
      withheld: "Withheld",
      total: "Total",
      sbsRate: "SBS exchange rate",
      sbsDate: "Exchange rate date",
      inSoles: "Total in soles",
      related: "Related document",
      status: "Status",
      sat: "Status at the SAT",
      uniqueId: "UUID, CUFE or CUDE",
      accessKey: "Access key",
      code: "Code",
      description: "Description",
      quantity: "Quantity",
      unit: "Unit",
      unitPrice: "Unit price",
      lineDiscount: "Discount",
      amount: "Amount",
    },
  },
};

const unitNames: Record<Lang, Record<string, string>> = {
  es: {
    NIU: "Unidad",
    C62: "Unidad",
    EA: "Unidad",
    ZZ: "Servicio",
    H87: "Pieza",
    E48: "Unidad de servicio",
    ACT: "Actividad",
    KGM: "Kilogramo",
    GRM: "Gramo",
    TNE: "Tonelada",
    LTR: "Litro",
    MLT: "Mililitro",
    GLL: "Galón",
    MTR: "Metro",
    KMT: "Kilómetro",
    MTK: "Metro cuadrado",
    MTQ: "Metro cúbico",
    MIN: "Minuto",
    HUR: "Hora",
    DAY: "Día",
    WEE: "Semana",
    MON: "Mes",
    ANN: "Año",
    KWH: "Kilovatio hora",
    PR: "Par",
    DZN: "Docena",
    SET: "Juego",
    BX: "Caja",
    XBX: "Caja",
    PK: "Paquete",
    XPK: "Paquete",
  },
  pt: {
    NIU: "Unidade",
    C62: "Unidade",
    EA: "Unidade",
    ZZ: "Serviço",
    H87: "Peça",
    E48: "Unidade de serviço",
    ACT: "Atividade",
    KGM: "Quilograma",
    GRM: "Grama",
    TNE: "Tonelada",
    LTR: "Litro",
    MLT: "Mililitro",
    GLL: "Galão",
    MTR: "Metro",
    KMT: "Quilômetro",
    MTK: "Metro quadrado",
    MTQ: "Metro cúbico",
    MIN: "Minuto",
    HUR: "Hora",
    DAY: "Dia",
    WEE: "Semana",
    MON: "Mês",
    ANN: "Ano",
    KWH: "Quilowatt-hora",
    PR: "Par",
    DZN: "Dúzia",
    SET: "Jogo",
    BX: "Caixa",
    XBX: "Caixa",
    PK: "Pacote",
    XPK: "Pacote",
  },
  en: {
    NIU: "Unit",
    C62: "Unit",
    EA: "Each",
    ZZ: "Service",
    H87: "Piece",
    E48: "Service unit",
    ACT: "Activity",
    KGM: "Kilogram",
    GRM: "Gram",
    TNE: "Tonne",
    LTR: "Liter",
    MLT: "Milliliter",
    GLL: "Gallon",
    MTR: "Meter",
    KMT: "Kilometer",
    MTK: "Square meter",
    MTQ: "Cubic meter",
    MIN: "Minute",
    HUR: "Hour",
    DAY: "Day",
    WEE: "Week",
    MON: "Month",
    ANN: "Year",
    KWH: "Kilowatt hour",
    PR: "Pair",
    DZN: "Dozen",
    SET: "Set",
    BX: "Box",
    XBX: "Box",
    PK: "Pack",
    XPK: "Pack",
  },
};

export function unitName(unit: { code?: string; name?: string } | undefined, lang: Lang) {
  if (!unit) return undefined;
  return unit.name ?? (unit.code ? (unitNames[lang][unit.code.toUpperCase()] ?? unit.code) : undefined);
}

export function codeName(code: Code | undefined) {
  if (!code) return undefined;
  return code.name ? `${code.name} (${code.code})` : code.code;
}

const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();
const currencyNames = new Map<string, Intl.DisplayNames>();

function remember<Format>(formats: Map<string, Format>, key: string, format: Format) {
  formats.set(key, format);
  return format;
}

function numberFormat(locale: string, options: Intl.NumberFormatOptions) {
  const key = `${locale}|${JSON.stringify(options)}`;
  return numberFormats.get(key) ?? remember(numberFormats, key, new Intl.NumberFormat(locale, options));
}

function dateFormat(locale: string, options: Intl.DateTimeFormatOptions) {
  const key = `${locale}|${JSON.stringify(options)}`;
  return dateFormats.get(key) ?? remember(dateFormats, key, new Intl.DateTimeFormat(locale, options));
}

function decimalsOf(value: number) {
  const text = String(value);
  if (text.includes("e")) return 6;
  const dot = text.indexOf(".");
  return dot < 0 ? 0 : Math.min(6, text.length - dot - 1);
}

export function isCurrencyCode(currency: string) {
  return /^[A-Z]{3}$/.test(currency) && currency !== "XXX";
}

export function quantity(value: number, locale: string) {
  return numberFormat(locale, { maximumFractionDigits: 6 }).format(value);
}

export function money(value: number, currency: string, locale: string, printable?: (text: string) => boolean): string {
  if (!isCurrencyCode(currency)) return quantity(value, locale);
  const base = numberFormat(locale, { style: "currency", currency });
  const decimals = decimalsOf(value);
  const standard = base.resolvedOptions().minimumFractionDigits ?? 2;
  const minimum = decimals > 0 ? Math.max(standard, 2) : standard;
  const maximum = Math.max(minimum, decimals);
  const make = (display: "symbol" | "code") =>
    numberFormat(locale, {
      style: "currency",
      currency,
      currencyDisplay: display,
      minimumFractionDigits: minimum,
      maximumFractionDigits: maximum,
    }).format(value);
  const text = make("symbol");
  return printable && !printable(text) ? make("code") : text;
}

export function percent(value: number, locale: string) {
  return `${quantity(value, locale)} %`;
}

function dateParts(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const time = Date.UTC(year, month - 1, day);
  const check = new Date(time);
  return check.getUTCMonth() === month - 1 && check.getUTCDate() === day ? time : undefined;
}

export function formatDate(value: string, locale: string, style: "long" | "medium" = "long") {
  const time = dateParts(value);
  if (time === undefined) return value;
  return dateFormat(locale, { dateStyle: style, timeZone: "UTC" }).format(time);
}

export function formatDateRange(from: string, to: string, locale: string) {
  const start = dateParts(from);
  const end = dateParts(to);
  if (start === undefined || end === undefined) return from === to ? from : `${from} – ${to}`;
  return dateFormat(locale, { dateStyle: "long", timeZone: "UTC" }).formatRange(start, Math.max(start, end));
}

export function formatTime(value: string, locale: string) {
  const match = /^(\d{2}):(\d{2})/.exec(value);
  if (!match) return value;
  const time = Date.UTC(1970, 0, 1, Number(match[1]), Number(match[2]));
  return dateFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(time).replace(/\s/g, "\u00A0");
}

export function formatMoment(date: string | undefined, time: string | undefined, locale: string) {
  if (!date) return undefined;
  const day = formatDate(date, locale);
  return time ? `${day}, ${formatTime(time, locale)}` : day;
}

export function excelDate(value: string | undefined) {
  if (!value) return undefined;
  const time = dateParts(value);
  return time === undefined ? undefined : time / 86400000 + 25569;
}

export function currencyName(currency: string, lang: Lang, locale: string) {
  if (currency === "XXX") return `${vocabulary[lang].noCurrency} (XXX)`;
  if (!isCurrencyCode(currency)) return currency;
  try {
    const names = currencyNames.get(locale) ?? remember(currencyNames, locale, new Intl.DisplayNames(locale, { type: "currency" }));
    const name = names.of(currency);
    if (!name || name === currency) return currency;
    return `${name.charAt(0).toLocaleUpperCase(locale)}${name.slice(1)} (${currency})`;
  } catch {
    return currency;
  }
}
