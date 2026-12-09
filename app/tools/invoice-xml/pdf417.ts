import { write } from "~/tools/barcode-generator/writer";
import type { ModuleGrid } from "./qr";

export async function pdf417(bytes: Uint8Array, columns: number): Promise<ModuleGrid | undefined> {
  const written = await write(bytes, { format: "PDF417", options: `ecLevel=5,columns=${columns}`, scale: 1, addQuietZones: false }).catch(() => undefined);
  const symbol = written?.error ? undefined : written?.symbol;
  if (!symbol?.width) return undefined;
  return { columns: symbol.width, rows: symbol.height, dark: (row, column) => symbol.data[row * symbol.width + column] === 0 };
}
