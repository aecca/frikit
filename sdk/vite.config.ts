import { defineConfig } from "vite";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  publicDir: false,
  build: {
    ssr: true,
    outDir: "sdk/dist",
    emptyOutDir: true,
    target: "node22",
    minify: false,
    rolldownOptions: {
      input: { index: "sdk/src/index.ts", cli: "sdk/src/cli.ts", "pdf-worker": "sdk/src/pdf-worker.ts" },
      output: { entryFileNames: "[name].js", chunkFileNames: "[name]-[hash].js" },
      treeshake: { moduleSideEffects: [{ test: /^react$/, external: true, sideEffects: false }] },
    },
  },
});
