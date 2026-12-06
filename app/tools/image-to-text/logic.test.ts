import { describe, expect, it } from "vitest";
import {
  cleanLine,
  composeText,
  downloads,
  type Line,
  nextTurn,
  readDictionary,
  textName,
  workingSize,
} from "./logic";

function line(text: string, left: number, top: number, width: number, height = 20): Line {
  return {
    text,
    box: [
      [left, top],
      [left + width, top],
      [left + width, top + height],
      [left, top + height],
    ],
  };
}

function tilted(text: string, left: number, top: number, width: number, angle: number, height = 20): Line {
  const turn = ([x, y]: [number, number]): [number, number] => [
    x * Math.cos(angle) - y * Math.sin(angle),
    x * Math.sin(angle) + y * Math.cos(angle),
  ];
  const { box } = line(text, left, top, width, height);
  return { text, box: [turn(box[0]), turn(box[1]), turn(box[2]), turn(box[3])] };
}

describe("readDictionary", () => {
  const yaml = [
    "PostProcess:",
    "  name: CTCLabelDecode",
    "  character_dict:",
    "  - '0'",
    "  - a",
    "  - ''''",
    "  - '#'",
    "  - á",
    "  - '　'",
    '  - "\\u00F1"',
    '  - "\\""',
    "  - ' '",
    "PreProcess:",
    "  - not a symbol",
  ].join("\n");

  it("reads the symbols in order and stops at the next key", () => {
    expect(readDictionary(yaml)).toEqual(["0", "a", "'", "#", "á", "　", "ñ", '"', " "]);
  });

  it("accepts Windows line endings", () => {
    expect(readDictionary(yaml.replaceAll("\n", "\r\n"))).toHaveLength(9);
  });

  it("returns nothing without a dictionary", () => {
    expect(readDictionary("PostProcess:\n  name: CTCLabelDecode\n")).toEqual([]);
  });
});

describe("downloads", () => {
  it("fetches the runtime, both models and the dictionary of the recognizer", () => {
    expect(downloads).toEqual([
      "onnxruntime-web@1.31.1/ort-wasm-simd-threaded.wasm",
      "ppocr-v6-tiny-det@2ba1506/inference.onnx",
      "ppocr-v5-latin-rec@89d3a50/inference.onnx",
      "ppocr-v5-latin-rec@89d3a50/inference.yml",
    ]);
  });
});

describe("textName", () => {
  it("swaps the extension for .txt", () => {
    expect(textName("recibo.jpeg")).toBe("recibo.txt");
    expect(textName("captura de tela.png")).toBe("captura de tela.txt");
    expect(textName("image")).toBe("image.txt");
  });
});

describe("nextTurn", () => {
  it("turns a quarter at a time and comes back to the start", () => {
    expect([0, 1, 2, 3].map(nextTurn)).toEqual([1, 2, 3, 0]);
  });
});

describe("workingSize", () => {
  it("keeps images up to four megapixels as they are", () => {
    expect(workingSize(1170, 2532)).toEqual({ width: 1170, height: 2532 });
    expect(workingSize(2000, 2000)).toEqual({ width: 2000, height: 2000 });
  });

  it("shrinks larger photos to about four megapixels", () => {
    expect(workingSize(4032, 3024)).toEqual({ width: 2309, height: 1732 });
  });

  it("keeps long screenshots tall enough to read", () => {
    expect(workingSize(1170, 20000)).toEqual({ width: 479, height: 8192 });
  });
});

describe("cleanLine", () => {
  it("turns wide spaces and runs of spaces into one space", () => {
    expect(cleanLine("  Total　 S/  87,30 ")).toBe("Total S/ 87,30");
  });

  it("reads round letters inside numbers as zeros", () => {
    expect(cleanLine("300.ooo pasajeros a las 12:oo")).toBe("300.000 pasajeros a las 12:00");
    expect(cleanLine("R$ 1.OOO,oo")).toBe("R$ 1.000,00");
  });

  it("leaves words and ordinals alone", () => {
    expect(cleanLine("1o andar, Nº 20, 2o lugar")).toBe("1o andar, Nº 20, 2o lugar");
    expect(cleanLine("Ozono 100%")).toBe("Ozono 100%");
  });
});

describe("composeText", () => {
  it("returns nothing when there are no lines", () => {
    expect(composeText([])).toBe("");
    expect(composeText([line("   ", 0, 0, 100)])).toBe("");
  });

  it("joins lines that wrap and separates paragraphs with a blank line", () => {
    const lines = [
      line("El alcalde explicó que el boleto costará lo", 0, 0, 430),
      line("mismo que en las otras líneas.", 0, 30, 300),
      line("Los vecinos celebraron la noticia.", 0, 90, 340),
    ];
    expect(composeText(lines)).toBe(
      "El alcalde explicó que el boleto costará lo mismo que en las otras líneas.\n\nLos vecinos celebraron la noticia.",
    );
  });

  it("keeps short lines on their own", () => {
    const lines = [line("Fecha: 04/12/2026", 0, 0, 170), line("Hora: 19:42", 0, 30, 110), line("Caja 2", 0, 60, 60)];
    expect(composeText(lines)).toBe("Fecha: 04/12/2026\nHora: 19:42\nCaja 2");
  });

  it("rejoins words split with a hyphen", () => {
    const lines = [line("la municipalidad confirmó la inaugu-", 0, 0, 360), line("ración del metro en marzo.", 0, 30, 260)];
    expect(composeText(lines)).toBe("la municipalidad confirmó la inauguración del metro en marzo.");
  });

  it("reads two columns of text one after the other", () => {
    const left = ["Después de casi cinco años de obras,", "la municipalidad confirmó que la", "nueva línea empezará en marzo."];
    const right = ["Los vecinos de los barrios del norte", "celebraron la noticia, aunque pidieron", "más buses hasta las estaciones."];
    const lines = [
      ...left.map((text, index) => line(text, 0, index * 30, 360)),
      ...right.map((text, index) => line(text, 420, index * 30, 380)),
    ];
    expect(composeText(lines)).toBe(
      "Después de casi cinco años de obras, la municipalidad confirmó que la nueva línea empezará en marzo.\n\nLos vecinos de los barrios del norte celebraron la noticia, aunque pidieron más buses hasta las estaciones.",
    );
  });

  it("keeps each item of a receipt on the same line as its price", () => {
    const items = [
      ["Leche evaporada x6", "23.40"],
      ["Pan francés x10", "4.00"],
      ["Huevos rosados 1kg", "9.90"],
    ];
    const lines = items.flatMap(([name, price], index) => [line(name, 0, index * 30, 180), line(price, 400, index * 30, 50)]);
    expect(composeText(lines)).toBe("Leche evaporada x6 23.40\nPan francés x10 4.00\nHuevos rosados 1kg 9.90");
  });

  it("keeps the centered lines of a receipt header apart", () => {
    const lines = [
      line("128 Harbor Street", 140, 0, 170),
      line("Seattle, WA 98101", 140, 30, 170),
      line("(206) 555-0177", 155, 60, 140),
      line("12/04/2026 5:16 PM", 135, 90, 180),
      line("Whole milk 1 gal", 0, 140, 160),
      line("4.29", 400, 140, 50),
      line("Sourdough bread", 0, 170, 150),
      line("5.99", 400, 170, 50),
    ];
    expect(composeText(lines)).toBe(
      "128 Harbor Street\nSeattle, WA 98101\n(206) 555-0177\n12/04/2026 5:16 PM\n\nWhole milk 1 gal 4.29\nSourdough bread 5.99",
    );
  });

  it("joins a centered sentence that wraps", () => {
    const lines = [
      line("Saca el texto de fotos, capturas y", 80, 0, 340),
      line("documentos escaneados para copiarlo.", 70, 30, 360),
      line("Todo ocurre en tu navegador y nada se sube a internet", 0, 60, 500),
    ];
    expect(composeText(lines)).toBe(
      "Saca el texto de fotos, capturas y documentos escaneados para copiarlo.\nTodo ocurre en tu navegador y nada se sube a internet",
    );
  });

  it("reads a title above two columns first", () => {
    const lines = [
      line("Informe anual", 0, 0, 200, 30),
      line("Las ventas crecieron un doce por ciento", 0, 90, 380),
      line("durante el segundo semestre del año.", 0, 120, 360),
      line("El equipo de soporte respondió más", 440, 90, 350),
      line("rápido que el año anterior en todo.", 440, 120, 350),
    ];
    expect(composeText(lines).split("\n\n")).toEqual([
      "Informe anual",
      "Las ventas crecieron un doce por ciento durante el segundo semestre del año.",
      "El equipo de soporte respondió más rápido que el año anterior en todo.",
    ]);
  });

  it("straightens tilted photos before reading the rows", () => {
    const angle = 0.05;
    const lines = [
      tilted("Leche evaporada x6", 0, 0, 180, angle),
      tilted("23.40", 400, 0, 50, angle),
      tilted("Pan francés x10", 0, 30, 160, angle),
      tilted("4.00", 400, 30, 50, angle),
    ];
    expect(composeText(lines)).toBe("Leche evaporada x6 23.40\nPan francés x10 4.00");
  });
});
