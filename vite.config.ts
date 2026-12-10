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

type ModuleGraph = { getModuleInfo(id: string): { importedIds: readonly string[] } | null };

const sharedCode = /@ui-sdk|[\\/]app[\\/](components|lib)[\\/]/;
const toolCode = /[\\/]app[\\/]tools[\\/]/;
const pdfLibUsers = new Map<string, boolean>();

function usesPdfLib(id: string, graph: ModuleGraph) {
  const known = pdfLibUsers.get(id);
  if (known !== undefined) return known;
  const seen = new Set([id]);
  const pending = [id];
  let found = false;
  while (pending.length > 0 && !found) {
    const current = pending.pop()!;
    if (/node_modules[\\/]pdf-lib[\\/]/.test(current)) found = true;
    else if (!current.includes("node_modules")) {
      for (const dependency of graph.getModuleInfo(current)?.importedIds ?? []) {
        if (seen.has(dependency)) continue;
        seen.add(dependency);
        pending.push(dependency);
      }
    }
  }
  pdfLibUsers.set(id, found);
  return found;
}

export default defineConfig({
  plugins: [crossOriginIsolation, vendorFiles, tailwindcss(), reactRouter()],
  resolve: { tsconfigPaths: true, conditions: ["onnxruntime-web-use-extern-wasm", ...defaultClientConditions] },
  define: { "import.meta.env.VITE_BUILD_DATE": JSON.stringify(new Date().toISOString().slice(0, 10)) },
  worker: { format: "es" },
  environments: {
    client: {
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: {
              groups: [
                { name: "vendor", test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/, priority: 5 },
                { name: "app", test: /[\\/]app[\\/](root\.tsx|components[\\/](app-frame|route-error)\.tsx)$/, priority: 4 },
                { name: "pages", test: /[\\/]app[\\/]routes[\\/](category|keyword|country|tool)\.tsx$/, priority: 3 },
                { name: (id, graph) => (sharedCode.test(id) && !usesPdfLib(id, graph) ? "kit" : null), minShareCount: 30, priority: 2 },
                { name: (id, graph) => (!toolCode.test(id) && usesPdfLib(id, graph) ? "pdf-lib" : null), priority: 1 },
              ],
            },
          },
        },
      },
    },
  },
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
