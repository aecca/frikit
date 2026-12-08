# frikit tools for apps and agents

A preview of frikit's tools outside the browser: a TypeScript library, a local MCP server and a Python client. They run the same code as [frikit.app](https://frikit.app), on this computer, and upload nothing.

| Tool | What it does | Needs |
| --- | --- | --- |
| `check_peru_ruc` | Checks up to 5000 Peruvian RUC numbers. | — |
| `read_invoice_xml` | Reads e-invoice XML and ZIP files from Peru, Mexico, Colombia, Brazil, Chile and Ecuador; can write a PDF per invoice and one Excel workbook. | `pdf-lib`, `fflate` |
| `compress_pdf` | Makes a PDF smaller with MuPDF, in a worker thread. | `mupdf`, `@jsquash/jpeg`, `@jsquash/resize` |
| `find_tools` | Searches all of frikit's tools. The ones not listed here run in a browser, and it gives their link. | — |

## Build

Node.js 22 or newer.

```bash
pnpm install
pnpm build:sdk
```

That writes `sdk/dist`: `index.js` (the library), `cli.js` (the MCP server) and `pdf-worker.js`.

## Files

- Tools read files by path, only inside the folders given with `--allow` (or `allow`). By default that's the folder the server starts in.
- Files a tool writes go to `--out`, or to a temporary folder that is deleted when the server exits.
- Each written file comes back as an artifact: `id`, `name`, `mimeType`, `size`, `sha256`, `path` and `uri`. Pass the `id` as a file to another tool to chain them.
- Over MCP, a result carries the JSON and a `resource_link` per artifact, not the file's bytes. A client can still fetch up to 32 MB with `resources/read`.

## MCP

`frikit-mcp` speaks MCP over stdio with the official TypeScript SDK (`@modelcontextprotocol/server`): the 2026-07-28 revision (`server/discover`, no session) and the 2025-11-25 to 2024-10-07 ones (`initialize`). The first message picks the revision for the whole connection.

```json
{
  "mcpServers": {
    "frikit": {
      "command": "node",
      "args": ["/path/to/frikit/sdk/dist/cli.js", "--allow", "/Users/you/Documents", "--out", "/Users/you/Documents/frikit"]
    }
  }
}
```

With Claude Code:

```bash
claude mcp add frikit -- node /path/to/frikit/sdk/dist/cli.js --allow ~/Documents
```

Options: `--allow <folder>` (repeatable), `--out <folder>`, `--timeout <seconds>`, `--version`.

## TypeScript

```ts
import { createFrikit, FrikitError } from "./sdk/dist/index.js";

const frikit = await createFrikit({ allow: ["./invoices"] });
try {
  const read = await frikit.run("read_invoice_xml", { files: ["./invoices/march.zip"], outputs: ["pdf"] });
  const smaller = await frikit.run("compress_pdf", { file: read.artifacts[0].id }, { onProgress: (value) => console.log(value) });
} catch (error) {
  if (error instanceof FrikitError) console.error(error.code, error.message, error.details);
} finally {
  await frikit.close();
}
```

`run` takes `signal` to cancel and `timeoutMs`; every tool also has its own limit in `tools()`.

## Python

Python 3.9 or newer, standard library only. It starts `frikit-mcp` with Node and talks MCP to it, so the tools are the same ones.

```python
from frikit import Frikit, FrikitError

with Frikit(allow=["./invoices"]) as frikit:
    read = frikit.run("read_invoice_xml", {"files": ["./invoices/march.zip"], "outputs": ["pdf"]})
    smaller = frikit.run("compress_pdf", {"file": read["artifacts"][0]["id"]}, timeout=120,
                         on_progress=lambda value, message: print(f"{value:.0%}"))
```

`python3 sdk/python/example.py` runs a longer example on the invoice samples. `FRIKIT_NODE` picks the Node binary and `FRIKIT_MCP_COMMAND` replaces the whole command. Progress callbacks run on the client's reader thread. A timeout or Ctrl+C sends `notifications/cancelled`, which stops the tool.

## Errors

Every failure has a `code`: `invalid_input`, `not_found`, `not_allowed`, `too_large`, `unavailable`, `broken_file`, `encrypted`, `timeout`, `cancelled` or `failed`, plus a message and details. Over MCP, tool failures are results with `isError` and the error in `_meta["app.frikit/error"]`; an unknown tool is a `-32602` error whose `data` has the same fields. A tool that only runs in a browser answers `unavailable` with its link.

## Check it

```bash
pnpm test
node sdk/scripts/fixtures.mjs /tmp/frikit-bench
sandbox-exec -p '(version 1)(allow default)(deny network*)' python3 sdk/python/example.py
```

The last line (macOS) runs the Python example with the network blocked.
