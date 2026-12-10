import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo paso un Excel a PDF?",
      answer:
        "Abre tu archivo .xlsx, marca las hojas que quieres y elige el papel, la orientación y la escala. Ves cada página antes de usar «Descargar PDF». Con «Ajustar al ancho» todas las columnas entran en la página; con «Una página por hoja», cada hoja ocupa una sola página.",
    },
    {
      question: "¿El PDF mantiene el formato de mi Excel?",
      answer:
        "Sí: formatos de número y fecha, celdas combinadas, rellenos, bordes, fuentes en negrita, cursiva y color, alineación, texto ajustado, anchos de columna, altos de fila e imágenes. Las fuentes se cambian por otras parecidas y el texto se puede seleccionar y buscar.",
    },
    {
      question: "¿Qué no aparece en el PDF?",
      answer:
        "Los gráficos, las formas y el formato condicional no se dibujan; te avisamos si el archivo los tiene. Las fórmulas muestran el último resultado guardado en el archivo. Los .xls antiguos no se abren: guárdalos antes como .xlsx en Excel o LibreOffice.",
    },
    {
      question: "¿Mi archivo se sube a algún servidor?",
      answer: "No. El PDF se arma en tu navegador y el Excel no sale de tu equipo. Tampoco necesitas crear una cuenta.",
    },
  ],
  pt: [
    {
      question: "Como converto Excel em PDF?",
      answer:
        "Abra o arquivo .xlsx, marque as abas que quer e escolha o papel, a orientação e a escala. Você vê cada página antes de usar «Baixar PDF». Com «Ajustar à largura», todas as colunas cabem na página; com «Uma página por aba», cada aba fica numa página só.",
    },
    {
      question: "O PDF mantém a formatação da planilha?",
      answer:
        "Sim: formatos de número e data, células mescladas, preenchimentos, bordas, fontes em negrito, itálico e cor, alinhamento, quebra de texto, larguras de coluna, alturas de linha e imagens. As fontes são trocadas por outras parecidas e o texto pode ser selecionado e pesquisado.",
    },
    {
      question: "O que não aparece no PDF?",
      answer:
        "Gráficos, formas e formatação condicional não são desenhados; avisamos quando o arquivo tem algum. As fórmulas mostram o último resultado salvo no arquivo. Arquivos .xls antigos não abrem: salve antes como .xlsx no Excel ou no LibreOffice.",
    },
    {
      question: "Minha planilha é enviada para algum servidor?",
      answer: "Não. O PDF é montado no seu navegador e a planilha não sai do seu aparelho. Também não é preciso criar conta.",
    },
  ],
  en: [
    {
      question: "How do I convert Excel to PDF?",
      answer:
        "Open your .xlsx file, tick the sheets you want and pick the paper, orientation and scale. You see every page before using “Download PDF”. “Fit to width” keeps every column on the page; “One page per sheet” puts each sheet on a single page.",
    },
    {
      question: "Does the PDF keep my spreadsheet's formatting?",
      answer:
        "Yes: number and date formats, merged cells, fills, borders, bold, italic and colored fonts, alignment, wrapped text, column widths, row heights and images. Fonts are swapped for similar ones, and the text can be selected and searched.",
    },
    {
      question: "What doesn't show up in the PDF?",
      answer:
        "Charts, shapes and conditional formatting aren't drawn; you get a note when the file has any. Formulas show the last result saved in the file. Old .xls files don't open: save them as .xlsx in Excel or LibreOffice first.",
    },
    {
      question: "Is my file uploaded to a server?",
      answer: "No. The PDF is built in your browser and the spreadsheet never leaves your device. You don't need an account either.",
    },
  ],
};
