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
        "No consulta a SUNAT, SAT, DIAN ni otra autoridad tributaria: muestra lo que dice el XML. Si viene con la respuesta de la autoridad, como el CDR de SUNAT, la respuesta de la DIAN, el protocolo de la NF-e o la autorización del SRI, ves si fue aceptada o rechazada. El PDF es una copia legible, no un documento oficial.",
    },
    {
      question: "¿Mis facturas se suben a internet?",
      answer:
        "No. Los XML y los ZIP se leen en tu navegador, y el PDF y el Excel se arman en tu equipo. Tampoco se guardan: al cerrar la página, desaparecen. Si una factura peruana está en dólares, se descarga la tabla del tipo de cambio SBS sin enviar nada de la factura.",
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
        "Ele não consulta a SEFAZ, a SUNAT nem outro fisco: mostra o que está no XML. Se vier com a resposta da autoridade, como o protocolo da NF-e, o CDR da SUNAT, a resposta da DIAN ou a autorização do SRI, você vê se foi aceita ou rejeitada. O PDF é uma cópia legível, não um documento oficial.",
    },
    {
      question: "Minhas faturas são enviadas para a internet?",
      answer:
        "Não. Os XML e os ZIP são lidos no seu navegador, e o PDF e o Excel são montados no seu aparelho. Eles também não ficam salvos: ao fechar a página, somem. Se uma fatura peruana estiver em dólares, a tabela de câmbio da SBS é baixada sem enviar nada da fatura.",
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
        "It doesn't query SUNAT, SAT, DIAN or any other tax authority: it shows what the XML says. If it comes with the authority's answer, such as SUNAT's CDR, DIAN's response, the NF-e protocol or the SRI authorization, you'll see whether it was accepted or rejected. The PDF is a readable copy, not an official document.",
    },
    {
      question: "Are my invoices uploaded anywhere?",
      answer:
        "No. The XML and ZIP files are read in your browser, and the PDF and Excel files are made on your device. They aren't saved either: close the page and they're gone. For a Peruvian invoice in dollars, the SBS exchange rate table is downloaded without sending anything from the invoice.",
    },
  ],
};
