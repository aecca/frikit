import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo comprimo un video para enviarlo por WhatsApp?",
      answer:
        "Abre el video, elige la «Calidad» y, si quieres, una «Resolución» menor. Antes de empezar ves cuánto quedará pesando. Usa «Comprimir», espera a que termine y guarda el video con «Descargar».",
    },
    {
      question: "¿Qué calidad y resolución me conviene elegir?",
      answer:
        "«Básica» es la que menos pesa, «Alta» se ve mejor y «Buena» queda en medio. Elegir una resolución menor, como 720p, también baja el peso. Si con lo que elegiste el video no bajaría de peso, te lo dice y no deja comprimir.",
    },
    {
      question: "¿En qué formato sale el video y hay un límite de tamaño?",
      answer:
        "Sale en MP4, con video H.264 y audio AAC. No hay un límite fijo de tamaño: depende de la memoria de tu equipo, y la página te avisa si el video puede ser pesado para él. Mientras comprime, ves cuánto falta y puedes cancelar.",
    },
    {
      question: "¿Mi video se sube a algún servidor?",
      answer:
        "No. El video se comprime en tu navegador y no sale de tu equipo, así que el tiempo que tarda depende de tu equipo y del largo del video. Si tu navegador no puede procesar videos, te avisa.",
    },
  ],
  pt: [
    {
      question: "Como comprimo um vídeo para enviar pelo WhatsApp?",
      answer:
        "Abra o vídeo, escolha a «Qualidade» e, se quiser, uma «Resolução» menor. Antes de começar, você vê com quanto ele vai ficar. Use «Comprimir», espere terminar e salve o vídeo com «Baixar».",
    },
    {
      question: "Qual qualidade e resolução devo escolher?",
      answer:
        "«Básica» deixa o vídeo menor, «Alta» tem a melhor imagem e «Boa» fica no meio. Escolher uma resolução menor, como 720p, também reduz o tamanho. Se a sua escolha não diminuir o vídeo, você vê um aviso e não dá para comprimir.",
    },
    {
      question: "Em que formato o vídeo sai e existe limite de tamanho?",
      answer:
        "Sai em MP4, com vídeo H.264 e áudio AAC. Não há um limite fixo de tamanho: depende da memória do seu aparelho, e a página avisa se o vídeo puder pesar demais para ele. Durante a compressão, você vê quanto falta e pode cancelar.",
    },
    {
      question: "Meu vídeo é enviado para algum servidor?",
      answer:
        "Não. O vídeo é comprimido no seu navegador e não sai do seu aparelho, então o tempo depende do seu aparelho e da duração do vídeo. Se o navegador não conseguir processar vídeos, você vê um aviso.",
    },
  ],
  en: [
    {
      question: "How do I compress a video to send it on WhatsApp?",
      answer:
        "Open the video, choose the “Quality” and, if you like, a lower “Resolution”. Before you start, you see how big it will be. Use “Compress”, wait for it to finish, and save the video with “Download”.",
    },
    {
      question: "Which quality and resolution should I choose?",
      answer:
        "“Basic” makes the smallest file, “High” looks best and “Good” sits in between. A lower resolution, such as 720p, also cuts the size. If your choice would not make the video smaller, you are told so and the button stays off.",
    },
    {
      question: "What format does the video come out in, and is there a size limit?",
      answer:
        "It comes out as MP4, with H.264 video and AAC audio. There is no fixed size limit: it depends on your device’s memory, and the page warns you if the video may be too heavy for it. While it works, you see the time left and can cancel.",
    },
    {
      question: "Is my video uploaded to a server?",
      answer:
        "No. The video is compressed in your browser and stays on your device, so the time it takes depends on your device and the video’s length. If your browser cannot process video, you get a notice.",
    },
  ],
};
