import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo calculo el IVA o el IGV de un monto?",
      answer:
        "Elige tu «País», marca «Agregar IVA» o «Quitar IVA» y escribe el monto. Al instante ves el subtotal, el impuesto y el total, y puedes copiar el resultado. Si tu país usa otro nombre, como IGV o ITBIS, los botones lo muestran.",
    },
    {
      question: "¿Qué tasa de IVA usa en cada país?",
      answer:
        "La tasa general: por ejemplo, IGV 18 % en Perú, IVA 16 % en México, 19 % en Colombia y Chile, y 21 % en Argentina y España. En Bolivia el 13 % va dentro del precio, así que es el 13 % del total. Si necesitas una tasa reducida, escríbela en «Tasa».",
    },
    {
      question: "¿Cómo le quito el IVA a un precio que ya lo incluye?",
      answer:
        "Marca «Quitar IVA» y escribe el «Monto con IVA». Con una tasa de 18 %, de 118 quedan 100 de subtotal y 18 de impuesto. Todo se redondea a dos decimales y el subtotal más el impuesto siempre da el total.",
    },
    {
      question: "¿Mis montos se envían a algún servidor?",
      answer:
        "No. El cálculo se hace en tu navegador y los montos no salen de tu equipo. El país que aparece primero se deduce en tu navegador, sin pedir tu ubicación, y puedes cambiarlo en «País».",
    },
  ],
  pt: [
    {
      question: "Como calculo o IVA de um valor?",
      answer:
        "Escolha o «País», marque «Adicionar IVA» ou «Retirar IVA» e digite o valor. Na hora você vê o subtotal, o imposto e o total, e pode copiar o resultado. Se o país usa outro nome, como IGV ou ITBIS, os botões mostram esse nome.",
    },
    {
      question: "Qual alíquota de IVA ela usa em cada país?",
      answer:
        "A alíquota geral: 23% em Portugal, 21% na Espanha e na Argentina, 16% no México e 18% de IGV no Peru. O Brasil não está na lista: escolha «Outro país» e digite a alíquota em «Taxa». Para uma alíquota reduzida, basta digitá-la em «Taxa».",
    },
    {
      question: "Como tiro o IVA de um preço que já inclui o imposto?",
      answer:
        "Marque «Retirar IVA» e digite o «Valor com IVA». Com uma alíquota de 23%, de 123 ficam 100 de subtotal e 23 de imposto. Tudo é arredondado em duas casas decimais, e subtotal mais imposto sempre dá o total.",
    },
    {
      question: "Meus valores são enviados para algum servidor?",
      answer:
        "Não. O cálculo é feito no seu navegador e os valores não saem do seu aparelho. O país que aparece primeiro é deduzido no navegador, sem pedir sua localização, e você pode trocá-lo em «País».",
    },
  ],
  en: [
    {
      question: "How do I add or remove VAT from an amount?",
      answer:
        "Pick your “Country”, choose to add or remove the tax and type the amount. You see the subtotal, tax and total right away, and can copy the result. The buttons use each country's tax name, like “Add IGV” in Peru, and say VAT under “Other country”.",
    },
    {
      question: "Which VAT rate does it use for each country?",
      answer:
        "The standard rate, such as 18% IGV in Peru, 16% in Mexico, 19% in Colombia and Chile, and 21% in Argentina and Spain. In Bolivia the 13% is part of the price, so it's 13% of the total. For a reduced rate, type it in “Rate”.",
    },
    {
      question: "How do I take VAT out of a price that already includes it?",
      answer:
        "Choose the “Remove” option and type the amount with tax. At a rate of 18%, 118 splits into 100 subtotal and 18 tax. Everything is rounded to two decimals, and subtotal plus tax always equals the total.",
    },
    {
      question: "Are my amounts sent to a server?",
      answer:
        "No. The math runs in your browser and your amounts never leave your device. The starting country is guessed in your browser, without asking for your location, and you can change it under “Country”.",
    },
  ],
};
