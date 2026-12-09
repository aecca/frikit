export type Country = "PE" | "MX" | "CO" | "BR" | "CL" | "EC";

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
  stateRegistration?: string;
  activity?: string;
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
  | "services"
  | "freight"
  | "insurance"
  | "charge"
  | "taxable"
  | "exonerated"
  | "unaffected"
  | "export"
  | "free"
  | "exempt"
  | "tax"
  | "included"
  | "withholding"
  | "perception"
  | "withPerception"
  | "prepaid"
  | "rounding"
  | "tip"
  | "total";

export type TotalRow = { kind: TotalKind; name?: string; rate?: number; amount: number; after?: boolean };

export type Installment = { amount: number; due?: string };

export type PaymentTerms = {
  form?: "cash" | "credit" | "free";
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
  | { kind: "despatch"; id: string }
  | { kind: "document"; id?: string; date?: string; type: Code };

export type SatQuery = { uuid: string; issuer: string; receiver: string; total: string; seal: string };

export type Identifiers = {
  uuid?: { label: string; value: string };
  stamped?: { date?: string; time?: string };
  issuerCertificate?: string;
  authorityCertificate?: string;
  certifier?: string;
  accessKey?: string;
  authorization?: string;
  validation?: { status: "validated" | "rejected"; date?: string; time?: string };
  testing?: boolean;
  qr?: string;
  sat?: SatQuery;
  seals?: { issuer?: string; authority?: string; chain?: string };
  digest?: string;
  emission?: string;
  ted?: string;
  resolution?: { number: string; date?: string };
};

export type DanfeMoment = { date?: string; time?: string };

export type DanfeAddress = { street?: string; district?: string; city?: string; state?: string; postalCode?: string; phone?: string };

export type DanfeParty = {
  name?: string;
  taxId?: string;
  stateRegistration?: string;
  address: DanfeAddress;
};

export type DanfeItem = {
  code?: string;
  description: string;
  extra?: string;
  ncm?: string;
  cst?: string;
  cfop?: string;
  unit?: string;
  quantity?: number;
  unitPrice?: number;
  discount?: number;
  total?: number;
  icmsBase?: number;
  icms?: number;
  icmsRate?: number;
  icmsStBase?: number;
  icmsSt?: number;
  ipi?: number;
  ipiRate?: number;
};

export type DanfeVolume = { quantity?: number; kind?: string; brand?: string; numbering?: string; gross?: number; net?: number };

export type Danfe = {
  model: string;
  key: string;
  operation?: string;
  emission?: string;
  issued: DanfeMoment;
  moved: DanfeMoment;
  protocol?: { number: string } & DanfeMoment;
  issuer: DanfeParty & { stStateRegistration?: string };
  recipient: DanfeParty & { foreign?: boolean };
  bill?: { number?: string; original?: number; discount?: number; net?: number };
  installments: { number?: string; due?: string; amount?: number }[];
  totals: {
    icmsBase?: number;
    icms?: number;
    icmsStBase?: number;
    icmsSt?: number;
    products?: number;
    freight?: number;
    insurance?: number;
    discount?: number;
    other?: number;
    ipi?: number;
    total?: number;
    taxes?: number;
  };
  services?: { municipalRegistration?: string; total?: number; base?: number; iss?: number };
  transport: {
    mode?: string;
    carrier?: { name?: string; taxId?: string; stateRegistration?: string; street?: string; city?: string; state?: string };
    vehicle?: { plate?: string; state?: string; rntc?: string };
    volumes: DanfeVolume[];
  };
  items: DanfeItem[];
  fiscal?: string;
  complement?: string;
  payments: { means?: Code; amount?: number }[];
  change?: number;
  qr?: string;
  consult?: string;
};

export type Invoice = {
  country: Country;
  type: DocumentType;
  typeCode?: string;
  typeName?: string;
  number?: string;
  series?: string;
  nature?: { name: string; detail?: string };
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
  danfe?: Danfe;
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

export type ReadProblem = "broken" | "unknown" | "old" | "brokenZip" | "emptyZip" | "tooBig" | "pdf" | "page" | "empty";

export type ReadResult =
  | { kind: "invoice"; invoice: Invoice }
  | { kind: "receipt"; receipt: Receipt }
  | { kind: "problem"; problem: ReadProblem };
