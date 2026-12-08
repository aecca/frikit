import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo cambio el tamaño de una imagen en píxeles?",
      answer:
        "Abre la imagen y elige «Por medidas». Escribe el «Ancho» o el «Alto»: con «Mantener proporción» marcado, el otro lado se calcula solo. También puedes usar «Por porcentaje». Al final, «Descargar», o «Descargar todo» para bajar varias en un ZIP.",
    },
    {
      question: "¿Puedo poner un ancho y un alto exactos?",
      answer:
        "Sí. Desmarca «Mantener proporción» y escribe los dos valores: la imagen sale con esa medida exacta, aunque se estire si la proporción no coincide. Lo máximo son 8000 px por lado. JPG, PNG, WebP y AVIF se quedan en su formato; el resto sale en JPG.",
    },
    {
      question: "¿Puedo agrandar una imagen?",
      answer:
        "Sí, con «Por medidas» y un tamaño mayor que el original; «Por porcentaje» solo achica. Al agrandar, te avisa que la imagen puede perder nitidez.",
    },
    {
      question: "¿Mis imágenes se suben a algún servidor?",
      answer:
        "No. El tamaño se cambia en tu navegador y las imágenes no salen de tu equipo. La imagen nueva sale sin los datos ocultos de la foto, como la ubicación.",
    },
  ],
  pt: [
    {
      question: "Como mudo o tamanho de uma imagem em pixels?",
      answer:
        "Abra a imagem e escolha «Por medidas». Digite a «Largura» ou a «Altura»: com «Manter proporção» marcado, o outro lado é calculado sozinho. Você também pode usar «Por porcentagem». No fim, «Baixar», ou «Baixar tudo» para levar várias em um ZIP.",
    },
    {
      question: "Posso definir largura e altura exatas?",
      answer:
        "Sim. Desmarque «Manter proporção» e digite os dois valores: a imagem sai com essa medida exata, mesmo que fique esticada se a proporção não bater. O máximo é 8000 px por lado. JPG, PNG, WebP e AVIF mantêm o formato; os outros saem em JPG.",
    },
    {
      question: "Posso aumentar uma imagem?",
      answer:
        "Sim, com «Por medidas» e um tamanho maior que o original; «Por porcentagem» só diminui. Ao aumentar, a ferramenta avisa que a imagem pode perder nitidez.",
    },
    {
      question: "Minhas imagens são enviadas para algum servidor?",
      answer:
        "Não. O tamanho é alterado no seu navegador e as imagens não saem do seu aparelho. A imagem nova sai sem os dados ocultos da foto, como a localização.",
    },
  ],
  en: [
    {
      question: "How do I resize an image in pixels?",
      answer:
        "Open the image and choose “By dimensions”. Type the “Width” or the “Height”: with “Keep aspect ratio” checked, the other side is worked out for you. You can also use “By percentage”. Then use “Download”, or “Download all” to get several in a ZIP.",
    },
    {
      question: "Can I set an exact width and height?",
      answer:
        "Yes. Uncheck “Keep aspect ratio” and type both values: the image comes out at that exact size, even if it stretches when the proportions differ. The maximum is 8000 px per side. JPG, PNG, WebP and AVIF keep their format; others become JPG.",
    },
    {
      question: "Can I make an image bigger?",
      answer:
        "Yes, with “By dimensions” and a size larger than the original; “By percentage” only shrinks. When enlarging, the tool warns you that the image may lose sharpness.",
    },
    {
      question: "Are my images uploaded to a server?",
      answer:
        "No. The resizing happens in your browser and the images stay on your device. The new image comes out without the photo’s hidden data, such as location.",
    },
  ],
};
