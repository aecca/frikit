import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo creo una firma de correo para Gmail u Outlook?",
      answer:
        "Llena «Información de la firma» y, en «Estilo y acento», elige «Barra», «Tarjeta» o «Compacta» y un color. Luego usa «Copiar firma lista (pegar en Gmail)» y pégala en el cuadro de firma de la configuración de tu correo.",
    },
    {
      question: "¿La firma funciona en Outlook y Apple Mail?",
      answer:
        "Está pensada para eso: es una tabla HTML con estilos en línea, con solo texto y enlaces, sin imágenes. Si tu programa pide el código en vez de pegar con formato, copia el «Código HTML con estilos en línea».",
    },
    {
      question: "¿Cómo armo un enlace con parámetros UTM?",
      answer:
        "En «Constructor de UTM», pon la URL y completa utm_source, utm_medium y utm_campaign; utm_content es opcional. Los atajos, como WhatsApp o Instagram, llenan la fuente y el medio. Cópialo con «Copiar enlace UTM».",
    },
    {
      question: "¿Se guardan los datos de mi firma?",
      answer:
        "Sí, pero solo en este navegador y sin cuenta: la firma que llenas se recuerda para la próxima vez y no se envía a ningún servidor. Puedes borrarla en «Tus datos en este navegador», en la página de créditos.",
    },
  ],
  pt: [
    {
      question: "Como crio uma assinatura de e-mail para Gmail ou Outlook?",
      answer:
        "Preencha «Dados da assinatura» e, em «Estilo e cor», escolha «Barra», «Cartão» ou «Compacto» e uma cor. Depois use «Copiar assinatura pronta (colar no Gmail)» e cole no campo de assinatura das configurações do seu e-mail.",
    },
    {
      question: "A assinatura funciona no Outlook e no Apple Mail?",
      answer:
        "Ela foi feita para isso: é uma tabela HTML com estilos inline, só com texto e links, sem imagens. Se o seu programa pedir o código em vez de colar com formatação, copie o «Código HTML com estilos inline».",
    },
    {
      question: "Como monto um link com parâmetros UTM?",
      answer:
        "Em «Construtor UTM», coloque a URL e preencha utm_source, utm_medium e utm_campaign; utm_content é opcional. Os atalhos, como WhatsApp ou Instagram, preenchem a origem e a mídia. Copie com «Copiar link UTM».",
    },
    {
      question: "Os dados da minha assinatura ficam salvos?",
      answer:
        "Sim, mas só neste navegador e sem conta: a assinatura que você preenche fica para a próxima vez e não é enviada a nenhum servidor. Você pode apagá-la em «Seus dados neste navegador», na página de créditos.",
    },
  ],
  en: [
    {
      question: "How do I make an email signature for Gmail or Outlook?",
      answer:
        "Fill in “Signature details” and, under “Layout & accent”, pick “Bar”, “Card” or “Compact” and a color. Then use “Copy rich signature (paste in Gmail)” and paste it into the signature box in your email settings.",
    },
    {
      question: "Does the signature work in Outlook and Apple Mail?",
      answer:
        "That's what it's made for: it's an HTML table with inline styles, with only text and links and no images. If your app asks for code instead of a formatted paste, copy the “Inline-styled HTML markup”.",
    },
    {
      question: "How do I build a link with UTM parameters?",
      answer:
        "In “UTM link builder”, enter the URL and fill in utm_source, utm_medium and utm_campaign; utm_content is optional. Shortcuts such as WhatsApp or Instagram fill in the source and medium. Copy it with “Copy UTM link”.",
    },
    {
      question: "Are my signature details saved?",
      answer:
        "Yes, but only in this browser and with no account: the signature you fill in is remembered for next time and isn't sent to any server. You can delete it under “Your data in this browser” on the credits page.",
    },
  ],
};
