import { describe, expect, it } from "vitest";
import { type CleanOption, type CleanOptions, cleanText, defaultCleanOptions } from "./logic";

function only(...chosen: CleanOption[]): CleanOptions {
  return {
    spaces: chosen.includes("spaces"),
    emptyLines: chosen.includes("emptyLines"),
    brokenLines: chosen.includes("brokenLines"),
    lineBreaks: chosen.includes("lineBreaks"),
    accents: chosen.includes("accents"),
    emojis: chosen.includes("emojis"),
  };
}

const pdf = [
  "El informe resume los resultados obtenidos durante el primer",
  "trimestre del año. Las ventas crecieron un 12 % respecto al mis-",
  "mo periodo del año anterior, impulsadas sobre todo por la demanda en",
  "Lima y Arequipa.",
].join("\n");

const pdfJoined =
  "El informe resume los resultados obtenidos durante el primer trimestre del año. Las ventas crecieron un 12 % respecto al mismo periodo del año anterior, impulsadas sobre todo por la demanda en Lima y Arequipa.";

describe("extra spaces", () => {
  it("collapses runs of spaces and trims every line", () => {
    const { text, counts } = cleanText(
      "  Hola   mundo  \n\tadiós  amigo \n​No toques esto",
      only("spaces"),
    );
    expect(text).toBe("Hola mundo\nadiós amigo\nNo toques esto");
    expect(counts.spaces).toBe(10);
  });

  it("leaves single spaces alone", () => {
    expect(cleanText("Una frase normal.\nOtra más.", only("spaces")).counts.spaces).toBe(0);
  });
});

describe("extra empty lines", () => {
  it("keeps at most one empty line between paragraphs and none at the edges", () => {
    const { text, counts } = cleanText("\n\nUno\n\n\n\nDos\n \nTres\n\n", only("emptyLines"));
    expect(text).toBe("Uno\n\nDos\n \nTres");
    expect(counts.emptyLines).toBe(6);
  });
});

describe("broken lines", () => {
  it("joins a paragraph copied from a PDF, including words split with a hyphen", () => {
    const { text, counts } = cleanText(pdf, only("brokenLines"));
    expect(text).toBe(pdfJoined);
    expect(counts.brokenLines).toBe(3);
  });

  it("joins lines broken before a lowercase word in a narrow column", () => {
    const text = "Las cuotas se pagan el primer día\nhábil de cada mes, sin excepción.";
    expect(cleanText(text, only("brokenLines")).text).toBe(
      "Las cuotas se pagan el primer día hábil de cada mes, sin excepción.",
    );
  });

  it("joins a soft hyphen at the end of a line", () => {
    expect(cleanText("Era una tarde tranquila en la ciudad de Are­\nquipa, sin viento.", only("brokenLines")).text).toBe(
      "Era una tarde tranquila en la ciudad de Arequipa, sin viento.",
    );
  });

  it("does not join list items", () => {
    const text = [
      "Para la torta de chocolate de la abuela necesitas lo siguiente",
      "- 2 tazas de harina sin polvo de hornear",
      "- 1 taza de azúcar rubia",
      "1. Mezcla todo en un bol grande hasta que no queden grumos",
      "2) hornea por 40 minutos",
      "a) sirve frío",
      "—¿Y el horno? —preguntó Ana, que no sabía nada de recetas.",
      "—Ya está caliente —respondió su mamá desde la cocina.",
    ].join("\n");
    expect(cleanText(text, only("brokenLines"))).toEqual({ text, counts: expect.objectContaining({ brokenLines: 0 }) });
  });

  it("does not join headings to the paragraph below", () => {
    const text = [
      "CAPÍTULO UNO",
      "Era una noche oscura y tormentosa, y el viento soplaba sin parar",
      "sobre los techos del pueblo.",
      "Introducción",
      "Este documento explica cómo funciona el sistema de pagos en la región.",
    ].join("\n");
    expect(cleanText(text, only("brokenLines")).text).toBe(
      [
        "CAPÍTULO UNO",
        "Era una noche oscura y tormentosa, y el viento soplaba sin parar sobre los techos del pueblo.",
        "Introducción",
        "Este documento explica cómo funciona el sistema de pagos en la región.",
      ].join("\n"),
    );
  });

  it("does not join a line that ends a sentence", () => {
    const text = [
      "La primera oración de este párrafo termina justo al final.",
      "La segunda empieza en la línea siguiente y también termina aquí.",
      "Y esta pregunta, ¿también se queda en su línea como debe ser?",
      "luego sigue otra línea en minúscula que no se une a la anterior",
    ].join("\n");
    expect(cleanText(text, only("brokenLines")).text).toBe(text);
  });

  it("does not join a plain list or an address", () => {
    const list = "harina\nazúcar\nhuevos";
    const chores = "revisar el informe trimestral de ventas\nenviar el presupuesto al cliente nuevo\nllamar al proveedor";
    const address = "Av. José Larco 1234, Miraflores 15074\nLima, Perú";
    for (const text of [list, chores, address]) expect(cleanText(text, only("brokenLines")).text).toBe(text);
  });

  it("only joins inside a paragraph, never across an empty line", () => {
    const text = `${pdf}\n\nSegundo párrafo, con una sola línea.`;
    expect(cleanText(text, only("brokenLines")).text).toBe(`${pdfJoined}\n\nSegundo párrafo, con una sola línea.`);
  });
});

describe("all line breaks", () => {
  it("leaves one single paragraph", () => {
    const { text, counts } = cleanText("Uno\ndos\n\n  tres  \ncuatro", only("lineBreaks"));
    expect(text).toBe("Uno dos tres cuatro");
    expect(counts.lineBreaks).toBe(4);
  });

  it("joins hyphenated words first when broken lines are also fixed", () => {
    expect(cleanText("compu-\ntadora nueva\nen casa", only("lineBreaks")).text).toBe("compu- tadora nueva en casa");
    const both = cleanText("Mi compu-\ntadora nueva", only("brokenLines", "lineBreaks"));
    expect(both.text).toBe("Mi computadora nueva");
    expect(both.counts).toMatchObject({ brokenLines: 1, lineBreaks: 0 });
  });

  it("counts every break as a line break instead of an empty line", () => {
    const { text, counts } = cleanText("Uno\n\n\nDos", only("emptyLines", "lineBreaks"));
    expect(text).toBe("Uno Dos");
    expect(counts).toMatchObject({ emptyLines: 0, lineBreaks: 3 });
  });
});

describe("accents", () => {
  it("removes accents from Spanish and Portuguese letters but keeps ñ", () => {
    const { text, counts } = cleanText("Ñandú, pingüino, acción, año, ação, Português, À la crème", only("accents"));
    expect(text).toBe("Ñandu, pinguino, accion, año, acao, Portugues, A la creme");
    expect(counts.accents).toBe(8);
  });

  it("handles accents typed as separate marks", () => {
    expect(cleanText("canción del año", only("accents")).text).toBe("cancion del año");
  });

  it("leaves other alphabets untouched", () => {
    const text = "Ελληνικά, Йога, हिन्दी";
    expect(cleanText(text, only("accents"))).toEqual({ text, counts: expect.objectContaining({ accents: 0 }) });
  });
});

describe("emojis", () => {
  it("removes emojis and the space they leave behind", () => {
    const { text, counts } = cleanText(
      "Hola 👋 mundo 🎉🎉\n✅ Listo\n1️⃣ Uno\nGracias 🙏!\n👍🏽🇵🇪\nfamilia👨‍👩‍👧 feliz",
      only("emojis"),
    );
    expect(text).toBe("Hola mundo\nListo\nUno\nGracias!\n\nfamilia feliz");
    expect(counts.emojis).toBe(9);
  });

  it("keeps symbols that are text", () => {
    const text = "© 2026 Frikit™ · ★ ♥ → 100 %";
    expect(cleanText(text, only("emojis")).text).toBe(text);
  });
});

describe("cleanText", () => {
  it("cleans a messy text with the default options", () => {
    const messy = `\n\n  ${pdf.replace("resume los", "resume   los")}  \n\n\n\nFin   del informe.\n`;
    const { text, counts } = cleanText(messy, defaultCleanOptions);
    expect(text).toBe(`${pdfJoined}\n\nFin del informe.`);
    expect(counts).toEqual({ spaces: 8, emptyLines: 5, brokenLines: 3, lineBreaks: 0, accents: 0, emojis: 0 });
  });

  it("keeps Windows line breaks", () => {
    const { text, counts } = cleanText("Uno  dos\r\n\r\n\r\nTres\r\n", defaultCleanOptions);
    expect(text).toBe("Uno dos\r\n\r\nTres");
    expect(counts).toMatchObject({ spaces: 1, emptyLines: 2 });
    expect(cleanText(pdf.replaceAll("\n", "\r\n"), defaultCleanOptions).text).toBe(pdfJoined);
  });

  it("changes nothing in a clean text", () => {
    const text = "Primer párrafo.\n\nSegundo párrafo, sin nada raro.";
    expect(cleanText(text, defaultCleanOptions)).toEqual({
      text,
      counts: { spaces: 0, emptyLines: 0, brokenLines: 0, lineBreaks: 0, accents: 0, emojis: 0 },
    });
  });
});
