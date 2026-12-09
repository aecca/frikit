# frikit for Python

Run [frikit](https://frikit.app)'s tools from Python: read e-invoice XML from Latin America, compress PDFs, check tax IDs and more. They run on this computer and upload nothing.

```python
from frikit import Frikit

with Frikit(allow=["./invoices"]) as frikit:
    read = frikit.run("read_invoice_xml", {"files": ["./invoices/march.zip"], "outputs": ["pdf"]})
    print(read["counts"])
```

The client talks to frikit's MCP server, which needs Node.js 22 or newer. It uses `frikit-mcp` if it's installed (`npm install -g frikit`); if not, it runs it with `npx`, which downloads it from npm the first time. `FRIKIT_MCP_COMMAND` replaces that command and `FRIKIT_NODE` picks the Node binary.

`frikit.tools()` lists every tool with its input and output schemas. Errors, progress and cancelling are explained in the [SDK README](https://github.com/aecca/frikit/tree/main/sdk#readme).

Python 3.9 or newer, standard library only. License: AGPL-3.0-only.
