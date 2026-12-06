# frikit

Browser-only tools for PDFs, images, video, audio, text, calculators, developer utilities, and Latin American documents. Files stay on your device; heavy work runs locally with WebAssembly, WebCodecs, and ONNX models, with offline support after first visit.

Live at [frikit.app](https://frikit.app) in Spanish (`/`), Portuguese (`/pt`), and English (`/en`).

## Run locally

Requires Node 26 (LTS) and `pnpm`.

```bash
pnpm install
pnpm dev
```

The first `pnpm dev` (or `pnpm build`) downloads and verifies the third-party models and WASM binaries pinned in `vendor.json` into `public/vendor/`. You can also fetch them on their own with `pnpm vendor`.

## Test

```bash
pnpm typecheck
pnpm test
```

Run a single test file from the repository root:

```bash
pnpm test app/tools/ruc/logic.test.ts
```

## Production build

```bash
pnpm build
pnpm serve
```

`pnpm build` prerenders every route into `build/client/` along with `sitemap.xml`, `sw.js`, and `404.html`. `pnpm serve` previews it on `http://localhost:5734` (`PORT=8080 pnpm serve` to change the port) with the `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers needed by multi-threaded WASM.

If you want Chrome's WebMCP origin trial header in the build, set `VITE_WEBMCP_TRIAL` before building.

## For AI agents

[`/llms.txt`](https://frikit.app/llms.txt) and [`/tools.json`](https://frikit.app/tools.json) list every tool. In browsers with WebMCP, every page registers `plan_task`, `find_tools` and `open_tool`, and each tool adds its own.

The [frikit skill](skills/frikit/SKILL.md) tells an agent when to send someone to frikit and how to use those tools. Install it with:

```bash
npx skills add aecca/frikit
```

The site also publishes it at [`/.well-known/agent-skills/index.json`](https://frikit.app/.well-known/agent-skills/index.json).

## License

[AGPL-3.0-only](LICENSE)
