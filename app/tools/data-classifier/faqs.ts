import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo clasifico por categorías los gastos de un Excel o CSV?",
      answer:
        "Pulsa «Elegir archivo» o suelta tu CSV, Excel o PDF; para probar, usa «Cargar ejemplo». Elige la columna en «Texto a clasificar» y, si quieres sumar montos, la «Columna numérica (opcional)». Ajusta las reglas y descarga con «Descargar Excel (2 hojas)» o en CSV.",
    },
    {
      question: "¿Cómo funcionan las reglas de clasificación?",
      answer:
        "Cada regla tiene una categoría y palabras separadas por comas. Una fila va a la primera regla con una palabra que aparezca en su texto, sin importar mayúsculas ni tildes; si ninguna coincide, queda «Sin categoría». También sirve una expresión regular entre barras, como /^pago/.",
    },
    {
      question: "¿Qué archivos y formatos de montos acepta?",
      answer:
        "CSV, TSV, Excel .xlsx y PDF con texto, como estados de cuenta. Del Excel se lee la primera hoja y su primera fila es el encabezado; del PDF, la tabla de movimientos, aunque ocupe varias páginas. Si está escaneado, pásalo antes por OCR. Los montos pueden llevar S/, $ o € y coma o punto decimal, como 1.234,56 o 1,234.56.",
    },
    {
      question: "¿Mi archivo se sube a algún servidor?",
      answer:
        "No. El archivo se lee y se clasifica en tu navegador, sin enviarse a ningún servidor. Las reglas que editas quedan guardadas en este navegador, sin cuenta, y puedes borrarlas en «Tus datos en este navegador», en la página «Ajustes».",
    },
  ],
  pt: [
    {
      question: "Como classifico por categoria os gastos de um Excel ou CSV?",
      answer:
        "Clique em «Escolher arquivo» ou solte seu CSV, Excel ou PDF; para testar, use «Carregar exemplo». Escolha a coluna em «Texto para classificar» e, se quiser somar valores, a «Coluna numérica (opcional)». Ajuste as regras e baixe com «Baixar Excel (2 abas)» ou em CSV.",
    },
    {
      question: "Como funcionam as regras de classificação?",
      answer:
        "Cada regra tem uma categoria e palavras separadas por vírgulas. Uma linha vai para a primeira regra com uma palavra que apareça no seu texto, ignorando maiúsculas e acentos; se nenhuma bater, fica «Sem categoria». Vale também uma expressão regular entre barras, como /^pagamento/.",
    },
    {
      question: "Quais arquivos e formatos de valores ele aceita?",
      answer:
        "CSV, TSV, Excel .xlsx e PDF com texto, como extratos. Do Excel é lida a primeira aba, e a primeira linha vira o cabeçalho; do PDF, a tabela de lançamentos, mesmo em várias páginas. Se estiver escaneado, passe-o antes pelo OCR. Os valores podem ter R$, $ ou € e vírgula ou ponto decimal, como 1.234,56 ou 1,234.56.",
    },
    {
      question: "Meu arquivo é enviado para algum servidor?",
      answer:
        "Não. O arquivo é lido e classificado no seu navegador, sem ser enviado a nenhum servidor. As regras que você edita ficam salvas neste navegador, sem conta, e você pode apagá-las em «Seus dados neste navegador», na página «Ajustes».",
    },
  ],
  en: [
    {
      question: "How do I categorize expenses from an Excel or CSV file?",
      answer:
        "Press “Choose file” or drop your CSV, Excel or PDF file; to try it out, use “Load sample”. Pick the column in “Text column to classify” and, to add up amounts, the “Numeric column (optional)”. Adjust the rules, then use “Download Excel (2 sheets)” or CSV.",
    },
    {
      question: "How do the classification rules work?",
      answer:
        "Each rule has a category and comma-separated keywords. A row goes to the first rule with a keyword found in its text, ignoring case and accents; if none match, it stays “Uncategorized”. You can also use a regular expression between slashes, like /^payment/.",
    },
    {
      question: "Which files and amount formats does it accept?",
      answer:
        "CSV, TSV, Excel .xlsx and PDFs with text, like bank statements. For Excel it reads the first sheet, with the first row as the header; for a PDF, the transactions table, even across pages. Run a scanned PDF through OCR first. Amounts can include $, € or £ and a decimal point or comma, as in 1,234.56 or 1.234,56.",
    },
    {
      question: "Is my file uploaded to a server?",
      answer:
        "No. The file is read and classified in your browser and never sent to a server. The rules you edit stay saved in this browser, with no account, and you can delete them under “Your data in this browser” on the “Settings” page.",
    },
  ],
};
