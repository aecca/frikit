import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo formateo o valido un JSON?",
      answer:
        "Pega tu JSON en el cuadro o usa «Abrir archivo», y elige «2 espacios», «4 espacios», «Tab» o «Minificado». Si es válido, cópialo o usa «Descargar .json»; si no, verás la línea y la columna del error.",
    },
    {
      question: "¿Me dice dónde está el error del JSON?",
      answer:
        "Te da la línea y la columna, y te explica qué pasa: una coma de más, comillas simples, un comentario o una llave sin cerrar. «Ver en el texto» lo marca en tu JSON. No lo corrige solo: tú decides el cambio.",
    },
    {
      question: "¿Cambia mis números o el orden de las claves?",
      answer:
        "No. Los números y los textos quedan tal como los escribiste, sin redondear, aunque sean muy largos. Las claves mantienen su orden, salvo que marques «Ordenar claves», que las ordena en todos los niveles.",
    },
    {
      question: "¿Mi JSON se envía a algún servidor?",
      answer:
        "No. Se revisa y se formatea en tu navegador, también cuando abres un archivo, así que tus datos no salen de tu equipo. Tampoco se guarda: al recargar la página, desaparece.",
    },
  ],
  pt: [
    {
      question: "Como formato ou valido um JSON?",
      answer:
        "Cole seu JSON no campo ou use «Abrir arquivo» e escolha «2 espaços», «4 espaços», «Tab» ou «Minificado». Se ele for válido, copie ou use «Baixar .json»; se não, você vê a linha e a coluna do erro.",
    },
    {
      question: "Ele mostra onde está o erro do JSON?",
      answer:
        "Ele dá a linha e a coluna e explica o problema: uma vírgula sobrando, aspas simples, um comentário ou uma chave sem fechar. «Ver no texto» marca o erro no seu JSON. Ele não corrige sozinho: você decide a mudança.",
    },
    {
      question: "Ele muda meus números ou a ordem das chaves?",
      answer:
        "Não. Números e textos ficam exatamente como você escreveu, sem arredondar, mesmo os muito longos. As chaves mantêm a ordem, a não ser que você marque «Ordenar chaves», que ordena todos os níveis.",
    },
    {
      question: "Meu JSON é enviado para algum servidor?",
      answer:
        "Não. Ele é verificado e formatado no seu navegador, inclusive quando você abre um arquivo, então seus dados não saem do seu aparelho. Ele também não fica salvo: ao recarregar a página, some.",
    },
  ],
  en: [
    {
      question: "How do I format or validate JSON?",
      answer:
        "Paste your JSON into the box or use “Open file”, then pick “2 spaces”, “4 spaces”, “Tab” or “Minified”. If it's valid, copy it or use “Download .json”; if not, you'll see the line and column of the error.",
    },
    {
      question: "Does it show where the JSON error is?",
      answer:
        "It gives the line and column and explains the problem in plain words: an extra comma, single quotes, a comment or an unclosed brace. “Show in the text” highlights it in your JSON. It doesn't fix it for you.",
    },
    {
      question: "Does it change my numbers or the order of my keys?",
      answer:
        "No. Numbers and strings stay exactly as you wrote them, with no rounding, even very long ones. Keys keep their order unless you check “Sort keys”, which sorts them at every level.",
    },
    {
      question: "Is my JSON sent to a server?",
      answer:
        "No. It's checked and formatted in your browser, also when you open a file, so your data never leaves your device. It isn't saved either: reload the page and it's gone.",
    },
  ],
};
