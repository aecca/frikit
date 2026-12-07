export type Country = "PE" | "MX" | "CO";

export type DocumentType =
  | "invoice"
  | "receipt"
  | "credit"
  | "debit"
  | "export"
  | "transfer"
  | "payment"
  | "payroll"
  | "other";

export type Code = { code: string; name?: string };

export type TaxId = { scheme?: string; value: string };

export type Party = {
  name?: string;
  tradeName?: string;
  taxId?: TaxId;
  address?: string;
  postalCode?: string;
  regime?: Code;
};

export type Unit = { code?: string; name?: string };

export type Line = {
  code?: string;
  description: string;
  quantity?: number;
  unit?: Unit;
  unitPrice?: number;
  priceQuantity?: number;
  discount?: number;
  amount?: number;
  free?: boolean;
};

export type TotalKind =
  | "subtotal"
  | "discount"
  | "charge"
  | "taxable"
  | "exonerated"
  | "unaffected"
  | "export"
  | "free"
  | "exempt"
  | "tax"
  | "withholding"
  | "perception"
  | "withPerception"
  | "prepaid"
  | "rounding"
  | "total";

export type TotalRow = { kind: TotalKind; name?: string; rate?: number; amount: number; after?: boolean };

export type Installment = { amount: number; due?: string };

export type PaymentTerms = {
  form?: "cash" | "credit";
  means?: Code;
  method?: Code;
  conditions?: string;
  due?: string;
  pending?: number;
  installments: Installment[];
  detraction?: { percent?: number; amount?: number };
};

export type PaidDocument = {
  uuid: string;
  series?: string;
  folio?: string;
  currency?: string;
  installment?: number;
  previousBalance?: number;
  paid?: number;
  balance?: number;
};

export type PaymentRecord = {
  date?: string;
  time?: string;
  means?: Code;
  currency?: string;
  exchangeRate?: number;
  amount?: number;
  operation?: string;
  documents: PaidDocument[];
};

export type Reference =
  | { kind: "modifies"; id?: string; uuid?: string; date?: string; type?: Code }
  | { kind: "related"; uuid: string; relation?: Code }
  | { kind: "order"; id: string }
  | { kind: "despatch"; id: string };

export type Identifiers = {
  uuid?: { label: string; value: string };
  stamped?: { date?: string; time?: string };
  issuerCertificate?: string;
  authorityCertificate?: string;
  certifier?: string;
  validation?: { status: "validated" | "rejected"; date?: string; time?: string };
  testing?: boolean;
};

export type Invoice = {
  country: Country;
  type: DocumentType;
  typeCode?: string;
  typeName?: string;
  number?: string;
  issued?: string;
  time?: string;
  due?: string;
  currency: string;
  exchangeRate?: number;
  place?: string;
  use?: Code;
  seller: Party;
  buyer: Party;
  lines: Line[];
  totals: TotalRow[];
  summary: { subtotal?: number; discount?: number; taxes?: number; withheld?: number; total?: number };
  terms: PaymentTerms;
  payments: PaymentRecord[];
  paidTotal?: number;
  references: Reference[];
  reason?: { code?: string; name?: string; text?: string };
  notes: string[];
  ids: Identifiers;
};

export type Receipt = {
  authority: "SUNAT" | "DIAN";
  reference?: string;
  issuer?: string;
  uuid?: string;
  status: "accepted" | "observed" | "rejected" | "other";
  code?: string;
  description?: string;
  date?: string;
  time?: string;
};

export type ReadProblem = "broken" | "unknown" | "old" | "brokenZip" | "emptyZip" | "tooBig";

export type ReadResult =
  | { kind: "invoice"; invoice: Invoice }
  | { kind: "receipt"; receipt: Receipt }
  | { kind: "problem"; problem: ReadProblem };
