import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo clasifico por categorías los gastos de un Excel o CSV?",
      answer:
        "Pulsa «Elegir archivo» o suelta tu CSV o Excel; para probar, usa «Cargar ejemplo». Elige la columna en «Texto a clasificar» y, si quieres sumar montos, la «Columna numérica (opcional)». Ajusta las reglas y descarga con «Descargar Excel (2 hojas)» o en CSV.",
    },
    {
      question: "¿Cómo funcionan las reglas de clasificación?",
      answer:
        "Cada regla tiene una categoría y palabras separadas por comas. Una fila va a la primera regla con una palabra que aparezca en su texto, sin importar mayúsculas ni tildes; si ninguna coincide, queda «Sin categoría». También sirve una expresión regular entre barras, como /^pago/.",
    },
    {
      question: "¿Qué archivos y formatos de montos acepta?",
      answer:
        "CSV, TSV y Excel .xlsx; del Excel se lee la primera hoja, y la primera fila se toma como encabezado. Los montos pueden llevar S/, $ o € y usar coma o punto decimal, como 1.234,56 o 1,234.56. El Excel que descargas trae tus datos con su categoría y una hoja de resumen.",
    },
    {
      question: "¿Mi archivo se sube a algún servidor?",
      answer:
        "No. El archivo se lee y se clasifica en tu navegador, sin enviarse a ningún servidor. Las reglas que editas quedan guardadas en este navegador, sin cuenta, y puedes borrarlas en «Tus datos en este navegador», en la página «Créditos y licencias».",
    },
  ],
  pt: [
    {
      question: "Como classifico por categoria os gastos de um Excel ou CSV?",
      answer:
        "Clique em «Escolher arquivo» ou solte seu CSV ou Excel; para testar, use «Carregar exemplo». Escolha a coluna em «Texto para classificar» e, se quiser somar valores, a «Coluna numérica (opcional)». Ajuste as regras e baixe com «Baixar Excel (2 abas)» ou em CSV.",
    },
    {
      question: "Como funcionam as regras de classificação?",
      answer:
        "Cada regra tem uma categoria e palavras separadas por vírgulas. Uma linha vai para a primeira regra com uma palavra que apareça no seu texto, ignorando maiúsculas e acentos; se nenhuma bater, fica «Sem categoria». Vale também uma expressão regular entre barras, como /^pagamento/.",
    },
    {
      question: "Quais arquivos e formatos de valores ele aceita?",
      answer:
        "CSV, TSV e Excel .xlsx; do Excel é lida a primeira aba, e a primeira linha vira o cabeçalho. Os valores podem ter R$, $ ou € e usar vírgula ou ponto decimal, como 1.234,56 ou 1,234.56. O Excel baixado traz seus dados com a categoria e uma aba de resumo.",
    },
    {
      question: "Meu arquivo é enviado para algum servidor?",
      answer:
        "Não. O arquivo é lido e classificado no seu navegador, sem ser enviado a nenhum servidor. As regras que você edita ficam salvas neste navegador, sem conta, e você pode apagá-las em «Seus dados neste navegador», na página «Créditos e licenças».",
    },
  ],
  en: [
    {
      question: "How do I categorize expenses from an Excel or CSV file?",
      answer:
        "Press “Choose file” or drop your CSV or Excel file; to try it out, use “Load sample”. Pick the column in “Text column to classify” and, to add up amounts, the “Numeric column (optional)”. Adjust the rules, then use “Download Excel (2 sheets)” or CSV.",
    },
    {
      question: "How do the classification rules work?",
      answer:
        "Each rule has a category and comma-separated keywords. A row goes to the first rule with a keyword found in its text, ignoring case and accents; if none match, it stays “Uncategorized”. You can also use a regular expression between slashes, like /^payment/.",
    },
    {
      question: "Which files and amount formats does it accept?",
      answer:
        "CSV, TSV and Excel .xlsx; for Excel it reads the first sheet, and the first row is taken as the header. Amounts can include $, € or £ and use a decimal point or comma, as in 1,234.56 or 1.234,56. The Excel download has your data with its category plus a summary sheet.",
    },
    {
      question: "Is my file uploaded to a server?",
      answer:
        "No. The file is read and classified in your browser and never sent to a server. The rules you edit stay saved in this browser, with no account, and you can delete them under “Your data in this browser” on the “Credits and licenses” page.",
    },
  ],
};
