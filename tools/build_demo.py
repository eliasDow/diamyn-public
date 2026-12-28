"""Package only the sample deck and the Python modules used by the Pages demo."""

import hashlib
import json
import shutil
import ssl
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZIP_DEFLATED, ZipFile

from demo_deck import read_table

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "frontend"
PYODIDE = FRONTEND / "node_modules/pyodide"
SITE = FRONTEND / "dist/demo"


def runtime(target: Path):
    target.mkdir(parents=True, exist_ok=True)
    for name in (
        "pyodide.js",
        "pyodide.asm.js",
        "pyodide.asm.wasm",
        "pyodide-lock.json",
        "python_stdlib.zip",
    ):
        shutil.copyfile(PYODIDE / name, target / name)

    # Resolve transitive wheels from npm's pinned Pyodide release. No runtime CDN.
    version = json.loads((PYODIDE / "package.json").read_text())["version"]
    packages = json.loads((PYODIDE / "pyodide-lock.json").read_text())["packages"]
    pending = {"pydantic", "sqlite3"}
    seen = set()
    cache = FRONTEND / "node_modules/.cache/pyodide" / version
    cache.mkdir(parents=True, exist_ok=True)
    tls = ssl.create_default_context()
    if not tls.get_ca_certs():
        # Some Python.org macOS installations ship without a default CA bundle.
        import certifi

        tls.load_verify_locations(certifi.where())
    while pending:
        key = pending.pop()
        seen.add(key)
        package = packages[key]
        name = package["file_name"]
        path = cache / name
        if not path.exists():
            url = f"https://cdn.jsdelivr.net/pyodide/v{version}/full/{name}"
            with urlopen(url, timeout=45, context=tls) as response:
                path.write_bytes(response.read())
        if hashlib.sha256(path.read_bytes()).hexdigest() != package["sha256"]:
            path.unlink()
            raise ValueError(f"Pyodide checksum mismatch for {name}")
        shutil.copyfile(path, target / name)
        pending.update(dep.replace("_", "-") for dep in package["depends"])
        pending.difference_update(seen)


def bundle():
    source = ROOT / "backend/src"
    with ZipFile(SITE / "demo.zip", "w", ZIP_DEFLATED) as archive:
        for pattern in (
            "__init__.py",
            "contracts.py",
            "api/compatibility.py",
            "jobs/events.py",
            "llm/client.py",
            "llm/output.py",
            "proposals/*.py",
            "proposals/prompts/proposal.txt",
            "sources/models.py",
            "sources/parsers/spreadsheets.py",
            "sources/retrieve.py",
            "storage/*.py",
        ):
            for module in (source / "diamyn").glob(pattern):
                archive.write(module, module.relative_to(source))
        for name in (
            "tools/demo_model.py",
            "tools/demo_deck.py",
            "tools/playground.py",
            "examples/quarterly.pptx",
        ):
            archive.write(ROOT / name, name)
    shutil.copyfile(ROOT / "examples/quarterly.pptx", SITE / "quarterly.pptx")
    (SITE / "table.json").write_text(json.dumps(read_table()["contentRows"]))


if __name__ == "__main__":
    runtime(SITE / "python")
    bundle()
