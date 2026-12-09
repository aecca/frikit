import { prepareZXingModule, purgeZXingModule, writeBarcode, type WriterOptions } from "zxing-wasm/writer";
import wasmUrl from "zxing-wasm/writer/zxing_writer.wasm?url";

const overrides = {
  locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasmUrl : prefix + path),
};

prepareZXingModule({ overrides });

function retryLater(error: unknown): never {
  purgeZXingModule();
  prepareZXingModule({ overrides });
  throw error;
}

export function loadWriter() {
  return prepareZXingModule({ overrides, fireImmediately: true }).then(() => undefined, retryLater);
}

export function write(input: string | Uint8Array, options: WriterOptions) {
  return writeBarcode(input, options).catch(retryLater);
}
