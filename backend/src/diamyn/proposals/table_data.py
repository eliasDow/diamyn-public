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
    """Normalize dense COM coordinates or an ordinary matrix without mutation."""
    if not isinstance(content_rows, list):
        raise ValueError("Expected table rows")
    if content_rows and isinstance(content_rows[0], dict):
        rows = _ordered(content_rows, "rowIndex")
        result = [
            [item.get("value", "") for item in _ordered(row["cells"], "columnIndex")]
            for row in rows
        ]
    else:
        if any(not isinstance(row, list) for row in content_rows):
            raise ValueError("Expected a table matrix")
        result = [
            [
                item.get("text", item.get("value", ""))
                if isinstance(item, dict)
                else item
                for item in row
            ]
            for row in content_rows
        ]
    check_dimensions(len(result), max(map(len, result), default=0))
    return result


def _ordered(items: list[dict], index: str) -> list[dict]:
    if not isinstance(items, list) or any(
        not isinstance(item, dict) or type(item.get(index)) is not int for item in items
    ):
        raise ValueError(f"Expected explicit {index} coordinates")
    result = sorted(items, key=lambda item: item[index])
    if [item[index] for item in result] != list(range(len(result))):
        raise ValueError("Table coordinates must be unique, dense, and zero-based")
    return result


def unchanged_grid(table: list[list[Any]]) -> list[list[SuggestionCell]]:
    check_dimensions(len(table), max(map(len, table), default=0))
    return [[cell(value, value) for value in row] for row in table]
