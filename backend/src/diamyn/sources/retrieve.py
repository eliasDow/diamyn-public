"""Read cited passages from selected, immutable source versions."""

import json
import re
from collections.abc import Iterable

from diamyn.sources.models import Passage, Source

SHEET_CELL = re.compile(r"(.+)!(?:R(\d+)C\d+|[A-Z]+(\d+))$")
MAX_EVIDENCE_CHARS = 120_000


def matching_passages(source: Source, query: str) -> Iterable[Passage]:
    if not query:
        return source.passages

    term = query.casefold()
    if not source.name.lower().endswith((".csv", ".xlsx")):
        return [p for p in source.passages if term in p.text.casefold()]

    # A metric name and its value usually live in different cells. Keep the
    # matching rows with the first populated row of each matching sheet.
    rows: dict[tuple[str, str], list[Passage]] = {}
    headers: dict[str, str] = {}
    for passage in source.passages:
        match = SHEET_CELL.fullmatch(passage.location)
        if not match:
            raise ValueError("Unknown spreadsheet location")
        sheet, csv_row, excel_row = match.groups()
        row = csv_row or excel_row
        headers.setdefault(sheet, row)
        rows.setdefault((sheet, row), []).append(passage)

    hits = {
        key
        for key, cells in rows.items()
        if any(term in cell.text.casefold() for cell in cells)
    }
    selected = hits | {(sheet, headers[sheet]) for sheet, _ in hits}
    return (cell for key in rows if key in selected for cell in rows[key])


def retrieve(sources: Iterable[Source], query: str = "") -> dict[str, dict[str, str]]:
    evidence = {}
    size = 0
    for source in sources:
        for passage in matching_passages(source, query):
            reference = f"{source.id}:{passage.id}"
            item = {
                "document_id": source.id,
                "version": source.version,
                "name": source.name,
                "location": passage.location,
                "text": passage.text,
            }
            size += len(reference) + len(json.dumps(item))
            if size > MAX_EVIDENCE_CHARS:
                raise ValueError(
                    "Selected evidence exceeds context budget. Narrow the search or choose smaller sources."
                )
            evidence[reference] = item
    return evidence
