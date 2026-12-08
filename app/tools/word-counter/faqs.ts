import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo cuento las palabras y los caracteres de un texto?",
      answer:
        "Escribe o pega tu texto en el cuadro. Arriba se actualizan al instante «Palabras», «Caracteres», «Sin espacios», «Oraciones», «Párrafos» y el tiempo de «Lectura».",
    },
    {
      question: "¿Cómo se calcula el tiempo de lectura?",
      answer:
        "Se toma una velocidad de 200 palabras por minuto. Si el texto se lee en menos de un minuto, lo ves en segundos; si no, en minutos redondeados.",
    },
    {
      question: "¿Cuenta los espacios, las tildes y los emojis?",
      answer:
        "«Caracteres» incluye los espacios y «Sin espacios» los deja fuera. Una letra con tilde o un emoji cuenta como un solo carácter. Los números como 3.500 y las palabras con guion, como teórico-práctico, cuentan como una palabra.",
    },
    {
      question: "¿Mi texto se guarda o se envía a algún servidor?",
      answer:
        "No se envía: el conteo se hace en tu navegador. Tampoco se guarda, así que al recargar la página el cuadro queda vacío. Si ya abriste la página antes, sigue funcionando sin conexión.",
    },
  ],
  pt: [
    {
      question: "Como conto as palavras e os caracteres de um texto?",
      answer:
        "Digite ou cole o texto na caixa. Logo acima, «Palavras», «Caracteres», «Sem espaços», «Frases», «Parágrafos» e o tempo de «Leitura» se atualizam na hora.",
    },
    {
      question: "Como é calculado o tempo de leitura?",
      answer:
        "A conta usa uma velocidade de 200 palavras por minuto. Se a leitura leva menos de um minuto, você vê o tempo em segundos; se não, em minutos arredondados.",
    },
    {
      question: "Conta os espaços, os acentos e os emojis?",
      answer:
        "«Caracteres» inclui os espaços e «Sem espaços» os deixa de fora. Uma letra com acento ou um emoji conta como um caractere só. Números como 3.500 e palavras com hífen, como guarda-chuva, contam como uma palavra.",
    },
    {
      question: "Meu texto fica salvo ou é enviado para algum servidor?",
      answer:
        "Não é enviado: a contagem é feita no seu navegador. Também não fica salvo, então ao recarregar a página a caixa volta vazia. Se você já abriu a página antes, ela continua funcionando sem conexão.",
    },
  ],
  en: [
    {
      question: "How do I count the words and characters in a text?",
      answer:
        "Type or paste your text in the box. “Words”, “Characters”, “Without spaces”, “Sentences”, “Paragraphs” and “Reading” time update above it as you type.",
    },
    {
      question: "How is the reading time worked out?",
      answer:
        "It assumes a speed of 200 words per minute. If the text takes less than a minute to read, you see seconds; otherwise, rounded minutes.",
    },
    {
      question: "Does it count spaces, accents and emojis?",
      answer:
        "“Characters” includes spaces and “Without spaces” leaves them out. An accented letter or an emoji counts as one character. Numbers like 3,500 and hyphenated words like well-known count as one word.",
    },
    {
      question: "Is my text saved or sent to a server?",
      answer:
        "It isn't sent: the counting happens in your browser. It isn't saved either, so reloading the page clears the box. If you've opened the page before, it keeps working offline.",
    },
  ],
};
