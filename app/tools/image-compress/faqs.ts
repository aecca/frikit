import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo reduzco el peso de una foto?",
      answer:
        "Arrastra o pega tus imágenes y se comprimen solas. En «Calidad» decides cuánto bajar: menos calidad, menos peso. Compara el antes y el después, y usa «Descargar», o «Descargar todo» para bajarlas en un ZIP.",
    },
    {
      question: "¿Puedo comprimir una imagen a 100 KB o menos?",
      answer:
        "Sí. En «Ajustar por», elige «Peso máximo» y escribe cuánto puede pesar cada imagen, en KB o MB. Primero baja la calidad y, si no alcanza, también achica las medidas. Si alguna no llega a ese peso, te avisa para que pruebes con uno mayor.",
    },
    {
      question: "¿Qué formatos acepta y en cuál se descarga?",
      answer:
        "Abre JPG, PNG, WebP, AVIF, GIF, BMP y HEIC. Con «Formato» en «Original», JPG, PNG, WebP y AVIF se quedan en su formato y el resto sale en JPG; también puedes pasarlas a JPG o WebP. Si una ya estaba bien comprimida, verás «Ya estaba optimizada».",
    },
    {
      question: "¿Mis fotos se suben a algún servidor?",
      answer:
        "No. Las imágenes se comprimen en tu navegador y no salen de tu equipo. Además, la imagen que descargas sale sin los datos ocultos de la foto, como la ubicación o el modelo de la cámara.",
    },
  ],
  pt: [
    {
      question: "Como diminuo o tamanho de uma foto?",
      answer:
        "Arraste ou cole suas imagens e elas são comprimidas na hora. Em «Qualidade», você decide quanto reduzir: menos qualidade, arquivo menor. Compare o antes e o depois e use «Baixar», ou «Baixar tudo» para levar todas em um ZIP.",
    },
    {
      question: "Posso comprimir uma imagem para 100 KB ou menos?",
      answer:
        "Sim. Em «Ajustar por», escolha «Tamanho máximo» e escreva quanto cada imagem pode ter, em KB ou MB. Primeiro a qualidade é reduzida e, se não bastar, as medidas também. Se alguma não chegar a esse tamanho, você vê um aviso para tentar um maior.",
    },
    {
      question: "Quais formatos ele aceita e em qual baixa?",
      answer:
        "Abre JPG, PNG, WebP, AVIF, GIF, BMP e HEIC. Com «Formato» em «Original», JPG, PNG, WebP e AVIF continuam no mesmo formato e os outros saem em JPG; você também pode convertê-las para JPG ou WebP. Se uma já estava bem comprimida, aparece «Já estava otimizada».",
    },
    {
      question: "Minhas fotos são enviadas para algum servidor?",
      answer:
        "Não. As imagens são comprimidas no seu navegador e não saem do seu aparelho. Além disso, a imagem baixada sai sem os dados ocultos da foto, como a localização ou o modelo da câmera.",
    },
  ],
  en: [
    {
      question: "How do I reduce the file size of a photo?",
      answer:
        "Drop or paste your images and they are compressed right away. “Quality” sets how much to shrink them: lower quality, smaller file. Compare before and after, then use “Download”, or “Download all” to get them in a ZIP.",
    },
    {
      question: "Can I compress an image to 100 KB or less?",
      answer:
        "Yes. Under “Adjust by”, choose “Max size” and type how big each image can be, in KB or MB. It lowers the quality first and, if that is not enough, the dimensions too. If an image cannot get that small, you are asked to try a bigger size.",
    },
    {
      question: "Which formats does it take, and which do I get back?",
      answer:
        "It opens JPG, PNG, WebP, AVIF, GIF, BMP and HEIC. With “Format” on “Original”, JPG, PNG, WebP and AVIF keep their format and the rest come out as JPG; you can also turn them into JPG or WebP. If one was already well compressed, you see “Already optimized”.",
    },
    {
      question: "Are my photos uploaded to a server?",
      answer:
        "No. The images are compressed in your browser and stay on your device. The image you download also comes without the photo’s hidden data, such as location or camera model.",
    },
  ],
};
