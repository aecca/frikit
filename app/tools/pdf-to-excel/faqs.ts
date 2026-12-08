import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo paso un PDF a Excel?",
      answer:
        "Abre el PDF y la herramienta encuentra las tablas sola. Revisa las que encontró y usa «Descargar Excel (.xlsx)»; en «Hojas» eliges «Una por tabla» o «Todas en una». También tienes «Descargar CSV» y «Copiar tabla».",
    },
    {
      question: "¿Los montos y las fechas quedan como números en Excel?",
      answer:
        "Sí. Los montos con S/, $, R$ o €, los negativos entre paréntesis y los decimales con coma o punto pasan como números, y las fechas como fechas. Los códigos de 11 dígitos o más, o que empiezan con 0, quedan como texto para no perder dígitos.",
    },
    {
      question: "¿Sirve con estados de cuenta de varias páginas o escaneados?",
      answer:
        "Las tablas que siguen en varias páginas se unen, y se omiten los encabezados, pies y números de página que se repiten. Un PDF escaneado no tiene texto que leer: usa «Abrir en OCR de PDF escaneado» y luego abre aquí el PDF que obtengas.",
    },
    {
      question: "¿Mi estado de cuenta se sube a algún servidor?",
      answer:
        "No. Las tablas se leen en tu navegador y el PDF no sale de tu equipo. La primera vez se descarga un componente de unos 10 MB para leer el PDF.",
    },
  ],
  pt: [
    {
      question: "Como converto PDF em Excel?",
      answer:
        "Abra o PDF e a ferramenta encontra as tabelas sozinha. Confira as que ela achou e use «Baixar Excel (.xlsx)»; em «Abas», escolha «Uma por tabela» ou «Todas em uma». Também há «Baixar CSV» e «Copiar tabela».",
    },
    {
      question: "Valores e datas ficam como números no Excel?",
      answer:
        "Sim. Valores com R$, $, S/ ou €, negativos entre parênteses e decimais com vírgula ou ponto viram números, e as datas viram datas. Códigos com 11 dígitos ou mais, ou que começam com 0, ficam como texto para não perder dígitos.",
    },
    {
      question: "Funciona com extratos de várias páginas ou escaneados?",
      answer:
        "Tabelas que continuam em várias páginas são unidas, e cabeçalhos, rodapés e números de página repetidos ficam de fora. Um PDF escaneado não tem texto para ler: use «Abrir no OCR de PDF escaneado» e depois abra aqui o PDF que receber.",
    },
    {
      question: "Meu extrato bancário é enviado para algum servidor?",
      answer:
        "Não. As tabelas são lidas no seu navegador e o PDF não sai do seu aparelho. Na primeira vez, é baixado um componente de cerca de 10 MB para ler o PDF.",
    },
  ],
  en: [
    {
      question: "How do I convert a PDF to Excel?",
      answer:
        "Open the PDF and the tool finds the tables on its own. Check the ones it found and use “Download Excel (.xlsx)”; under “Sheets”, choose “One per table” or “All in one”. There are also “Download CSV” and “Copy table”.",
    },
    {
      question: "Do amounts and dates come out as numbers in Excel?",
      answer:
        "Yes. Amounts with $, R$, S/ or €, negatives in parentheses, and decimals with a comma or a dot become numbers, and dates become dates. Codes with 11 or more digits, or that start with 0, stay as text so no digits are lost.",
    },
    {
      question: "Does it work with multi-page or scanned bank statements?",
      answer:
        "Tables that run across several pages are joined, and repeated headers, footers and page numbers are left out. A scanned PDF has no text to read: use “Open in Scanned PDF OCR”, then open the PDF you get here.",
    },
    {
      question: "Is my bank statement uploaded to a server?",
      answer:
        "No. The tables are read in your browser and the PDF stays on your device. The first time, a component of about 10 MB is downloaded to read the PDF.",
    },
  ],
};
