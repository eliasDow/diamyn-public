"""Check files visible to Git. Report paths and rule names only."""

import os
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BUILD_DIRS = {
    "node_modules",
    ".venv",
    "venv",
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
EXCLUDED = {
    ".pfx",
    ".p12",
    ".pem",
    ".key",
    ".exe",
    ".msi",
    ".dll",
    ".vsto",
    ".pyc",
    ".sqlite",
    ".sqlite3",
    ".db",
    ".log",
}
PATTERNS = {
    "private key": re.compile(
        r"-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----"
    ),
    "provider key": re.compile(
        r"\b(?:AIza[\w-]{35}|sk-(?:proj-|or-v1-)[A-Za-z0-9_-]{24,})\b"
    ),
    "GitHub token": re.compile(
        r"\b(?:ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b"
    ),
    "service account": re.compile(r'"type"\s*:\s*"service_account"'),
}


def excluded(path: Path) -> bool:
    name = path.name.lower()
    return (
        (name.startswith(".env") and name != ".env.example")
        or name == "users.json"
        or (name.endswith(".json") and "service-account" in name)
        or path.suffix.lower() in EXCLUDED
        or re.search(r"\.(?:db|sqlite3?)-(?:wal|shm|journal)$", name) is not None
        or any(part.lower() in BUILD_DIRS for part in path.parts[:-1])
    )


def files(root: Path):
    # --exclude-standard applies to untracked files. A force-added .env still appears.
    output = subprocess.check_output(
        ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
        cwd=root,
    )
    return [Path(os.fsdecode(name)) for name in output.split(b"\0") if name]


def check(root: Path = ROOT) -> bool:
    failures = []
    checked = 0
    for relative in files(root):
        path = root / relative
        if path.is_symlink() or excluded(relative):
            failures.append(f"{relative}: excluded artifact")
            continue
        if not path.is_file():
            continue
        try:
            content = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        checked += 1
        for name, pattern in PATTERNS.items():
            if pattern.search(content):
                failures.append(f"{relative}: {name}")
    for failure in failures:
        print(failure)
    print(f"Checked {checked} text files. Found {len(failures)} issues.")
    return bool(failures)


if __name__ == "__main__":
    raise SystemExit(check())
