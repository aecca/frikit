import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo convierto dólares a soles, pesos u otra moneda?",
      answer:
        "Escribe el «Monto» y elige las monedas en «De» y «A»; el resultado sale al instante, con la fuente y la fecha de cada tasa. El botón de flechas invierte las monedas. Abajo ves la evolución histórica, que puedes descargar con «Descargar histórico Excel» o en CSV.",
    },
    {
      question: "¿De dónde salen los tipos de cambio?",
      answer:
        "Las tasas del día salen del BCRP para soles, de la PTAX del Banco Central de Brasil para reales, de la TRM para pesos colombianos, del Banco Central de Chile para pesos chilenos y de dolarapi.com para Argentina. Las demás monedas usan open.er-api.com.",
    },
    {
      question: "¿Usa el precio de compra, el de venta o un promedio?",
      answer:
        "Por defecto, el promedio entre compra y venta. Si la fuente publica ambos precios, como el BCRP, la PTAX o las cotizaciones de Argentina, puedes elegir «Compra» o «Venta» en «Tipo de cotización». Para Argentina, en «Dólar en Argentina» eliges el oficial, el blue, el MEP y otros.",
    },
    {
      question: "¿Qué datos salen de mi navegador al consultar el tipo de cambio?",
      answer:
        "Tu navegador pide las tasas a frikit, que las consulta en las fuentes; para el histórico envía la serie y el rango que eliges. El monto que escribes no se envía: la conversión se hace en tu navegador. Si las tasas de hoy no cargan, ves tasas guardadas con su fecha y un aviso.",
    },
  ],
  pt: [
    {
      question: "Como converto dólares para reais ou outra moeda?",
      answer:
        "Digite o «Valor» e escolha as moedas em «De» e «Para»; o resultado aparece na hora, com a fonte e a data de cada taxa. O botão de setas inverte as moedas. Abaixo você vê a evolução histórica, que pode baixar com «Baixar histórico Excel» ou em CSV.",
    },
    {
      question: "De onde vêm as cotações?",
      answer:
        "As taxas do dia vêm da PTAX do Banco Central do Brasil para o real, do BCRP para o sol peruano, da TRM para o peso colombiano, do Banco Central do Chile para o peso chileno e do dolarapi.com para a Argentina. As demais moedas usam o open.er-api.com.",
    },
    {
      question: "Usa a cotação de compra, a de venda ou a média?",
      answer:
        "Por padrão, a média entre compra e venda. Se a fonte publica as duas, como a PTAX, o BCRP ou as cotações da Argentina, você pode escolher «Compra» ou «Venda» em «Tipo de cotação». Para a Argentina, em «Dólar na Argentina» você escolhe o oficial, o blue, o MEP e outros.",
    },
    {
      question: "Quais dados saem do meu navegador ao consultar o câmbio?",
      answer:
        "O navegador pede as taxas ao frikit, que as consulta nas fontes; para o histórico, envia a série e o período que você escolhe. O valor digitado não é enviado: a conversão é feita no seu navegador. Se as taxas de hoje não carregarem, você vê taxas salvas com a data e um aviso.",
    },
  ],
  en: [
    {
      question: "How do I convert dollars to another currency?",
      answer:
        "Type the “Amount” and pick the currencies under “From” and “To”; the result shows right away, with each rate's source and date. The arrows button swaps the currencies. Below, you see the rate history, which you can save with “Download history Excel” or as CSV.",
    },
    {
      question: "Where do the exchange rates come from?",
      answer:
        "Today's rates come from the BCRP for Peruvian soles, the Central Bank of Brazil PTAX for reais, the TRM for Colombian pesos, the Central Bank of Chile for Chilean pesos and dolarapi.com for Argentina. Every other currency uses open.er-api.com.",
    },
    {
      question: "Does it use the buy rate, the sell rate or the mid rate?",
      answer:
        "The mid rate between buy and sell, by default. When the source publishes both, like the BCRP, PTAX or Argentina's quotes, you can pick “Buy” or “Sell” under “Quote type”. For Argentina, “Dollar in Argentina” lets you choose official, blue, MEP and more.",
    },
    {
      question: "What data leaves my browser when I check exchange rates?",
      answer:
        "Your browser asks frikit for the rates, which frikit gets from the sources, and sends the series and range you pick for the history. The amount you type isn't sent: the conversion runs in your browser. If today's rates don't load, you see saved rates with their date and a notice.",
    },
  ],
};
