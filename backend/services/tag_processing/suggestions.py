"""Turn proposed updates into a review grid while preserving authoritative old values."""

from typing import Any

from .tables import (
    SuggestionCell,
    cell,
    check_dimensions,
    content_rows_to_table,
    unchanged_grid,
)


def create_unchanged_suggestions(shape: dict[str, Any]) -> list[list[SuggestionCell]]:
    return unchanged_grid(
        content_rows_to_table(shape.get("contentRows", shape.get("content", [])))
    )


def _position(update: dict[str, Any]) -> tuple[int, int]:
    row, column = update.get("row", 0), update.get("column", 0)
    if type(row) is not int or type(column) is not int or row < 0 or column < 0:
        raise ValueError("Update positions must be non-negative integers")
    return row, column


def _citation(update: dict[str, Any]) -> str | None:
    return update.get("citation") or update.get("source_reference")


def convert_table_updates_to_suggestions(
    updates: list[dict[str, Any]],
    new_columns: list[dict[str, Any]] | None,
    table_2d: list[list[Any]],
    updated_table: list[list[Any]] | None = None,
) -> list[list[SuggestionCell]]:
    original_width = max(map(len, table_2d), default=0)
    if updated_table and len(updated_table[0]) < original_width:
        return build_suggestions_from_updated_table(updated_table, table_2d, updates)

    positions = [_position(update) for update in updates]
    columns = new_columns or []
    row_count = max(
        len(table_2d),
        max((row + 1 for row, _ in positions), default=0),
        max((len(column.get("data", [])) + 1 for column in columns), default=0),
    )
    column_count = max(
        original_width + len(columns),
        max((column + 1 for _, column in positions), default=0),
    )
    check_dimensions(row_count, column_count)
    grid = unchanged_grid(table_2d)
    grid.extend([] for _ in range(row_count - len(grid)))
    for row in grid:
        row.extend(cell() for _ in range(column_count - len(row)))

    # Explicit columns occupy the columns immediately after the original table.
    # Positional cell updates may refine them, but must not duplicate them.
    for offset, column in enumerate(columns):
        index = original_width + offset
        citation = _citation(column)
        grid[0][index] = cell(
            column.get("header", f"Column {index + 1}"), citation=citation
        )
        for row, value in enumerate(column.get("data", []), start=1):
            grid[row][index] = cell(value, citation=citation)

    for update, (row, column) in zip(updates, positions):
        # The selected document is the source of truth for oldValue.
        grid[row][column] = cell(
            update.get("new_value", ""),
            grid[row][column]["oldValue"],
            _citation(update),
        )
    return grid


def build_suggestions_from_updated_table(
    updated_table: list[list[Any]],
    original_table: list[list[Any]],
    updates: list[dict[str, Any]],
) -> list[list[SuggestionCell]]:
    """Align removed columns by unique header names rather than shifted indices."""
    check_dimensions(len(updated_table), max(map(len, updated_table), default=0))
    update_map = {_position(update): update for update in updates}
    original_headers = original_table[0] if original_table else []
    updated_headers = updated_table[0] if updated_table else []
    mapping = {
        column: original_headers.index(header)
        for column, header in enumerate(updated_headers)
        if original_headers.count(header) == 1
    }
    result = []
    for row_index, row in enumerate(updated_table):
        result_row = []
        for column_index, value in enumerate(row):
            original_column = mapping.get(column_index)
            old_value = ""
            if (
                original_column is not None
                and row_index < len(original_table)
                and original_column < len(original_table[row_index])
            ):
                old_value = original_table[row_index][original_column]
            result_row.append(
                cell(
                    value,
                    old_value,
                    _citation(update_map.get((row_index, column_index), {})),
                )
            )
        result.append(result_row)
    return result


def convert_adder_results_to_suggestions(
    new_rows: list[dict[str, Any]],
    new_columns: list[dict[str, Any]],
    updated_rows: list[dict[str, Any]],
    table_2d: list[list[Any]],
    shape_data: dict[str, Any],
) -> list[list[SuggestionCell]]:
    """Apply keyed row updates, then append rows and columns in source order."""
    check_dimensions(
        max(1 if new_columns else 0, len(table_2d) + len(new_rows)),
        max(
            max(map(len, table_2d), default=0),
            max((len(row.get("data", [])) for row in new_rows), default=0),
        )
        + len(new_columns),
    )
    grid = unchanged_grid(table_2d)
    for update in updated_rows:
        position = update.get("update_position", {})
        if position.get("method", "update_by_key") != "update_by_key":
            continue
        key_column = position.get("key_column", 0)
        if type(key_column) is not int or key_column < 0:
            raise ValueError("Key column must be a non-negative integer")
        for row in grid[1:]:
            if key_column < len(row) and row[key_column]["value"] == str(
                update.get("key_value", "")
            ):
                for index, value in enumerate(update.get("data", [])[: len(row)]):
                    row[index] = cell(value, row[index]["oldValue"], _citation(update))
                break
    for row in new_rows:
        grid.append(
            [cell(value, citation=_citation(row)) for value in row.get("data", [])]
        )
    for column in new_columns:
        if not grid:
            grid.append([])
        grid[0].append(cell(column.get("header", ""), citation=_citation(column)))
        values = column.get("data", [])
        for index, row in enumerate(grid[1:]):
            row.append(
                cell(
                    values[index] if index < len(values) else "",
                    citation=_citation(column),
                )
            )
    check_dimensions(len(grid), max(map(len, grid), default=0))
    return grid
