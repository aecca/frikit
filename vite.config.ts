import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import type { Connect } from "vite";
import { defaultClientConditions, defineConfig, type Plugin } from "vite";

const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

const isolate: Connect.NextHandleFunction = (_request, response, next) => {
  for (const [name, value] of Object.entries(isolation)) response.setHeader(name, value);
  next();
};

const crossOriginIsolation: Plugin = {
  name: "cross-origin-isolation",
  configureServer: (server) => void server.middlewares.use(isolate),
  configurePreviewServer: (server) => void server.middlewares.use(isolate),
};

const vendorPaths: Connect.NextHandleFunction = (request, _response, next) => {
  if (request.url?.startsWith("/vendor/")) request.url = request.url.replaceAll("%40", "@");
  next();
};

const vendorFiles: Plugin = {
  name: "vendor-files",
  configureServer: (server) => void server.middlewares.use(vendorPaths),
  configurePreviewServer: (server) => void server.middlewares.use(vendorPaths),
};

export default defineConfig({
  plugins: [crossOriginIsolation, vendorFiles, tailwindcss(), reactRouter()],
  resolve: { tsconfigPaths: true, conditions: ["onnxruntime-web-use-extern-wasm", ...defaultClientConditions] },
  define: { "import.meta.env.VITE_BUILD_DATE": JSON.stringify(new Date().toISOString().slice(0, 10)) },
  worker: { format: "es" },
  optimizeDeps: {
    exclude: [
      "gifski-wasm",
      "@jsquash/jpeg",
      "@jsquash/webp",
      "@jsquash/avif",
      "@jsquash/oxipng",
      "@jsquash/resize",
      "@squoosh-kit/imagequant",
      "@sapphi-red/gtcrn-wasm",
      "mupdf",
      "zxing-wasm",
    ],
  },
  server: { watch: { ignored: ["**/build/**", "**/.cache/**"] } },
});
