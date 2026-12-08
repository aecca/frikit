import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo paso un texto en Markdown con fórmulas a PDF?",
      answer:
        "Escribe o pega tu texto en el editor, o usa «Abrir archivo» para cargar un .md, .tex o .txt. Revisa la vista previa y pulsa «Imprimir / PDF»; en la ventana de impresión, elige guardar como PDF.",
    },
    {
      question: "¿Cómo escribo una fórmula dentro del texto o en su propia línea?",
      answer:
        "Dentro del texto usa $…$ o \\(…\\); para una fórmula en su propia línea, $$…$$ o \\[…\\]. Los botones de «Insertar» agregan fracciones, integrales, sumatorias, matrices, ecuaciones alineadas y tablas. Los montos como $5 o $10 quedan como texto.",
    },
    {
      question: "¿Puedo abrir un archivo .tex de LaTeX?",
      answer:
        "Sí, con «Abrir archivo». No se compila: se pasa a Markdown con sus fórmulas, títulos, listas y tablas, y lo demás queda como texto. Luego puedes descargarlo en .md o .html, o copiarlo con «Copiar HTML».",
    },
    {
      question: "¿Mi documento se sube a internet o se guarda?",
      answer:
        "No se sube: la vista previa y las fórmulas se generan en tu navegador. Tampoco se guarda: si recargas la página vuelve el ejemplo, así que descarga el .md para conservar tu texto.",
    },
  ],
  pt: [
    {
      question: "Como converto um texto em Markdown com fórmulas para PDF?",
      answer:
        "Escreva ou cole o texto no editor, ou use «Abrir arquivo» para carregar um .md, .tex ou .txt. Confira a prévia e clique em «Imprimir / PDF»; na janela de impressão, escolha salvar como PDF.",
    },
    {
      question: "Como escrevo uma fórmula no meio do texto ou em uma linha própria?",
      answer:
        "No meio do texto use $…$ ou \\(…\\); para uma fórmula em linha própria, $$…$$ ou \\[…\\]. Os botões de «Inserir» adicionam frações, integrais, somatórios, matrizes, equações alinhadas e tabelas. Valores como $5 ou $10 continuam como texto.",
    },
    {
      question: "Posso abrir um arquivo .tex do LaTeX?",
      answer:
        "Sim, com «Abrir arquivo». Ele não é compilado: vira Markdown com fórmulas, títulos, listas e tabelas, e o resto fica como texto. Depois você pode baixar em .md ou .html, ou copiar com «Copiar HTML».",
    },
    {
      question: "Meu documento é enviado para a internet ou fica salvo?",
      answer:
        "Não é enviado: a prévia e as fórmulas são geradas no seu navegador. Também não fica salvo: se você recarregar a página, o exemplo volta, então baixe o .md para guardar seu texto.",
    },
  ],
  en: [
    {
      question: "How do I turn Markdown with math formulas into a PDF?",
      answer:
        "Type or paste your text in the editor, or use “Open file” to load a .md, .tex or .txt file. Check the preview and press “Print / PDF”, then choose to save as PDF in the print dialog.",
    },
    {
      question: "How do I write a formula inside a sentence or on its own line?",
      answer:
        "Inside a sentence use $…$ or \\(…\\); for a formula on its own line, use $$…$$ or \\[…\\]. The “Insert” buttons add fractions, integrals, sums, matrices, aligned equations and tables. Amounts like $5 or $10 stay as plain text.",
    },
    {
      question: "Can I open a LaTeX .tex file?",
      answer:
        "Yes, with “Open file”. It isn't compiled: it becomes Markdown with its formulas, headings, lists and tables, and everything else stays as text. You can then download it as .md or .html, or use “Copy HTML”.",
    },
    {
      question: "Is my document uploaded or saved anywhere?",
      answer:
        "It isn't uploaded: the preview and the formulas are made in your browser. It isn't saved either: reloading the page brings back the sample, so download the .md to keep your text.",
    },
  ],
};
