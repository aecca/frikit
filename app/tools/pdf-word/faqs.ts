import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo paso un PDF a Word?",
      answer:
        "Arrastra el PDF o usa «Elegir PDF o Word». Se convierte solo y ves una vista previa; usa «Descargar Word (.docx)» para guardarlo. Si eliges un Word (.docx), se convierte a PDF y lo bajas con «Descargar PDF».",
    },
    {
      question: "¿Se conserva el formato al convertir?",
      answer:
        "Al pasar a Word se conservan párrafos, tablas, listas, imágenes, encabezado y pie de página, con negritas, cursivas, colores y tamaños de letra. Al pasar a PDF, si una fuente no está disponible, se cambia por una parecida y te avisa.",
    },
    {
      question: "¿Puedo pasar a Word un PDF escaneado?",
      answer:
        "Sí. Si el texto viene como imagen, se lee con OCR en tu equipo; la primera vez se descarga un modelo de unos 24 MB. Revisa el resultado, porque puede tener errores. Con «Seguir sin leer el texto», esas páginas van al Word como imágenes.",
    },
    {
      question: "¿Mi documento se sube a algún servidor?",
      answer:
        "No. La conversión se hace en tu navegador y el archivo no sale de tu equipo. La primera vez se descarga un componente de unos 10 MB para leer y crear los documentos.",
    },
  ],
  pt: [
    {
      question: "Como converto PDF em Word?",
      answer:
        "Arraste o PDF ou use «Escolher PDF ou Word». A conversão começa sozinha e mostra uma prévia; use «Baixar Word (.docx)» para salvar. Se você escolher um Word (.docx), ele vira PDF e você baixa com «Baixar PDF».",
    },
    {
      question: "A formatação é mantida na conversão?",
      answer:
        "Ao converter para Word, ficam parágrafos, tabelas, listas, imagens, cabeçalho e rodapé, com negrito, itálico, cores e tamanhos de letra. Ao converter para PDF, uma fonte que não estiver disponível é trocada por outra parecida, com aviso.",
    },
    {
      question: "Dá para converter um PDF escaneado em Word?",
      answer:
        "Sim. Se o texto vem como imagem, ele é lido com OCR no seu aparelho; na primeira vez, é baixado um modelo de cerca de 24 MB. Revise o resultado, porque pode ter erros. Com «Continuar sem ler o texto», essas páginas vão para o Word como imagens.",
    },
    {
      question: "Meu documento é enviado para algum servidor?",
      answer:
        "Não. A conversão acontece no seu navegador e o arquivo não sai do seu aparelho. Na primeira vez, é baixado um componente de cerca de 10 MB para ler e criar os documentos.",
    },
  ],
  en: [
    {
      question: "How do I convert a PDF to Word?",
      answer:
        "Drop the PDF or use “Choose PDF or Word”. It converts on its own and shows a preview; use “Download Word (.docx)” to save it. If you pick a Word file (.docx), it becomes a PDF that you get with “Download PDF”.",
    },
    {
      question: "Does the conversion keep the formatting?",
      answer:
        "To Word, it keeps paragraphs, tables, lists, images, header and footer, with bold, italics, colors and font sizes. To PDF, a font that is not available is swapped for a similar one, and a notice tells you which.",
    },
    {
      question: "Can I convert a scanned PDF to Word?",
      answer:
        "Yes. If the text is an image, it is read with OCR on your device; the first time, a model of about 24 MB is downloaded. Check the result, since it may have mistakes. With “Continue without reading the text”, those pages go into Word as images.",
    },
    {
      question: "Is my document uploaded to a server?",
      answer:
        "No. The conversion runs in your browser and the file stays on your device. The first time, a component of about 10 MB is downloaded to read and create the documents.",
    },
  ],
};
