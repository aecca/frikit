import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo abro una factura XML y la paso a PDF?",
      answer:
        "Arrastra el XML o el ZIP a la página, o usa «Elegir archivos», y verás el comprobante con sus datos, el detalle y los totales. Usa «Descargar PDF» o «Descargar en Excel». Con varios archivos, «Descargar todo en PDF» te da un ZIP.",
    },
    {
      question: "¿Qué facturas XML puede leer?",
      answer:
        "De Perú, facturas, boletas y notas en UBL 2.1, y los CDR de SUNAT. De México, CFDI 4.0 y 3.3, también los de pago. De Colombia, facturas y notas de la DIAN y sus respuestas. De Brasil, NF-e y NFC-e. De Chile, facturas, boletas y notas del SII. De Ecuador, facturas y notas del SRI.",
    },
    {
      question: "¿Verifica la factura ante SUNAT, SAT, DIAN u otra autoridad?",
      answer:
        "Solo con el SAT de México, y si lo pides: «Verificar en el SAT» te dice si el CFDI está vigente o cancelado. No consulta a SUNAT, la DIAN ni otras autoridades: si el XML trae su respuesta, como el CDR o el protocolo de la NF-e, ves si fue aceptado. El PDF es una representación impresa: lo que vale es el XML.",
    },
    {
      question: "¿Mis facturas se suben a internet?",
      answer:
        "No. Los XML y los ZIP se leen en tu navegador, y el PDF y el Excel se arman en tu equipo; al cerrar la página, desaparecen. Con facturas peruanas en dólares se baja la tabla SBS, sin enviar nada. Si verificas un CFDI en el SAT, solo salen el folio fiscal, los RFC, el total y 8 caracteres del sello, y no se guardan.",
    },
  ],
  pt: [
    {
      question: "Como abro uma fatura XML e passo para PDF?",
      answer:
        "Arraste o XML ou o ZIP para a página, ou use «Escolher arquivos», e você vê o documento com os dados, os itens e os totais. Use «Baixar PDF» ou «Baixar em Excel». Com vários arquivos, «Baixar tudo em PDF» gera um ZIP.",
    },
    {
      question: "Quais notas e faturas XML ele consegue ler?",
      answer:
        "Do Peru, faturas, boletas e notas em UBL 2.1, e os CDR da SUNAT. Do México, CFDI 4.0 e 3.3, inclusive os de pagamento. Da Colômbia, faturas e notas da DIAN e suas respostas. Do Brasil, NF-e e NFC-e. Do Chile, faturas, boletas e notas do SII. Do Equador, faturas e notas do SRI.",
    },
    {
      question: "Ele confere o documento na SEFAZ, na SUNAT ou em outro fisco?",
      answer:
        "Só no SAT do México, e se você pedir: “Verificar no SAT” mostra se o CFDI está vigente ou cancelado. A SEFAZ, a SUNAT e os outros fiscos não são consultados: se o XML trouxer a resposta da autoridade, como o protocolo da NF-e ou o CDR, você vê se foi aceito. O PDF é uma representação impressa: o válido é o XML.",
    },
    {
      question: "Minhas faturas são enviadas para a internet?",
      answer:
        "Não. Os XML e os ZIP são lidos no seu navegador, e o PDF e o Excel são montados no seu aparelho; ao fechar a página, somem. Com faturas peruanas em dólares, baixa-se a tabela da SBS sem enviar nada. Se você verificar um CFDI no SAT, só saem o folio fiscal, os RFC, o total e 8 caracteres do selo, e nada fica guardado.",
    },
  ],
  en: [
    {
      question: "How do I open an XML invoice and turn it into a PDF?",
      answer:
        "Drag the XML or ZIP onto the page, or use “Choose files”, and you'll see the document with its parties, line items and totals. Use “Download PDF” or “Download as Excel”. With several files, “Download all as PDF” gives you a ZIP.",
    },
    {
      question: "Which XML invoices can it read?",
      answer:
        "From Peru, UBL 2.1 invoices, boletas and notes, plus SUNAT's CDR. From Mexico, CFDI 4.0 and 3.3, including payment CFDI. From Colombia, DIAN invoices and notes and their responses. From Brazil, NF-e and NFC-e. From Chile, SII invoices, boletas and notes. From Ecuador, SRI invoices and notes.",
    },
    {
      question: "Does it check the invoice with SUNAT, SAT, DIAN or another authority?",
      answer:
        "Only with Mexico's SAT, if you ask: “Verify with the SAT” tells you if the CFDI is valid or cancelled. SUNAT, DIAN and the others aren't queried: if the XML has the authority's answer, such as SUNAT's CDR or the NF-e protocol, you see if it was accepted. The PDF is a printed representation; the XML is what counts.",
    },
    {
      question: "Are my invoices uploaded anywhere?",
      answer:
        "No. XML and ZIP files are read in your browser, and the PDF and Excel are made on your device; close the page and they're gone. For Peruvian invoices in dollars, the SBS rate table downloads, sending nothing. A SAT check sends only the fiscal folio, the RFCs, the total and 8 seal characters, and nothing is kept.",
    },
  ],
};
