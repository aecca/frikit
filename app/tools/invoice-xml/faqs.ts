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
        "De Perú, facturas, boletas y notas de crédito y débito en UBL 2.1, y los CDR de SUNAT. De México, CFDI 4.0 y 3.3, incluidos los de pago. De Colombia, facturas y notas de la DIAN, también dentro del contenedor, y sus respuestas.",
    },
    {
      question: "¿Verifica la factura ante SUNAT, SAT o DIAN?",
      answer:
        "No se conecta a ninguna autoridad: muestra lo que dice el XML. Si junto al XML está el CDR de SUNAT o la respuesta de la DIAN, ves si fue aceptada o rechazada. El PDF es una copia legible, no un documento oficial.",
    },
    {
      question: "¿Mis facturas se suben a internet?",
      answer:
        "No. Los XML y los ZIP se leen en tu navegador, y el PDF y el Excel se arman en tu equipo. Tampoco se guardan: al cerrar la página, desaparecen.",
    },
  ],
  pt: [
    {
      question: "Como abro uma fatura XML e passo para PDF?",
      answer:
        "Arraste o XML ou o ZIP para a página, ou use «Escolher arquivos», e você vê o documento com os dados, os itens e os totais. Use «Baixar PDF» ou «Baixar em Excel». Com vários arquivos, «Baixar tudo em PDF» gera um ZIP.",
    },
    {
      question: "Quais faturas XML ele consegue ler?",
      answer:
        "Do Peru, faturas, boletas e notas de crédito e débito em UBL 2.1, e os CDR da SUNAT; do México, CFDI 4.0 e 3.3, inclusive os de pagamento. Da Colômbia, faturas e notas da DIAN, também dentro do contêiner, e suas respostas. A NF-e do Brasil não é lida.",
    },
    {
      question: "Ele confere a fatura na SUNAT, no SAT ou na DIAN?",
      answer:
        "Ele não se conecta a nenhuma autoridade: mostra o que está no XML. Se junto do XML vier o CDR da SUNAT ou a resposta da DIAN, você vê se foi aceita ou rejeitada. O PDF é uma cópia legível, não um documento oficial.",
    },
    {
      question: "Minhas faturas são enviadas para a internet?",
      answer:
        "Não. Os XML e os ZIP são lidos no seu navegador, e o PDF e o Excel são montados no seu aparelho. Eles também não ficam salvos: ao fechar a página, somem.",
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
        "From Peru, UBL 2.1 invoices, boletas, and credit and debit notes, plus SUNAT's CDR. From Mexico, CFDI 4.0 and 3.3, including payment CFDI. From Colombia, DIAN invoices and notes, also inside the AttachedDocument, plus DIAN's responses.",
    },
    {
      question: "Does it check the invoice with SUNAT, SAT or DIAN?",
      answer:
        "It doesn't connect to any tax authority: it shows what the XML says. If SUNAT's CDR or DIAN's response comes with the XML, you'll see whether it was accepted or rejected. The PDF is a readable copy, not an official document.",
    },
    {
      question: "Are my invoices uploaded anywhere?",
      answer:
        "No. The XML and ZIP files are read in your browser, and the PDF and Excel files are made on your device. They aren't saved either: close the page and they're gone.",
    },
  ],
};
