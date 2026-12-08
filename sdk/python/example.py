import sys
from pathlib import Path

from frikit import Frikit, FrikitError

samples = Path(__file__).resolve().parents[2] / "app" / "tools" / "invoice-xml" / "samples"
folder = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else samples

with Frikit(allow=[folder]) as frikit:
    print("server:", frikit.server)
    print("tools:", ", ".join(tool["name"] for tool in frikit.tools()))

    checked = frikit.run("check_peru_ruc", {"numbers": ["20131312955", "20131312956"]})
    print("RUC:", checked["validCount"], "valid,", checked["invalidCount"], "invalid")

    files = sorted(str(path) for path in folder.iterdir() if path.suffix.lower() in (".xml", ".zip"))
    read = frikit.run("read_invoice_xml", {"files": files, "outputs": ["pdf", "xlsx"], "lang": "en"})
    print("invoices:", read["counts"])
    for artifact in read["artifacts"][-2:]:
        print("  wrote", artifact["name"], artifact["size"], "bytes at", artifact["path"])

    first_pdf = next(artifact for artifact in read["artifacts"] if artifact["mimeType"] == "application/pdf")
    smaller = frikit.run(
        "compress_pdf",
        {"file": first_pdf["id"]},
        timeout=120,
        on_progress=lambda value, _message: print(f"  compressing {value:.0%}"),
    )
    print("compress:", smaller["before"], "->", smaller["after"], "bytes,", len(smaller["artifacts"]), "artifact(s)")

    for name, arguments in [
        ("compress_pdf", {"file": first_pdf["id"], "level": "max"}),
        ("compress_pdf", {"file": "/etc/hosts"}),
        ("remove-background", {}),
    ]:
        try:
            frikit.run(name, arguments)
        except FrikitError as error:
            print(f"{name}: {error.code}: {error.message}")
