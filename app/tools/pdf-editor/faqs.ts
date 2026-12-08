import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo agrego texto a un PDF?",
      answer:
        "Abre el PDF, elige «Texto», toca la página donde va y escribe ahí mismo. En el panel eliges la fuente, el tamaño, el color y la alineación. Para cambiar un texto que agregaste, tócalo dos veces. Al terminar, usa «Exportar PDF» para descargar el archivo editado.",
    },
    {
      question: "¿Puedo cambiar o borrar el texto que ya tiene el PDF?",
      answer:
        "Sí. Elige «Editar texto» y toca una línea del PDF para cambiarla ahí mismo, con la fuente más parecida entre Helvetica, Times y Courier. Al exportar, el texto original de esa línea se borra del PDF y queda el nuevo. Si la página es escaneada, pásala antes por OCR. Para borrar zonas enteras, usa «Censurar».",
    },
    {
      question: "¿Puedo rellenar un formulario o firmar un PDF?",
      answer:
        "Sí. Si el PDF trae campos, aparecen en «Formulario», y con «Aplanar campos al exportar» los valores quedan fijos. Si no los trae, escribe con «Texto» y usa «Marcas» para poner ✓, ✗, ● o la fecha de hoy. Para firmar, elige «Firma»: dibuja tu firma o usa una foto, y toca la página donde va.",
    },
    {
      question: "¿Mi PDF se sube a algún servidor?",
      answer:
        "No. El PDF se abre y se edita en tu navegador. Para que no pierdas cambios, puede quedar una copia de recuperación solo en este navegador. «Editar texto» y «Censurar» necesitan un componente de unos 10 MB, que se descarga la primera vez.",
    },
  ],
  pt: [
    {
      question: "Como adiciono texto em um PDF?",
      answer:
        "Abra o PDF, escolha «Texto», toque na página onde ele vai e escreva ali mesmo. No painel você escolhe a fonte, o tamanho, a cor e o alinhamento. Para mudar um texto que você adicionou, toque nele duas vezes. No fim, use «Exportar PDF» para baixar o arquivo editado.",
    },
    {
      question: "Posso mudar ou apagar o texto que o PDF já tem?",
      answer:
        "Sim. Escolha «Editar texto» e toque em uma linha do PDF para mudá-la ali mesmo, com a fonte mais parecida entre Helvetica, Times e Courier. Ao exportar, o texto original dessa linha é apagado do PDF e fica o novo. Se a página for escaneada, passe-a antes pelo OCR. Para apagar áreas inteiras, use «Censurar».",
    },
    {
      question: "Posso preencher um formulário ou assinar um PDF?",
      answer:
        "Sim. Se o PDF tem campos, eles aparecem em «Formulário», e com «Achatar campos ao exportar» os valores ficam fixos. Se não tem, escreva com «Texto» e use «Marcas» para pôr ✓, ✗, ● ou a data de hoje. Para assinar, escolha «Assinatura»: desenhe sua assinatura ou use uma foto, e toque na página onde ela vai.",
    },
    {
      question: "Meu PDF é enviado para algum servidor?",
      answer:
        "Não. O PDF é aberto e editado no seu navegador. Para você não perder alterações, pode ficar uma cópia de recuperação só neste navegador. «Editar texto» e «Censurar» precisam de um componente de cerca de 10 MB, baixado na primeira vez.",
    },
  ],
  en: [
    {
      question: "How do I add text to a PDF?",
      answer:
        "Open the PDF, choose “Text”, tap the page where it goes and type right there. In the panel you pick the font, size, color and alignment. To change text you added, tap it twice. When you are done, use “Export PDF” to download the edited file.",
    },
    {
      question: "Can I change or delete the text that is already in the PDF?",
      answer:
        "Yes. Choose “Edit text” and tap a line in the PDF to change it right there, in the closest of Helvetica, Times and Courier. On export, that line’s original text is deleted from the PDF and the new text takes its place. If the page is scanned, run it through OCR first. To remove whole areas, use “Redact”.",
    },
    {
      question: "Can I fill in a form or sign a PDF?",
      answer:
        "Yes. If the PDF has fields, they show up under “Form”, and “Flatten fields on export” locks the values in place. If it has none, type with “Text” and use “Marks” to add ✓, ✗, ● or today’s date. To sign, choose “Sign”: draw your signature or use a photo, then tap the page where it goes.",
    },
    {
      question: "Is my PDF uploaded to a server?",
      answer:
        "No. The PDF is opened and edited in your browser. So you do not lose changes, a recovery copy may be kept in this browser only. “Edit text” and “Redact” need a component of about 10 MB, which is downloaded the first time.",
    },
  ],
};
