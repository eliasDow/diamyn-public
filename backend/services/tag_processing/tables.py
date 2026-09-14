"""Shared, dependency-free representations of PowerPoint table content."""

from typing import Any, TypedDict

MAX_TABLE_CELLS = 10_000
MAX_CELL_CHARACTERS = 10_000


class SuggestionCell(TypedDict):
    value: str
    oldValue: str
    citation: str | None


def display_value(value: Any) -> str:
    text = "" if value is None else str(value)
    if len(text) > MAX_CELL_CHARACTERS:
        raise ValueError("Cell value exceeds the supported length")
    return text


def cell(
    value: Any = "", old_value: Any = "", citation: str | None = None
) -> SuggestionCell:
    """A citation is an optional source reference, never a fabricated default."""
    if citation is not None and not isinstance(citation, str):
        raise ValueError("Citation must be a string or null")
    if citation is not None and len(citation) > MAX_CELL_CHARACTERS:
        raise ValueError("Citation exceeds the supported length")
    return {
        "value": display_value(value),
        "oldValue": display_value(old_value),
        "citation": citation or None,
    }


def check_dimensions(rows: int, columns: int) -> None:
    if (
        type(rows) is not int
        or type(columns) is not int
        or rows < 0
        or columns < 0
        or max(rows, columns, rows * columns) > MAX_TABLE_CELLS
    ):
        raise ValueError("Table dimensions exceed the supported limit")


def content_rows_to_table(content_rows: list[Any]) -> list[list[Any]]:
    """Normalize COM rows, ordinary matrices, and single-column input without mutation."""
    result = []
    for row in content_rows:
        if isinstance(row, dict) and "cells" in row:
            values = [
                item.get("value", "")
                for item in sorted(
                    row["cells"], key=lambda item: item.get("columnIndex", 0)
                )
            ]
        elif isinstance(row, list):
            values = [
                item.get("text", item.get("value", ""))
                if isinstance(item, dict)
                else item
                for item in row
            ]
        else:
            values = [row]
        result.append(values)
    check_dimensions(len(result), max(map(len, result), default=0))
    return result


def unchanged_grid(table: list[list[Any]]) -> list[list[SuggestionCell]]:
    check_dimensions(len(table), max(map(len, table), default=0))
    return [[cell(value, value) for value in row] for row in table]
