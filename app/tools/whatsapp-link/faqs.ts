import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo creo un enlace de WhatsApp con mensaje?",
      answer:
        "Elige el «País», escribe tu «Número de WhatsApp» y, si quieres, un «Mensaje precargado». El enlace aparece abajo: cópialo con «Copiar enlace» o ábrelo con «Probar enlace». También tienes su código QR en PNG o SVG.",
    },
    {
      question: "¿Cómo escribo el número para que el enlace funcione?",
      answer:
        "Elige el país y escribe el número; el código del país se agrega solo. Si lo empiezas con «+», se usa tal cual. Los espacios y guiones no importan, y debe quedar entre 7 y 15 dígitos contando el código.",
    },
    {
      question: "¿El enlace o el QR de WhatsApp vencen?",
      answer:
        "No. Es un enlace directo de wa.me con tu número y tu mensaje, sin acortadores ni pasos por frikit, así que no vence ni cuenta clics. El QR lleva ese mismo enlace.",
    },
    {
      question: "¿Mi número se guarda o se envía a algún servidor?",
      answer:
        "No. El enlace y el QR se arman en tu navegador, y tu número no se guarda. Solo sale de tu equipo cuando compartes el enlace o lo abres con «Probar enlace».",
    },
  ],
  pt: [
    {
      question: "Como crio um link do WhatsApp com mensagem?",
      answer:
        "Escolha o «País», digite seu «Número do WhatsApp» e, se quiser, uma «Mensagem pronta». O link aparece logo abaixo: copie com «Copiar link» ou abra com «Testar link». Você também tem o QR Code em PNG ou SVG.",
    },
    {
      question: "Como digito o número para o link funcionar?",
      answer:
        "Escolha o país e digite o número; o código do país entra sozinho. Se começar com «+», ele é usado como está. Espaços e traços não importam, e o total deve ficar entre 7 e 15 dígitos, contando o código.",
    },
    {
      question: "O link ou o QR do WhatsApp expiram?",
      answer:
        "Não. É um link direto do wa.me com seu número e sua mensagem, sem encurtadores nem passagem pelo frikit, então não expira nem conta cliques. O QR Code leva esse mesmo link.",
    },
    {
      question: "Meu número fica salvo ou é enviado para algum servidor?",
      answer:
        "Não. O link e o QR Code são montados no seu navegador, e seu número não fica salvo. Ele só sai do seu aparelho quando você compartilha o link ou o abre com «Testar link».",
    },
  ],
  en: [
    {
      question: "How do I make a WhatsApp link with a message?",
      answer:
        "Pick the “Country”, type your “WhatsApp number” and, if you like, a “Pre-filled message”. The link shows up right below: copy it with “Copy link” or open it with “Test link”. Its QR code is there too, as PNG or SVG.",
    },
    {
      question: "How should I type the number so the link works?",
      answer:
        "Pick the country and type the number; the country code is added for you. If you start with “+”, it's used as is. Spaces and dashes don't matter, and it must end up with 7 to 15 digits, country code included.",
    },
    {
      question: "Do the WhatsApp link and QR code expire?",
      answer:
        "No. It's a direct wa.me link with your number and message, with no shortener and no stop at frikit, so it doesn't expire or count clicks. The QR code holds that same link.",
    },
    {
      question: "Is my number saved or sent to a server?",
      answer:
        "No. The link and QR code are made in your browser, and your number isn't saved. It only leaves your device when you share the link or open it with “Test link”.",
    },
  ],
};
