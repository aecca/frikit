import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo saco el texto de una foto o una captura de pantalla?",
      answer:
        "Arrastra la imagen, pégala o pulsa «Elegir archivo». El texto aparece en el panel y puedes corregirlo, copiarlo con «Copiar» o guardarlo con «Descargar .txt». Si la imagen está de lado, usa «Girar» y se vuelve a leer.",
    },
    {
      question: "¿Qué idiomas y formatos de imagen reconoce?",
      answer:
        "Lee el alfabeto latino, con tildes, ñ y ç, así que sirve para español, portugués e inglés; no lee otros alfabetos, como el cirílico. Abre JPG, PNG, WebP, GIF, BMP, AVIF y HEIC, el formato de las fotos del iPhone.",
    },
    {
      question: "¿El texto sale ordenado, con sus párrafos y columnas?",
      answer:
        "Une las líneas que se cortan, junta las palabras partidas con guion y separa los párrafos con una línea en blanco. Las columnas se leen una después de otra y, en los recibos, cada producto queda en la línea de su precio. Revisa el resultado antes de usarlo.",
    },
    {
      question: "¿Mi imagen se sube a algún servidor?",
      answer:
        "No. La imagen se lee en tu navegador y no sale de tu equipo. La primera vez se descarga el modelo de lectura, de unos 24 MB, y queda guardado; después funciona sin conexión.",
    },
  ],
  pt: [
    {
      question: "Como extraio o texto de uma foto ou captura de tela?",
      answer:
        "Arraste a imagem, cole ou clique em «Escolher arquivo». O texto aparece no painel e você pode corrigir, copiar com «Copiar» ou salvar com «Baixar .txt». Se a imagem estiver de lado, use «Girar» e ela é lida de novo.",
    },
    {
      question: "Quais idiomas e formatos de imagem ele reconhece?",
      answer:
        "Lê o alfabeto latino, com acentos, ç e ñ, então serve para português, espanhol e inglês; não lê outros alfabetos, como o cirílico. Abre JPG, PNG, WebP, GIF, BMP, AVIF e HEIC, o formato das fotos do iPhone.",
    },
    {
      question: "O texto sai em ordem, com os parágrafos e as colunas?",
      answer:
        "Ele junta as linhas quebradas, une as palavras separadas por hífen e separa os parágrafos com uma linha em branco. As colunas são lidas uma depois da outra e, em cupons e recibos, cada item fica na linha do seu preço. Confira o resultado antes de usar.",
    },
    {
      question: "Minha imagem é enviada para algum servidor?",
      answer:
        "Não. A imagem é lida no seu navegador e não sai do seu aparelho. Na primeira vez, o modelo de leitura é baixado, com cerca de 24 MB, e fica salvo; depois funciona sem conexão.",
    },
  ],
  en: [
    {
      question: "How do I get the text out of a photo or screenshot?",
      answer:
        "Drop the image, paste it or press “Choose a file”. The text appears in the panel, where you can fix it, “Copy” it or save it with “Download .txt”. If the image is sideways, use “Rotate” and it's read again.",
    },
    {
      question: "Which languages and image formats does it read?",
      answer:
        "It reads the Latin alphabet, including accents, ñ and ç, so it works for English, Spanish and Portuguese; it doesn't read other alphabets such as Cyrillic. It opens JPG, PNG, WebP, GIF, BMP, AVIF and HEIC, the iPhone photo format.",
    },
    {
      question: "Does the text come out in order, with paragraphs and columns?",
      answer:
        "It joins wrapped lines, rejoins words split by a hyphen and separates paragraphs with a blank line. Columns are read one after the other, and on receipts each item stays on the line with its price. Check the result before you use it.",
    },
    {
      question: "Is my image uploaded to a server?",
      answer:
        "No. The image is read in your browser and never leaves your device. The first time, the reading model downloads, about 24 MB, and stays saved; after that it works offline.",
    },
  ],
};
