import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo saco seno, coseno y tangente en grados?",
      answer:
        "Elige DEG arriba del teclado y pulsa sin, cos o tan: tan(45) da 1 y cos(90) da 0. Con RAD el ángulo va en radianes. Para las inversas pulsa Inv y aparecen sin⁻¹, cos⁻¹ y tan⁻¹; hyp cambia a las hiperbólicas.",
    },
    {
      question: "¿Cómo funciona el botón %?",
      answer:
        "Como en una calculadora de bolsillo: 200 + 10 % da 220 y 200 − 10 % da 180, porque suma o resta el 10 % de 200. En los demás casos % divide entre 100: 200 × 10 % da 20.",
    },
    {
      question: "¿Qué hacen Ans, EXP y los botones de memoria?",
      answer:
        "Ans usa el último resultado: después de 5 × 3 =, escribe Ans + 1 y da 16. EXP escribe en notación científica: 3 EXP 8 es 3 × 10⁸. M+ y M− suman o restan el resultado en la memoria, MR lo trae a la cuenta y MC la borra.",
    },
    {
      question: "¿Puedo usar el teclado de mi computadora?",
      answer:
        "Sí. Escribe números y + − * / ^ ( ) directamente; Enter o = calcula, la tecla de borrar quita lo último y Esc borra todo. También puedes pegar una cuenta completa. Copiar enlace guarda la cuenta y DEG o RAD para compartirla.",
    },
  ],
  pt: [
    {
      question: "Como calculo seno, cosseno e tangente em graus?",
      answer:
        "Escolha DEG acima do teclado e toque em sin, cos ou tan: tan(45) dá 1 e cos(90) dá 0. Com RAD, o ângulo vai em radianos. Para as inversas, toque em Inv e aparecem sin⁻¹, cos⁻¹ e tan⁻¹; hyp troca para as hiperbólicas.",
    },
    {
      question: "Como funciona o botão %?",
      answer:
        "Como numa calculadora de bolso: 200 + 10% dá 220 e 200 − 10% dá 180, porque soma ou subtrai 10% de 200. Nos outros casos, % divide por 100: 200 × 10% dá 20.",
    },
    {
      question: "O que fazem Ans, EXP e os botões de memória?",
      answer:
        "Ans usa o último resultado: depois de 5 × 3 =, digite Ans + 1 e dá 16. EXP escreve em notação científica: 3 EXP 8 é 3 × 10⁸. M+ e M− somam ou subtraem o resultado na memória, MR traz o valor para a conta e MC apaga a memória.",
    },
    {
      question: "Posso usar o teclado do computador?",
      answer:
        "Sim. Digite números e + − * / ^ ( ) direto; Enter ou = calcula, a tecla de apagar tira o último e Esc limpa tudo. Também dá para colar uma conta inteira. Copiar link guarda a conta e DEG ou RAD para compartilhar.",
    },
  ],
  en: [
    {
      question: "How do I get sine, cosine and tangent in degrees?",
      answer:
        "Pick DEG above the keypad and press sin, cos or tan: tan(45) gives 1 and cos(90) gives 0. With RAD, angles are in radians. For the inverses, press Inv to get sin⁻¹, cos⁻¹ and tan⁻¹; hyp switches to the hyperbolic ones.",
    },
    {
      question: "How does the % button work?",
      answer:
        "Like a pocket calculator: 200 + 10% gives 220 and 200 − 10% gives 180, because it adds or takes off 10% of 200. Anywhere else, % divides by 100: 200 × 10% gives 20.",
    },
    {
      question: "What do Ans, EXP and the memory buttons do?",
      answer:
        "Ans uses the last result: after 5 × 3 =, type Ans + 1 to get 16. EXP writes scientific notation: 3 EXP 8 is 3 × 10⁸. M+ and M− add the result to memory or subtract it, MR brings it into the calculation and MC clears it.",
    },
    {
      question: "Can I use my computer keyboard?",
      answer:
        "Yes. Type numbers and + − * / ^ ( ) directly; Enter or = calculates, Backspace deletes the last entry and Esc clears everything. You can also paste a whole calculation. Copy link keeps the calculation and DEG or RAD so you can share it.",
    },
  ],
};
