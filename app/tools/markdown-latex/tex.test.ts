import { describe, expect, it } from "vitest";
import { renderMarkdownLatex } from "./logic";
import { texToMarkdown } from "./tex";

describe("texToMarkdown", () => {
  it("turns a small LaTeX document into Markdown", () => {
    const tex = String.raw`\documentclass{article}
\usepackage[utf8]{inputenc}
\title{Apuntes de cálculo}
\begin{document}
\maketitle
\section{Límites}
Sea $f(x)=x^2$. Entonces \textbf{importante}:
\begin{itemize}
\item Primer punto
\end{itemize}
\end{document}`;
    expect(texToMarkdown(tex)).toBe("# Apuntes de cálculo\n\n## Límites\n\nSea $f(x)=x^2$. Entonces **importante**:\n\n- Primer punto\n");
  });

  it("keeps formulas renderable and expands the document's macros", () => {
    const tex = String.raw`\newcommand{\R}{\mathbb{R}}
\newcommand{\norm}[1]{\left\lVert #1 \right\rVert}
\DeclareMathOperator{\sen}{sen}
\begin{document}
Sea $ x \in \R $ y \(\norm{v}\), con $x$2 al lado.
\begin{equation}\label{eq:pit}
\sen^2 x + \cos^2 x = 1
\end{equation}
\begin{align*}
a &= b \\
c &= d
\end{align*}
\begin{eqnarray}
x &=& y
\end{eqnarray}
\[ \int_0^1 f \]
\end{document}`;
    const md = texToMarkdown(tex);
    expect(md).toContain("Sea $x \\in \\mathbb{R}$ y $\\left\\lVert v \\right\\rVert$, con \\(x\\)2 al lado.");
    expect(md).toContain("$$\n\\operatorname{sen}^2 x + \\cos^2 x = 1\n$$");
    expect(md).toContain("$$\n\\begin{align*}\na &= b \\\\\nc &= d\n\\end{align*}\n$$");
    expect(md).toContain("$$\n\\begin{array}{rcl}\nx &=& y\n\\end{array}\n$$");
    expect(md).toContain("$$\n\\int_0^1 f\n$$");
    const html = renderMarkdownLatex(md);
    expect(html.match(/class="katex"/g)).toHaveLength(7);
    expect(html).not.toContain("katex-error");
  });

  it("converts text commands, accents, quotes and comments", () => {
    const tex = [
      "\\begin{document}",
      "% una nota",
      "El 50\\% \\emph{seg\\'un} el {\\bf libro}. % al final",
      "Ma\\~nana ``citas'' --- y -- <<Hola>> ?`Qu\\'e? \\c{c}\\\"u\\'{\\i}~fin.",
      "\\subsection*{Cierre}",
      "\\href{https://frikit.app}{Frikit} \\footnote{Nota.} \\url{https://x.y}",
      "\\end{document}",
    ].join("\n");
    expect(texToMarkdown(tex)).toBe(
      "El 50% *según* el **libro**.\nMañana “citas” — y – «Hola» ¿Qué? çüí\u00a0fin.\n\n### Cierre\n\n[Frikit](https://frikit.app) (Nota.) [https://x.y](https://x.y)\n",
    );
  });

  it("converts lists, tables, theorems and verbatim blocks", () => {
    const tex = String.raw`\newtheorem{teo}{Teorema}
\newtheorem{lema}[teo]{Lema}
\begin{document}
\begin{teo}[Bolzano]
Si $f$ es continua\ldots
\end{teo}
\begin{lema}
Otro.
\end{lema}
\begin{enumerate}
  \item Primero
  sigue
  \item Segundo
\end{enumerate}
\begin{description}
\item[Dominio] El conjunto
\end{description}
\begin{tabular}{|l|c|}
\hline
Nombre & Valor \\ \hline
\textbf{Pi} & $3.14$ \\
\multicolumn{2}{c}{Total} \\
\hline
\end{tabular}
\begin{verbatim}
50% literal $x$
\end{verbatim}
\end{document}`;
    expect(texToMarkdown(tex)).toBe(
      [
        "**Teorema 1 (Bolzano).** Si $f$ es continua…",
        "**Lema 2.** Otro.",
        "1. Primero sigue\n1. Segundo",
        "- **Dominio** El conjunto",
        "| Nombre | Valor |\n|---|---|\n| **Pi** | $3.14$ |\n| Total | |",
        "```\n50% literal $x$\n```",
      ].join("\n\n") + "\n",
    );
  });

  it("leaves what it can't convert as visible text", () => {
    const md = texToMarkdown(String.raw`Ver \cite{knuth} y \includegraphics[width=3cm]{foto.png}.`);
    expect(md).toBe("Ver \\cite{knuth} y \\includegraphics[width=3cm]{foto.png}.\n");
  });
});
