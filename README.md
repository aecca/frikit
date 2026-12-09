# frikit

**120+ free tools that run in your browser. Your files never leave your device.**

Edit and sign PDFs, compress photos, remove backgrounds, trim video, transcribe audio and open e-invoices from Peru, Mexico, Colombia, Brazil, Chile and Ecuador. No sign-up, no uploads, no watermarks.

**[Open frikit.app](https://frikit.app)** in [Spanish](https://frikit.app), [Portuguese](https://frikit.app/pt) or [English](https://frikit.app/en).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/home-dark.webp">
  <img src="docs/screenshots/home.webp" alt="The frikit home page: a box to type what you need or drop a file, and the nine tool categories.">
</picture>

## Why frikit

- **Nothing gets uploaded.** Every tool runs on your device with WebAssembly, WebCodecs and on-device AI models, so private documents stay private.
- **Say what you need.** Type "merge these PDFs and compress them under 2 MB" and frikit lines up the tools in order. Drop any file and it shows what you can do with it.
- **Works offline.** Tools you have opened keep working without a connection.
- **Built for Latin America.** Read SUNAT, SAT (CFDI), DIAN, NF-e, SII and SRI e-invoices, validate IDs and bank account numbers from eight countries, and work out net salary, VAT and business days.
- **Keyboard-friendly.** ⌘K finds a tool, ⌘Enter runs it and `?` lists every shortcut (Ctrl on Windows and Linux).
- **Ready for AI agents.** Every page exposes its tools through WebMCP, and the site publishes `llms.txt`, `tools.json` and an agent skill.
- **Free and open source,** in Spanish, Portuguese and English.

## A quick look

**Say what you need.** A plain request becomes a plan you can start with one click.

![Typing "merge these PDFs and compress them under 2 MB" suggests Merge PDF, then Compress PDF under 2 MB.](docs/screenshots/ask.webp)

**Edit PDFs without uploading them.** Add text, highlight, redact, draw, sign, rotate and insert pages.

![The PDF editor with an eight-page sales report open on its chart page.](docs/screenshots/pdf-editor.webp)

**Open e-invoices from their XML.** Turn SUNAT, SAT, DIAN, NF-e, SII and SRI files into a readable invoice, a PDF or an Excel sheet.

![A Colombian DIAN invoice opened from its XML, with issuer, customer and items.](docs/screenshots/e-invoice.webp)

## What's inside

| Category | Including |
| --- | --- |
| PDF | edit, merge, split, compress, sign, OCR, PDF to Word and Excel |
| Images | compress, remove background, HEIC to JPG, upscale, passport photos |
| Video and audio | compress, trim and convert video, video to GIF or MP3, transcribe, remove noise |
| Text | Markdown and LaTeX editor, word counter, OCR, compare text |
| Data and files | CSV and Excel viewer, JSON, YAML and TOML, ZIP, GeoJSON and GPX maps |
| Calculators | scientific, graphing, percentage, VAT, loans, net salary, compound interest |
| Documents | invoices and quotes, resumes, e-invoice XML, ID validators |
| Generators | QR codes, WhatsApp links, barcodes, passwords, email signatures |
| Developers | JSON formatter, SQLite explorer, diagrams, regex, JWT, SEO audits |

[`tools.json`](https://frikit.app/tools.json) lists every tool with its description.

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

`pnpm build` prerenders every route into `build/client/` along with `sitemap.xml`, `sw.js`, and `404.html`. `pnpm serve` previews it on `http://localhost:5734` (`PORT=8080 pnpm serve` to change the port) with the headers from `build/client/_headers`, applied the way Cloudflare does: the security headers and the `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` needed by multi-threaded WASM.

If you want Chrome's WebMCP origin trial header in the build, set `VITE_WEBMCP_TRIAL` before building.

## Usage counts

frikit counts, per day, how many people open each tool and how many use it, with their language and country. It sets no cookies, keeps no IP addresses and never sends what someone types or opens in a tool. The Worker adds the counts to a D1 database bound as `USAGE`, with the table in `worker/usage.sql`. Without that binding it counts nothing.

To see the last 30 days:

```bash
node scripts/usage.mjs 30
```

## For AI agents

[`/llms.txt`](https://frikit.app/llms.txt) and [`/tools.json`](https://frikit.app/tools.json) list every tool. In browsers with WebMCP, every page registers `plan_task`, `find_tools` and `open_tool`, and each tool adds its own. To try it in Chrome 149 or newer, turn on `chrome://flags/#enable-webmcp-testing`.

The [frikit skill](skills/frikit/SKILL.md) tells an agent when to send someone to frikit and how to use those tools. Install it with:

```bash
npx skills add aecca/frikit
```

The site also publishes it at [`/.well-known/agent-skills/index.json`](https://frikit.app/.well-known/agent-skills/index.json).

## Country data

The holidays, VAT rates, tax tables, labor rules and file limits behind the country tools are plain JSON in [`data/`](data/README.md). Each value links to the law or official page that sets it and says when it was checked. The site serves the same files at [`/data/index.json`](https://frikit.app/data/index.json), open to any app. To fix a value, see [CONTRIBUTING.md](CONTRIBUTING.md#country-data).

## Contributing

Bug reports, tool requests and pull requests are welcome, including code written with AI. Two rules come first:

- **You answer for what you send.** Read it, run it and be ready to explain every line.
- **No AI co-authors.** Commits and pull requests credit people only: no `Co-Authored-By` trailers or "Generated with" lines for agents or tools.

The rest is in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[AGPL-3.0-only](LICENSE)
