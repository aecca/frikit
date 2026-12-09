import type { Lang } from "~/lib/paths";
import { writeXlsx } from "~/lib/xlsx";
import { matchReceipts } from "~/tools/invoice-xml/batch";
import { readInvoiceFile, repeatedInvoices } from "~/tools/invoice-xml/logic";
import type { Invoice, ReadResult, Receipt } from "~/tools/invoice-xml/model";
import { invoicePdf } from "~/tools/invoice-xml/pdf";
import { invoiceSheets } from "~/tools/invoice-xml/sheets";
import { documentTitle, documentTotal, fileStem } from "~/tools/invoice-xml/view";
import { type Artifact, artifactSchema, FrikitError, type ToolSpec } from "../contract";

const langs = ["es", "pt", "en"] as const satisfies readonly Lang[];
const locales: Record<Lang, string> = { es: "es-419", pt: "pt-BR", en: "en-US" };
const workbookNames: Record<Lang, string> = { es: "facturas.xlsx", pt: "faturas.xlsx", en: "invoices.xlsx" };
const outputs = ["pdf", "xlsx"] as const;
const maxFiles = 500;
const maxFileBytes = 200 * 1024 * 1024;

type Output = (typeof outputs)[number];

function isLang(value: unknown): value is Lang {
  return langs.some((lang) => lang === value);
}

function isOutput(value: unknown): value is Output {
  return outputs.some((output) => output === value);
}

function summaryOf(invoice: Invoice, lang: Lang) {
  return {
    country: invoice.country,
    type: invoice.type,
    title: documentTitle(invoice, lang),
    series: invoice.series,
    number: invoice.number,
    issued: invoice.issued,
    due: invoice.due,
    currency: invoice.currency,
    total: documentTotal(invoice),
    taxes: invoice.summary.taxes,
    seller: { name: invoice.seller.name, taxId: invoice.seller.taxId?.value },
    buyer: { name: invoice.buyer.name, taxId: invoice.buyer.taxId?.value },
    lines: invoice.lines.length,
    uuid: invoice.ids.uuid?.value,
    testing: invoice.ids.testing,
  };
}

function receiptOf(receipt: Receipt) {
  return {
    authority: receipt.authority,
    status: receipt.status,
    reference: receipt.reference,
    code: receipt.code,
    description: receipt.description,
    date: receipt.date,
  };
}

export const readInvoiceXml: ToolSpec = {
  name: "read_invoice_xml",
  version: "1.0.0",
  tool: "invoice-xml",
  title: "Read e-invoice XML files",
  description:
    "Reads electronic invoice XML files from Peru (SUNAT), Mexico (CFDI), Colombia (DIAN), Brazil (NF-e), Chile (DTE) and Ecuador (SRI), on their own or inside ZIP files, on this computer. Nothing is uploaded. Returns each document in the order found: invoices (and credit notes, debit notes, receipts and payment complements) with their key fields, the tax authority's answers (SUNAT CDR, DIAN), and files that couldn't be read with the reason. Repeated invoices are listed once. With outputs, it also writes a readable PDF per invoice and one Excel workbook for all of them, and returns them as artifacts whose id can be passed to other frikit tools.",
  input: {
    type: "object",
    properties: {
      files: {
        type: "array",
        items: { type: "string" },
        minItems: 1,
        maxItems: maxFiles,
        description: "XML or ZIP files: paths on this computer (absolute, or relative to the folder the server runs in) or artifact ids.",
      },
      detail: {
        enum: ["summary", "full"],
        default: "summary",
        description: "summary gives the key fields of each invoice; full gives every field read from the XML, lines included.",
      },
      outputs: {
        type: "array",
        items: { enum: [...outputs] },
        default: [],
        description: "Files to write: pdf for one PDF per invoice, xlsx for one workbook with all of them.",
      },
      lang: { enum: [...langs], default: "es", description: "Language of the PDF and Excel labels: es, pt or en." },
    },
    required: ["files"],
  },
  output: {
    type: "object",
    properties: {
      documents: {
        type: "array",
        items: {
          type: "object",
          properties: {
            file: { type: "string" },
            container: { type: "string", description: "The ZIP the file came from." },
            kind: { enum: ["invoice", "receipt", "problem"] },
            invoice: {
              type: "object",
              description:
                "With detail summary: country, type, title, series, number, issued, due, currency, total, taxes, seller and buyer ({ name, taxId }), lines (count), uuid and testing. With detail full: every field read from the XML, lines included.",
            },
            receipt: { type: "object", description: "The tax authority's answer to an invoice." },
            problem: {
              enum: ["broken", "unknown", "old", "brokenZip", "emptyZip", "tooBig"],
              description: "broken: damaged XML. unknown: XML that isn't a supported e-invoice. old: an old version of the format. brokenZip, emptyZip: a damaged ZIP or one without XML. tooBig: an XML over 20 MB.",
            },
            repeated: { type: "boolean", description: "The same invoice was already listed." },
          },
          required: ["file", "kind"],
        },
      },
      counts: {
        type: "object",
        properties: { invoices: { type: "integer" }, receipts: { type: "integer" }, problems: { type: "integer" }, repeated: { type: "integer" } },
        required: ["invoices", "receipts", "problems", "repeated"],
      },
      artifacts: { type: "array", items: artifactSchema },
    },
    required: ["documents", "counts", "artifacts"],
  },
  writesFiles: true,
  needs: ["pdf-lib", "fflate", "qrcode"],
  limits: { timeoutMs: 120_000, maxBytes: maxFileBytes, maxItems: maxFiles },
  run: async (input, { files, signal, progress }) => {
    const refs = input.files;
    if (!Array.isArray(refs) || refs.length === 0 || refs.length > maxFiles || !refs.every((ref) => typeof ref === "string")) {
      throw new FrikitError("invalid_input", `Send files as a list of 1 to ${maxFiles} paths or artifact ids.`);
    }
    const detail = input.detail ?? "summary";
    if (detail !== "summary" && detail !== "full") throw new FrikitError("invalid_input", "Set detail to summary or full.");
    const wanted = input.outputs ?? [];
    if (!Array.isArray(wanted) || !wanted.every(isOutput)) throw new FrikitError("invalid_input", "List pdf, xlsx or both in outputs.");
    const lang = input.lang ?? "es";
    if (!isLang(lang)) throw new FrikitError("invalid_input", "Set lang to es, pt or en.");
    const locale = locales[lang];

    const found: { id: string; file: string; container?: string; result: ReadResult }[] = [];
    for (const [index, ref] of refs.entries()) {
      signal.throwIfAborted();
      const file = await files.read(ref, maxFileBytes);
      for (const entry of readInvoiceFile(file.name, file.bytes)) {
        found.push({ id: String(found.length), file: entry.name, container: entry.container, result: entry.result });
      }
      progress((index + 1) / refs.length / 2);
    }

    const invoices = found.flatMap((entry) => (entry.result.kind === "invoice" ? [{ id: entry.id, invoice: entry.result.invoice }] : []));
    const receipts = found.flatMap((entry) => (entry.result.kind === "receipt" ? [{ id: entry.id, receipt: entry.result.receipt }] : []));
    const repeated = repeatedInvoices(invoices);
    const unique = invoices.filter((entry) => !repeated.has(entry.id));
    const answers = matchReceipts(unique, receipts);

    const documents = found.map((entry) => {
      const base = { file: entry.file, container: entry.container, kind: entry.result.kind };
      if (entry.result.kind === "problem") return { ...base, problem: entry.result.problem };
      if (entry.result.kind === "receipt") return { ...base, receipt: receiptOf(entry.result.receipt) };
      const invoice = detail === "full" ? entry.result.invoice : summaryOf(entry.result.invoice, lang);
      return repeated.has(entry.id) ? { ...base, invoice, repeated: true } : { ...base, invoice };
    });

    const artifacts: Artifact[] = [];
    if (wanted.includes("pdf")) {
      for (const [index, entry] of unique.entries()) {
        signal.throwIfAborted();
        const stem = fileStem(entry.invoice, found[Number(entry.id)].file.replace(/\.[^.]+$/, ""));
        artifacts.push(await files.write(`${stem}.pdf`, await invoicePdf(entry.invoice, lang, locale), "application/pdf"));
        progress(0.5 + (index + 1) / unique.length / 4);
      }
    }
    if (wanted.includes("xlsx") && unique.length > 0) {
      signal.throwIfAborted();
      const sheets = invoiceSheets(
        unique.map((entry) => ({ file: found[Number(entry.id)].file, invoice: entry.invoice, receipt: answers.byInvoice.get(entry.id) })),
        lang,
        locale,
      );
      artifacts.push(
        await files.write(workbookNames[lang], writeXlsx(sheets), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
      );
    }
    progress(1);

    return {
      documents,
      counts: {
        invoices: unique.length,
        receipts: receipts.length,
        problems: found.length - invoices.length - receipts.length,
        repeated: repeated.size,
      },
      artifacts,
    };
  },
};
