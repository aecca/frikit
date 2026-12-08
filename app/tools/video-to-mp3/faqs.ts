import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo saco el audio de un video en MP3?",
      answer:
        "Arrastra uno o varios videos y el audio se extrae solo, en MP3. Si quieres, cambia el «Formato» o la «Calidad». Después usa «Descargar», o «Descargar todo» para bajar todos los audios en un ZIP.",
    },
    {
      question: "¿Con qué calidad sale el MP3?",
      answer:
        "Por defecto sale en «Alta», que son 192 kbps. «Normal» son 128 kbps y «Máxima», 320 kbps (256 kbps en M4A). Si el audio del video es mono, se usa la mitad.",
    },
    {
      question: "¿Puedo sacar el audio en M4A o WAV?",
      answer:
        "Sí. En «Formato» elige M4A o WAV. WAV guarda el audio sin comprimir y pesa más. Con M4A, si el audio del video ya está en AAC y no supera la calidad elegida, se copia tal cual y verás «Copiado sin perder calidad».",
    },
    {
      question: "¿Mis videos se suben a algún servidor?",
      answer:
        "No. El audio se extrae en tu navegador y los videos no salen de tu equipo. Si un video no tiene audio o tu navegador no puede leer su formato, te lo indica en ese archivo.",
    },
  ],
  pt: [
    {
      question: "Como extraio o áudio de um vídeo em MP3?",
      answer:
        "Arraste um ou mais vídeos e o áudio é extraído na hora, em MP3. Se quiser, mude o «Formato» ou a «Qualidade». Depois use «Baixar», ou «Baixar tudo» para levar todos os áudios em um ZIP.",
    },
    {
      question: "Com que qualidade o MP3 sai?",
      answer:
        "Por padrão, sai em «Alta», que são 192 kbps. «Normal» são 128 kbps e «Máxima», 320 kbps (256 kbps em M4A). Se o áudio do vídeo for mono, é usada a metade.",
    },
    {
      question: "Posso extrair o áudio em M4A ou WAV?",
      answer:
        "Sim. Em «Formato», escolha M4A ou WAV. O WAV guarda o áudio sem compressão e fica maior. Com M4A, se o áudio do vídeo já está em AAC e não passa da qualidade escolhida, ele é copiado como está e aparece «Copiado sem perder qualidade».",
    },
    {
      question: "Meus vídeos são enviados para algum servidor?",
      answer:
        "Não. O áudio é extraído no seu navegador e os vídeos não saem do seu aparelho. Se um vídeo não tiver áudio ou o navegador não conseguir ler o formato, você vê um aviso nesse arquivo.",
    },
  ],
  en: [
    {
      question: "How do I extract the audio from a video as MP3?",
      answer:
        "Drop one or more videos and the audio is extracted right away, as MP3. Change the “Format” or “Quality” if you like. Then use “Download”, or “Download all” to get every audio file in a ZIP.",
    },
    {
      question: "What quality is the MP3?",
      answer:
        "By default it is “High”, which is 192 kbps. “Normal” is 128 kbps and “Maximum” is 320 kbps (256 kbps for M4A). If the video’s audio is mono, half of that is used.",
    },
    {
      question: "Can I get the audio as M4A or WAV?",
      answer:
        "Yes. Under “Format”, choose M4A or WAV. WAV keeps the audio uncompressed and is bigger. With M4A, if the video’s audio is already AAC and not above the chosen quality, it is copied as is and you see “Copied with no quality loss”.",
    },
    {
      question: "Are my videos uploaded to a server?",
      answer:
        "No. The audio is extracted in your browser and the videos stay on your device. If a video has no audio, or your browser cannot read its format, you see a notice on that file.",
    },
  ],
};
