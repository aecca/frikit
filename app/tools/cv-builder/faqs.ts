import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo hago mi CV en PDF?",
      answer:
        "Completa «Datos personales», «Experiencia laboral», «Educación» y «Habilidades e idiomas», y elige el estilo «Clásico», «Moderno» o «Ejecutivo». La vista previa muestra el PDF tal como se descarga. Luego usa «Descargar CV en PDF».",
    },
    {
      question: "¿El CV es compatible con los filtros ATS?",
      answer:
        "Está hecho para eso: el PDF tiene texto real, que se puede seleccionar y copiar, en una sola columna y con títulos de sección comunes. No lleva foto ni tablas.",
    },
    {
      question: "¿Es gratis y sin marca de agua?",
      answer:
        "Sí. Descargar el PDF no pide cuenta ni pago, y no lleva marca de agua ni publicidad: solo tu información. Puedes descargarlo las veces que quieras.",
    },
    {
      question: "¿Dónde se guarda mi CV?",
      answer:
        "Solo en este navegador, sin cuenta: lo que escribes sigue ahí cuando vuelves, y el PDF se arma en tu equipo sin enviarse a ningún servidor. Para borrarlo, usa «Empezar de nuevo» o «Tus datos en este navegador», en la página de créditos.",
    },
  ],
  pt: [
    {
      question: "Como faço meu currículo em PDF?",
      answer:
        "Preencha «Dados pessoais», «Experiência», «Formação» e «Habilidades e idiomas» e escolha o estilo «Clássico», «Moderno» ou «Executivo». A prévia mostra o PDF exatamente como ele será baixado. Depois, use «Baixar currículo em PDF».",
    },
    {
      question: "O currículo é compatível com sistemas ATS?",
      answer:
        "Ele foi feito para isso: o PDF tem texto de verdade, que dá para selecionar e copiar, em uma coluna só e com títulos de seção comuns. Não leva foto nem tabelas.",
    },
    {
      question: "É grátis e sem marca d'água?",
      answer:
        "Sim. Baixar o PDF não pede conta nem pagamento, e ele não leva marca d'água nem propaganda: só as suas informações. Você pode baixar quantas vezes quiser.",
    },
    {
      question: "Onde fica salvo meu currículo?",
      answer:
        "Só neste navegador, sem conta: o que você escreve continua aqui quando você volta, e o PDF é montado no seu aparelho, sem ir para nenhum servidor. Para apagar, use «Começar de novo» ou «Seus dados neste navegador», na página de créditos.",
    },
  ],
  en: [
    {
      question: "How do I make my resume as a PDF?",
      answer:
        "Fill in “Personal details”, “Work experience”, “Education” and “Skills and languages”, then pick the “Classic”, “Modern” or “Executive” style. The preview shows the PDF exactly as it downloads. Then use “Download resume PDF”.",
    },
    {
      question: "Is the resume ATS-friendly?",
      answer:
        "That's what it's built for: the PDF has real text you can select and copy, in a single column with standard section headings. It has no photo and no tables.",
    },
    {
      question: "Is it free and without a watermark?",
      answer:
        "Yes. Downloading the PDF needs no account or payment, and it has no watermark or ads, just your details. You can download it as many times as you like.",
    },
    {
      question: "Where is my resume saved?",
      answer:
        "Only in this browser, with no account: what you type is still here when you come back, and the PDF is built on your device without going to any server. To delete it, use “Start over” or “Your data in this browser” on the credits page.",
    },
  ],
};
