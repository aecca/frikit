import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: { include: ["app/**/*.test.ts", "worker/**/*.test.ts", "scripts/**/*.test.ts", "sdk/**/*.test.ts"], environment: "node" },
});
