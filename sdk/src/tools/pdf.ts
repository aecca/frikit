import { pdfName } from "~/lib/pdf-edit";
import { savedPercent } from "~/tools/pdf-compress/logic";
import { artifactSchema, FrikitError, type ToolSpec } from "../contract";
import { type PdfEngine, pdfNeeds } from "../pdf-engine";

const levels = ["recommended", "strong"] as const;
const maxPdfBytes = 500 * 1024 * 1024;

type Level = (typeof levels)[number];

function isLevel(value: unknown): value is Level {
  return levels.some((level) => level === value);
}

export function compressPdfTool(engine: PdfEngine): ToolSpec {
  return {
    name: "compress_pdf",
    version: "1.0.0",
    tool: "pdf-compress",
    title: "Compress a PDF",
    description:
      "Makes a PDF on this computer smaller with the same engine as frikit's page (MuPDF): it resamples and recompresses images, merges repeated objects and keeps only the font characters in use. Text stays selectable and nothing is uploaded. Returns the size before and after and the smaller PDF as an artifact whose id can be passed to other frikit tools. When it can't make the PDF at least 1% smaller, it returns no artifact: keep the original.",
    input: {
      type: "object",
      properties: {
        file: {
          type: "string",
          description: "The PDF: a path on this computer (absolute, or relative to the folder the server runs in) or an artifact id.",
        },
        level: {
          enum: [...levels],
          default: "recommended",
          description: "recommended: images at 150 dpi and quality 75, good for reading and printing. strong: 100 dpi and quality 60, the smallest file; photos lose detail.",
        },
        maxBytes: {
          type: "integer",
          minimum: 1,
          description: "A size the PDF must fit in, such as 2000000 for 2 MB. With level recommended, it switches to strong when recommended doesn't fit; fits says whether it made it.",
        },
      },
      required: ["file"],
    },
    output: {
      type: "object",
      properties: {
        before: { type: "integer", description: "Bytes of the original." },
        after: { type: "integer", description: "Bytes of the result, or of the original when there is no artifact." },
        savedPercent: { type: "integer" },
        level: { enum: [...levels] },
        fits: { type: "boolean", description: "Only with maxBytes." },
        artifacts: { type: "array", items: artifactSchema },
      },
      required: ["before", "after", "savedPercent", "level", "artifacts"],
    },
    writesFiles: true,
    needs: pdfNeeds,
    limits: { timeoutMs: 600_000, maxBytes: maxPdfBytes },
    run: async (input, { files, signal, progress }) => {
      if (typeof input.file !== "string") throw new FrikitError("invalid_input", "Send file as a path or an artifact id.");
      const level = input.level ?? "recommended";
      if (!isLevel(level)) throw new FrikitError("invalid_input", "Set level to recommended or strong.");
      const limit = input.maxBytes;
      if (limit !== undefined && !(typeof limit === "number" && Number.isInteger(limit) && limit > 0)) {
        throw new FrikitError("invalid_input", "Set maxBytes to a whole number of bytes, like 2000000 for 2 MB.");
      }
      const source = await files.locate(input.file, maxPdfBytes);
      const tries: Level[] = limit !== undefined && level === "recommended" ? ["recommended", "strong"] : [level];
      let chosen: Level = tries[0];
      let output: Uint8Array | null = null;
      for (const [index, attempt] of tries.entries()) {
        output = await engine.compress(source.path, attempt, signal, (value) => progress((index + value) / tries.length));
        chosen = attempt;
        if (limit === undefined || (output?.length ?? source.size) <= limit) break;
      }
      const after = output?.length ?? source.size;
      const artifacts = output ? [await files.write(pdfName(source.name, "compressed"), output, "application/pdf")] : [];
      progress(1);
      return {
        before: source.size,
        after,
        savedPercent: savedPercent(source.size, after),
        level: chosen,
        ...(limit === undefined ? {} : { fits: after <= limit }),
        artifacts,
      };
    },
  };
}
