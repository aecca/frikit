import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo agrego texto a un PDF?",
      answer:
        "Abre el PDF, elige «Texto» y toca la página donde va. Aparece «Nuevo texto»: cámbialo por el tuyo en el panel y ajusta el tamaño y el color. Al terminar, usa «Exportar PDF» para descargar el archivo editado.",
    },
    {
      question: "¿Puedo cambiar o borrar el texto que ya tiene el PDF?",
      answer:
        "El texto original no se puede editar. Puedes taparlo con un texto con «Fondo blanco», pero eso solo lo oculta a la vista. Para quitarlo de verdad, usa «Censurar»: el texto y las imágenes bajo los recuadros negros se borran del PDF.",
    },
    {
      question: "¿Puedo rellenar un formulario o firmar un PDF?",
      answer:
        "Sí. Si el PDF trae campos, aparecen en «Formulario» para que los completes, y con «Aplanar campos al exportar» los valores quedan fijos. Para firmar, elige una imagen de tu firma (PNG, JPG o WebP) en «Imagen / firma», o firma a mano con «Dibujar».",
    },
    {
      question: "¿Mi PDF se sube a algún servidor?",
      answer:
        "No. El PDF se abre y se edita en tu navegador. Para que no pierdas cambios, puede quedar una copia de recuperación solo en este navegador. «Censurar» necesita un componente de unos 10 MB, que se descarga la primera vez.",
    },
  ],
  pt: [
    {
      question: "Como adiciono texto em um PDF?",
      answer:
        "Abra o PDF, escolha «Texto» e toque na página onde ele vai. Aparece «Novo texto»: troque pelo seu no painel e ajuste o tamanho e a cor. No fim, use «Exportar PDF» para baixar o arquivo editado.",
    },
    {
      question: "Posso mudar ou apagar o texto que o PDF já tem?",
      answer:
        "O texto original não pode ser editado. Você pode cobri-lo com um texto com «Fundo branco», mas isso só o esconde na tela. Para removê-lo de verdade, use «Censurar»: o texto e as imagens sob as caixas pretas são apagados do PDF.",
    },
    {
      question: "Posso preencher um formulário ou assinar um PDF?",
      answer:
        "Sim. Se o PDF tem campos, eles aparecem em «Formulário» para você preencher, e com «Achatar campos ao exportar» os valores ficam fixos. Para assinar, escolha uma imagem da sua assinatura (PNG, JPG ou WebP) em «Imagem / assinatura» ou assine à mão com «Desenhar».",
    },
    {
      question: "Meu PDF é enviado para algum servidor?",
      answer:
        "Não. O PDF é aberto e editado no seu navegador. Para você não perder alterações, pode ficar uma cópia de recuperação só neste navegador. «Censurar» precisa de um componente de cerca de 10 MB, baixado na primeira vez.",
    },
  ],
  en: [
    {
      question: "How do I add text to a PDF?",
      answer:
        "Open the PDF, choose “Text” and tap the page where it goes. “New text” appears: replace it with yours in the panel and set the size and color. When you are done, use “Export PDF” to download the edited file.",
    },
    {
      question: "Can I change or delete the text that is already in the PDF?",
      answer:
        "The original text cannot be edited. You can cover it with a text set to “White background”, but that only hides it on screen. To really remove it, use “Redact”: text and images under the black boxes are deleted from the PDF.",
    },
    {
      question: "Can I fill in a form or sign a PDF?",
      answer:
        "Yes. If the PDF has fields, they show up under “Form” for you to fill in, and “Flatten fields on export” locks the values in place. To sign, pick an image of your signature (PNG, JPG or WebP) with “Image / signature”, or sign by hand with “Draw”.",
    },
    {
      question: "Is my PDF uploaded to a server?",
      answer:
        "No. The PDF is opened and edited in your browser. So you do not lose changes, a recovery copy may be kept in this browser only. “Redact” needs a component of about 10 MB, which is downloaded the first time.",
    },
  ],
};
