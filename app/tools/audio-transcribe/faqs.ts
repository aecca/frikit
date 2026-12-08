import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo paso un audio a texto?",
      answer:
        "Arrastra el audio o el video y la transcripción empieza sola: el texto aparece mientras avanza. Puedes detenerla con «Cancelar» y seguir con «Continuar». Al terminar, usa «Copiar» o descárgala en TXT, SRT o VTT.",
    },
    {
      question: "¿En qué idiomas transcribe?",
      answer:
        "En «Idioma del audio» eliges Español, Português o English; por defecto se usa el idioma de esta página. Con «Detectar automáticamente», reconoce el idioma solo y te muestra cuál detectó. Si cambias el idioma, la transcripción empieza de nuevo.",
    },
    {
      question: "¿Puedo corregir el texto o los subtítulos?",
      answer:
        "Sí. En «Subtítulos SRT/VTT» corriges palabras, mueves los tiempos con «Ajustar tiempos» y quitas las partes que sobran antes de descargar. Si abriste un video, «Video con subtítulos (MP4)» te da el video con los subtítulos puestos.",
    },
    {
      question: "¿Mis audios se suben a algún servidor?",
      answer:
        "No. La transcripción se hace en tu navegador con un modelo de unos 90 MB que se descarga la primera vez. Después funciona sin conexión y tus audios no salen de tu equipo.",
    },
  ],
  pt: [
    {
      question: "Como transformo um áudio em texto?",
      answer:
        "Arraste o áudio ou o vídeo e a transcrição começa sozinha: o texto aparece enquanto avança. Você pode parar com «Cancelar» e seguir com «Continuar». No fim, use «Copiar» ou baixe em TXT, SRT ou VTT.",
    },
    {
      question: "Em quais idiomas ele transcreve?",
      answer:
        "Em «Idioma do áudio», você escolhe Español, Português ou English; por padrão, vale o idioma desta página. Com «Detectar automaticamente», ele reconhece o idioma sozinho e mostra qual detectou. Se você mudar o idioma, a transcrição recomeça.",
    },
    {
      question: "Posso corrigir o texto ou as legendas?",
      answer:
        "Sim. Em «Legendas SRT/VTT», você corrige palavras, ajusta os tempos com «Ajustar tempos» e tira os trechos que sobram antes de baixar. Se abriu um vídeo, «Vídeo com legendas (MP4)» gera o vídeo com as legendas gravadas.",
    },
    {
      question: "Meus áudios são enviados para algum servidor?",
      answer:
        "Não. A transcrição acontece no seu navegador, com um modelo de cerca de 90 MB baixado na primeira vez. Depois funciona sem conexão, e seus áudios não saem do seu aparelho.",
    },
  ],
  en: [
    {
      question: "How do I turn audio into text?",
      answer:
        "Drop the audio or video and transcription starts on its own: the text appears as it goes. You can stop with “Cancel” and pick up again with “Continue”. When it is done, use “Copy” or download it as TXT, SRT or VTT.",
    },
    {
      question: "Which languages does it transcribe?",
      answer:
        "Under “Audio language”, choose Español, Português or English; by default it uses the language of this page. With “Detect automatically”, it works out the language and shows which one it found. If you change the language, the transcription starts over.",
    },
    {
      question: "Can I fix the text or the subtitles?",
      answer:
        "Yes. In “SRT/VTT Subtitles”, you can fix words, move the timing with “Shift timing” and remove parts you do not need before downloading. If you opened a video, “Video with subtitles (MP4)” gives you the video with the subtitles burned in.",
    },
    {
      question: "Is my audio uploaded to a server?",
      answer:
        "No. Transcription runs in your browser with a model of about 90 MB that is downloaded the first time. After that it works offline, and your audio stays on your device.",
    },
  ],
};
