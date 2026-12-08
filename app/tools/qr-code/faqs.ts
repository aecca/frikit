import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo creo un código QR?",
      answer:
        "Elige «Enlace o texto», «Wifi» o «WhatsApp» y completa los datos. El código aparece mientras escribes. Cambia el «Color» y el «Fondo» si quieres, y descárgalo con «Descargar PNG» o con el botón «SVG».",
    },
    {
      question: "¿El código QR vence o cuenta los escaneos?",
      answer:
        "No vence. El enlace o el texto va dentro del propio código, sin pasar por otra dirección, así que tampoco registra quién lo escanea. Un QR con un enlace abre esa página mientras siga publicada.",
    },
    {
      question: "¿Qué formato me conviene para imprimir el QR?",
      answer:
        "El SVG: es un archivo vectorial que se agranda sin perder nitidez. «Descargar PNG» da una imagen de al menos 1024 píxeles por lado, que sirve para pantallas y documentos.",
    },
    {
      question: "¿Lo que pongo en el QR se envía a algún servidor?",
      answer:
        "No. El código se arma en tu navegador, así que el enlace, la contraseña del wifi o el número no salen de tu equipo. Con la página abierta, sigue funcionando aunque te quedes sin internet.",
    },
  ],
  pt: [
    {
      question: "Como crio um QR Code?",
      answer:
        "Escolha «Link ou texto», «Wi-Fi» ou «WhatsApp» e preencha os dados. O código aparece enquanto você digita. Mude a «Cor» e o «Fundo» se quiser e baixe com «Baixar PNG» ou com o botão «SVG».",
    },
    {
      question: "O QR Code expira ou conta as leituras?",
      answer:
        "Não expira. O link ou o texto fica dentro do próprio código, sem passar por outro endereço, então ele também não registra quem o lê. Um QR Code com link abre essa página enquanto ela estiver no ar.",
    },
    {
      question: "Qual formato é melhor para imprimir o QR Code?",
      answer:
        "O SVG: é um arquivo vetorial que pode ser ampliado sem perder nitidez. «Baixar PNG» gera uma imagem de pelo menos 1024 pixels de lado, boa para telas e documentos.",
    },
    {
      question: "O que coloco no QR Code é enviado para algum servidor?",
      answer:
        "Não. O código é montado no seu navegador, então o link, a senha do Wi-Fi ou o número não saem do seu aparelho. Com a página aberta, ele continua funcionando mesmo sem internet.",
    },
  ],
  en: [
    {
      question: "How do I make a QR code?",
      answer:
        "Pick “Link or text”, “Wi-Fi” or “WhatsApp” and fill in the details. The code appears as you type. Change the “Color” and “Background” if you like, then use “Download PNG” or the “SVG” button.",
    },
    {
      question: "Does the QR code expire or track scans?",
      answer:
        "It doesn't expire. The link or text is stored in the code itself, with no redirect in between, so it doesn't record who scans it either. A link QR code opens that page for as long as the page is online.",
    },
    {
      question: "Which format should I use to print the QR code?",
      answer:
        "SVG: it's a vector file that scales up without losing sharpness. “Download PNG” gives you an image at least 1024 pixels on each side, fine for screens and documents.",
    },
    {
      question: "Is what I put in the QR code sent to a server?",
      answer:
        "No. The code is made in your browser, so the link, Wi-Fi password or number never leave your device. Once the page is open, it keeps working even if you lose your connection.",
    },
  ],
};
