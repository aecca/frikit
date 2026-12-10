import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo hago una cotización en PDF?",
      answer:
        "Elige «Cotización» en «Tipo de documento», completa «Emisor» y «Cliente», y suma cada concepto con «Agregar concepto». El subtotal, el impuesto y el total se calculan solos. Revisa la vista previa y usa «Descargar PDF».",
    },
    {
      question: "¿El PDF sirve como factura electrónica?",
      answer:
        "No. Es un PDF con tus datos, los conceptos y los totales, pero no se envía a ninguna autoridad tributaria, así que no es un comprobante electrónico, aunque elijas «Factura».",
    },
    {
      question: "¿Qué monedas e impuestos puedo usar?",
      answer:
        "Puedes elegir PEN, MXN, COP, ARS, CLP, BRL, USD o EUR. Algunas monedas traen el impuesto propuesto, como IGV de 18 % en soles o IVA de 16 % en pesos mexicanos. Puedes cambiar su nombre y su «Tasa (%)», o dejarla en 0.",
    },
    {
      question: "¿Dónde se guardan mis datos y mi logo?",
      answer:
        "Solo en este navegador, sin cuenta: tus datos de emisor, logo, moneda, impuesto, notas y numeración quedan para la próxima vez. El documento en curso, con su cliente y sus conceptos, también queda hasta que empiezas uno nuevo. Nada se envía a un servidor. Bórralos con «Borrar datos guardados».",
    },
  ],
  pt: [
    {
      question: "Como faço um orçamento em PDF?",
      answer:
        "Escolha «Orçamento» em «Tipo de documento», preencha «Emissor» e «Cliente» e inclua cada item com «Adicionar item». O subtotal, o imposto e o total são calculados sozinhos. Confira a prévia e use «Baixar PDF».",
    },
    {
      question: "O PDF vale como nota fiscal eletrônica?",
      answer:
        "Não. É um PDF com seus dados, os itens e os totais, mas ele não é enviado a nenhuma autoridade fiscal, então não é uma nota fiscal eletrônica, mesmo se você escolher «Fatura».",
    },
    {
      question: "Quais moedas e impostos posso usar?",
      answer:
        "Você pode escolher PEN, MXN, COP, ARS, CLP, BRL, USD ou EUR. Em reais, o imposto começa vazio: escreva o nome, como ISS, e a «Alíquota (%)». Em soles ou pesos mexicanos, ele já vem sugerido, como IGV de 18% ou IVA de 16%.",
    },
    {
      question: "Onde ficam salvos meus dados e meu logo?",
      answer:
        "Só neste navegador, sem conta: seus dados de emissor, logo, moeda, imposto, observações e numeração ficam para a próxima vez. O documento em andamento, com cliente e itens, também fica até você começar outro. Nada é enviado a um servidor. Apague com «Apagar dados salvos».",
    },
  ],
  en: [
    {
      question: "How do I make a quote or invoice as a PDF?",
      answer:
        "Under “Document type”, pick “Quote” or “Invoice”, fill in “From” and “Client”, and add each line with “Add item”. Subtotal, tax and total are worked out for you. Check the preview and use “Download PDF”.",
    },
    {
      question: "Is the PDF an official electronic invoice?",
      answer:
        "No. It's a PDF with your details, line items and totals, but it isn't sent to any tax authority, so it isn't an official e-invoice, even if you pick “Invoice”.",
    },
    {
      question: "Which currencies and taxes can I use?",
      answer:
        "You can pick PEN, MXN, COP, ARS, CLP, BRL, USD or EUR. Some currencies come with a suggested tax, such as 18% IGV for soles or 16% IVA for Mexican pesos. You can change its name and “Rate (%)”, or set it to 0.",
    },
    {
      question: "Where are my details and logo saved?",
      answer:
        "Only in this browser, with no account: your “From” details, logo, currency, tax, notes and numbering stay for next time. The current document, with its client and line items, also stays until you start a new one. Nothing is sent to a server. Delete them with “Clear saved data”.",
    },
  ],
};
