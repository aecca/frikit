import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo calculo un porcentaje?",
      answer:
        "Usa la línea que responde tu pregunta: «¿Cuánto es el … % de …?», «¿Qué porcentaje es … de …?» o «¿Cuánto cambia de … a …?». Escribe los dos números y el resultado aparece al instante, sin pulsar ningún botón.",
    },
    {
      question: "¿Cómo calculo un descuento?",
      answer:
        "En «¿Cuánto es el … % de …?» escribe el descuento y el precio: el 20 % de 150 es 30, así que pagas 120. Si ya tienes los dos precios, usa «¿Cuánto cambia de … a …?»: de 150 a 120 es −20 %.",
    },
    {
      question: "¿Cómo se calcula cuánto subió o bajó un valor?",
      answer:
        "El cambio se mide sobre el valor inicial: de 200 a 250 sube 25 % y de 80 a 60 baja 25 %. Si el valor inicial es 0, no hay porcentaje. Los resultados se muestran con hasta dos decimales.",
    },
    {
      question: "¿Funciona sin internet?",
      answer:
        "Sí. Si ya abriste la página antes en este navegador, carga y funciona sin conexión. Las cuentas se hacen en tu navegador y los números que escribes no se envían a ningún servidor.",
    },
  ],
  pt: [
    {
      question: "Como calculo uma porcentagem?",
      answer:
        "Use a linha que responde à sua pergunta: «Quanto é … % de …?», «… é quantos por cento de …?» ou «Quanto muda de … para …?». Digite os dois números e o resultado aparece na hora, sem clicar em nenhum botão.",
    },
    {
      question: "Como calculo um desconto?",
      answer:
        "Em «Quanto é … % de …?», digite o desconto e o preço: 20% de 150 é 30, então você paga 120. Se já tem os dois preços, use «Quanto muda de … para …?»: de 150 para 120 é −20%.",
    },
    {
      question: "Como é calculado quanto um valor subiu ou caiu?",
      answer:
        "A variação é medida sobre o valor inicial: de 200 para 250 sobe 25% e de 80 para 60 cai 25%. Se o valor inicial for 0, não há porcentagem. Os resultados aparecem com até duas casas decimais.",
    },
    {
      question: "Funciona sem internet?",
      answer:
        "Sim. Se você já abriu a página antes neste navegador, ela carrega e funciona sem conexão. As contas são feitas no seu navegador e os números que você digita não são enviados a nenhum servidor.",
    },
  ],
  en: [
    {
      question: "How do I work out a percentage?",
      answer:
        "Use the line that matches your question: “What is … % of …?”, “… is what percent of …?” or “What is the change from … to …?”. Type the two numbers and the result appears right away, with no button to press.",
    },
    {
      question: "How do I calculate a discount?",
      answer:
        "In “What is … % of …?”, enter the discount and the price: 20% of 150 is 30, so you pay 120. If you already have both prices, use “What is the change from … to …?”: from 150 to 120 is −20%.",
    },
    {
      question: "How is a percentage increase or decrease worked out?",
      answer:
        "The change is measured against the starting value: from 200 to 250 is up 25%, and from 80 to 60 is down 25%. If the starting value is 0, there's no percentage. Results show up to two decimal places.",
    },
    {
      question: "Does it work offline?",
      answer:
        "Yes. If you've opened the page before in this browser, it loads and works without a connection. The math runs in your browser and the numbers you type aren't sent to any server.",
    },
  ],
};
