import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo hago un diagrama con Mermaid?",
      answer:
        "Elige un ejemplo en «Plantillas» o escribe tu código Mermaid: el diagrama se dibuja mientras escribes. Si hay un error, te dice la línea y puedes usar «Ir a la línea». Luego elige PNG o SVG y usa «Descargar PNG» o «Descargar SVG».",
    },
    {
      question: "¿Qué tipos de diagrama puedo hacer?",
      answer:
        "Diagramas de flujo, secuencia, clases, estados, entidad-relación y Gantt, además de mapas mentales, líneas de tiempo, organigramas y más; «Plantillas» trae un ejemplo para empezar. Si pegas tablas SQL con CREATE TABLE, se dibuja su diagrama entidad-relación.",
    },
    {
      question: "¿En qué formatos puedo descargar el diagrama?",
      answer:
        "En PNG, en tamaño 1×, 2× o 4×, o en SVG. Puedes elegir los colores «Claro», «Oscuro», «Papel» o «Azul», y un «Fondo transparente». También puedes copiar la imagen, el SVG o el código en un bloque para Markdown.",
    },
    {
      question: "¿Mi diagrama se guarda o se envía a algún servidor?",
      answer:
        "Se dibuja en tu navegador y el código no se envía a ningún servidor. El último diagrama queda guardado solo en este navegador, sin cuenta; puedes borrarlo en «Tus datos en este navegador», en la página de créditos.",
    },
  ],
  pt: [
    {
      question: "Como faço um diagrama com Mermaid?",
      answer:
        "Escolha um exemplo em «Modelos» ou escreva seu código Mermaid: o diagrama é desenhado enquanto você digita. Se houver um erro, ele mostra a linha e você pode usar «Ir para a linha». Depois escolha PNG ou SVG e use «Baixar PNG» ou «Baixar SVG».",
    },
    {
      question: "Que tipos de diagrama posso fazer?",
      answer:
        "Fluxogramas e diagramas de sequência, classes, estados, entidade-relacionamento e Gantt, além de mapas mentais, linhas do tempo, organogramas e mais; «Modelos» traz um exemplo para começar. Ao colar tabelas SQL com CREATE TABLE, ele desenha o diagrama entidade-relacionamento.",
    },
    {
      question: "Em quais formatos posso baixar o diagrama?",
      answer:
        "Em PNG, no tamanho 1×, 2× ou 4×, ou em SVG. Você pode escolher as cores «Claro», «Escuro», «Papel» ou «Azul» e um «Fundo transparente». Também dá para copiar a imagem, o SVG ou o código em um bloco para Markdown.",
    },
    {
      question: "Meu diagrama fica salvo ou é enviado para algum servidor?",
      answer:
        "Ele é desenhado no seu navegador e o código não é enviado a nenhum servidor. O último diagrama fica salvo só neste navegador, sem conta; você pode apagá-lo em «Seus dados neste navegador», na página de créditos.",
    },
  ],
  en: [
    {
      question: "How do I make a diagram with Mermaid?",
      answer:
        "Pick an example from “Templates” or type your Mermaid code: the diagram is drawn as you type. If there's an error, it tells you the line and you can use “Go to line”. Then choose PNG or SVG and use “Download PNG” or “Download SVG”.",
    },
    {
      question: "What kinds of diagrams can I make?",
      answer:
        "Flowcharts and sequence, class, state, entity relationship and Gantt diagrams, plus mind maps, timelines, org charts and more; “Templates” has an example to start from. Paste SQL tables with CREATE TABLE and it draws their entity relationship diagram.",
    },
    {
      question: "Which formats can I download the diagram in?",
      answer:
        "PNG at 1×, 2× or 4× size, or SVG. You can pick “Light”, “Dark”, “Paper” or “Blue” colors and a “Transparent background”. You can also copy the image, the SVG or the code as a Markdown block.",
    },
    {
      question: "Is my diagram saved or sent to a server?",
      answer:
        "It's drawn in your browser and the code isn't sent to any server. Your last diagram is saved only in this browser, with no account; you can delete it under “Your data in this browser” on the credits page.",
    },
  ],
};
