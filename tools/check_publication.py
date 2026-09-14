"""Check the curated source tree for accidentally included credential artifacts.

This deliberately reports paths and rule names, never matched secret values.
It is a source-tree check, not a Git-history or dependency vulnerability audit.
"""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
IGNORED = {
    ".git",
    "node_modules",
    ".venv",
    ".diamyn-data",
    "__pycache__",
    ".pytest_cache",
    ".ruff_cache",
    "dist",
    "coverage",
    "bin",
    "obj",
    "packages",
}
FORBIDDEN_SUFFIXES = {".pfx", ".p12", ".pem", ".key", ".exe", ".msi"}
PATTERNS = {
    "private key": re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
    "provider key": re.compile(
        r"\b(?:AIza[\w-]{35}|sk-(?:proj-|or-v1-)[A-Za-z0-9_-]{24,})\b"
    ),
    "GitHub token": re.compile(
        r"\b(?:ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b"
    ),
    "service account": re.compile(r'"type"\s*:\s*"service_account"'),
}


def check():
    failures = []
    checked = 0
    for path in ROOT.rglob("*"):
        relative = path.relative_to(ROOT)
        if any(part in IGNORED for part in relative.parts) or not path.is_file():
            continue
        if path.suffix.lower() in FORBIDDEN_SUFFIXES or path.name == "users.json":
            failures.append(f"{relative}: excluded artifact")
            continue
        if path.name.startswith(".env") and path.name != ".env.example":
            # Local configuration is permitted only if Git ignores it. Never print it.
            continue
        try:
            content = path.read_text()
        except UnicodeDecodeError:
            continue
        checked += 1
        for name, pattern in PATTERNS.items():
            if pattern.search(content):
                failures.append(f"{relative}: {name}")
    for failure in failures:
        print(failure)
    print(f"Checked {checked} text files; {len(failures)} findings.")
    return bool(failures)


if __name__ == "__main__":
    raise SystemExit(check())
