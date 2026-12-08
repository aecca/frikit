import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo quito el fondo de una foto?",
      answer:
        "Elige o arrastra la foto y el fondo se borra solo. En «Fondo» elige «Transparente», «Blanco» o «Color», compara el antes y el después, y usa «Descargar». Si pones varias fotos, «Descargar todo» las baja juntas en un ZIP.",
    },
    {
      question: "¿En qué formato se descarga la imagen sin fondo?",
      answer:
        "Con «Transparente» sale en PNG con fondo transparente. Con «Blanco» o «Color» sale en JPG con ese fondo, por ejemplo para fotos de producto.",
    },
    {
      question: "¿Funciona con cualquier foto y de cualquier tamaño?",
      answer:
        "Está pensado para fotos de personas y de productos. Si un lado de la imagen pasa de 4096 px, se reduce a esa medida y la verás marcada como «reducida».",
    },
    {
      question: "¿Mis fotos se suben a algún servidor?",
      answer:
        "No. El fondo se quita en tu navegador con un modelo que se descarga la primera vez: entre 56 y 70 MB, según tu equipo. Después funciona sin conexión y tus fotos no salen de tu equipo.",
    },
  ],
  pt: [
    {
      question: "Como removo o fundo de uma foto?",
      answer:
        "Escolha ou arraste a foto e o fundo é apagado na hora. Em «Fundo», escolha «Transparente», «Branco» ou «Cor», compare o antes e o depois e use «Baixar». Se você puser várias fotos, «Baixar tudo» baixa todas em um ZIP.",
    },
    {
      question: "Em que formato a imagem sem fundo é baixada?",
      answer:
        "Com «Transparente», sai em PNG com fundo transparente. Com «Branco» ou «Cor», sai em JPG com esse fundo, por exemplo para fotos de produto.",
    },
    {
      question: "Funciona com qualquer foto e qualquer tamanho?",
      answer:
        "Ele foi feito para fotos de pessoas e de produtos. Se um lado da imagem passar de 4096 px, ela é reduzida a essa medida e aparece marcada como «reduzida».",
    },
    {
      question: "Minhas fotos são enviadas para algum servidor?",
      answer:
        "Não. O fundo é removido no seu navegador com um modelo baixado na primeira vez: entre 56 e 70 MB, conforme o aparelho. Depois funciona sem conexão, e suas fotos não saem do seu aparelho.",
    },
  ],
  en: [
    {
      question: "How do I remove the background from a photo?",
      answer:
        "Choose or drop the photo and the background is removed right away. Under “Background”, pick “Transparent”, “White” or “Color”, compare before and after, and use “Download”. With several photos, “Download all” gets them in one ZIP.",
    },
    {
      question: "What format is the image without a background saved in?",
      answer:
        "With “Transparent”, it is saved as a PNG with a transparent background. With “White” or “Color”, it is saved as a JPG with that background, for example for product photos.",
    },
    {
      question: "Does it work with any photo, at any size?",
      answer:
        "It is made for photos of people and products. If one side of the image is over 4096 px, it is scaled down to that size and marked “downsized”.",
    },
    {
      question: "Are my photos uploaded to a server?",
      answer:
        "No. The background is removed in your browser with a model that is downloaded the first time: between 56 and 70 MB, depending on your device. After that it works offline, and your photos stay on your device.",
    },
  ],
};
