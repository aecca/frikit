# Frikit

80 free, open-source tools that run entirely in your browser — PDFs, images, video, audio, text, calculators, Latin American document validators/XML invoices, generators, and developer utilities. Nothing is uploaded; heavy processing runs locally via WebAssembly, WebCodecs, and on-device ONNX models, with offline support via a service worker.

Available in Spanish (`/`), Portuguese (`/pt`), and English (`/en`).

## Prerequisites

- **Node.js** 24 or newer
- **pnpm** (e.g. `corepack enable`)

## Setup

Install dependencies:

```bash
pnpm install
```

## Run locally (development)

```bash
pnpm dev
```

On first run, `pnpm dev` runs `scripts/vendor.mjs` to download, SHA-256 verify, and chunk the pinned third-party model/WASM assets listed in `vendor.json` into `public/vendor/` (cached in `.cache/vendor/`), then starts the Vite + React Router dev server with the `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers required for multi-threaded WebAssembly.

## Test and typecheck

Run TypeScript type generation and typechecking:

```bash
pnpm typecheck
```

Run the full Vitest test suite:

```bash
pnpm test
```

Run a specific test file (always from the repository root):

```bash
pnpm test app/tools/ruc/logic.test.ts
```

## Production build and local preview

Build the static prerendered site into `build/client/`:

```bash
pnpm build
```

This verifies vendor files, prerenders all routes (`es`, `pt`, `en`), and runs `scripts/postbuild.mjs` to generate `sitemap.xml`, `sw.js`, and `404.html`.

Serve the production build locally (includes required COOP/COEP headers):

```bash
pnpm serve
```

By default, this listens on `http://localhost:5734`. You can change the port with `PORT`:

```bash
PORT=8080 pnpm serve
```

## Additional scripts & options

- `pnpm vendor` — download and verify external vendor assets from `vendor.json` without starting the server or building.
- `VITE_WEBMCP_TRIAL` — optional environment variable to include a Chrome WebMCP origin trial token `<meta>` tag at build time.

## Project layout

- `app/tools/<id>/` — self-contained tools (`tool.ts` metadata, `ui.tsx` interface, `logic.ts` pure logic, `logic.test.ts` tests, optional `agent.ts` WebMCP adapter).
- `app/i18n/{es,pt,en}.ts` — centralized translations split per language route (`app/routes/{es,pt,en}.tsx`).
- `app/components/` — shared app shell (`AppFrame`, `Sidebar`, `Hero`, `ToolPalette`, `FileDrop`, etc.).
- `app/lib/` — shared utilities (PDF, media, image codecs, registry, vendor loader, offline shelf).
- `scripts/` — vendor fetcher (`vendor.mjs`), post-build sitemap/service-worker generator (`postbuild.mjs`), and local static preview server (`serve.mjs`).

## License

Licensed under the [AGPL-3.0-only](LICENSE) license.
