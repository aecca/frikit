import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { createBarcode, type Format, formats, isFormat, pngScale, type Problem, specs, svgMarkup } from "./logic";
import { write } from "./writer";

function explain(problem: Problem, format: Format) {
  const { label, matrix } = specs[format];
  switch (problem.kind) {
    case "empty":
      return "The value is empty. Send the text or number to encode.";
    case "digits":
      return `${label} takes digits only. Remove letters and other symbols.`;
    case "length":
      return `${label} takes ${problem.digits - 1} digits, or ${problem.digits} with the check digit.`;
    case "checkDigit":
      return `The check digit does not match: it should be ${problem.expected}. Send the number without it to have it added.`;
    case "characters":
      return format === "code39"
        ? "Code 39 takes only A–Z, 0–9, space and - . $ / + %. Use code128 for other text."
        : `${label} cannot hold ${problem.characters.join(" ") || "some of these characters"}. Use datamatrix for any text.`;
    case "tooLong":
      return matrix
        ? `That is too much content for ${label}. Shorten it.`
        : `That is too much content for ${label}. Shorten it, or use datamatrix.`;
    case "failed":
      return "The barcode could not be made. Check the value and try again.";
  }
}

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "create_barcode",
      description:
        "Makes a barcode as SVG markup, in the browser. code128 holds Latin text up to 256 characters; ean13, ean8, upca and itf14 take digits and add the check digit when it is missing; code39 takes A–Z, 0–9, space and - . $ / + %; datamatrix and pdf417 hold any text. Returns the SVG, the encoded value with its check digit and the format, or an error that says how to fix the value. It does not make QR codes.",
      input: {
        type: "object",
        properties: {
          format: {
            type: "string",
            enum: [...formats],
            description: "The barcode format. code128 for general labels, ean13 or upca for retail products, itf14 for shipping boxes.",
          },
          value: { type: "string", description: "The text or number to encode, such as 775018200012." },
        },
        required: ["format", "value"],
      },
      readOnly: true,
      run: async (input) => {
        if (!isFormat(input.format)) return { error: `Use one of these formats: ${formats.join(", ")}.` };
        if (typeof input.value !== "string") return { error: "Send the value as text." };
        const format = input.format;
        const barcode = await createBarcode(write, format, input.value);
        if (!barcode.ok) return { error: explain(barcode.problem, format) };
        return {
          svg: svgMarkup(barcode.drawing, pngScale(barcode.drawing.width, 600)),
          value: barcode.value,
          format,
        };
      },
    },
  ];
}
