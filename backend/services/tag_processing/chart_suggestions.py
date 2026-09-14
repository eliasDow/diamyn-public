"""Adapt compact and mapped chart data to the common suggestion grid."""

import re
from typing import Any

from .tables import SuggestionCell, cell, check_dimensions, display_value


def _value_at(row: list[Any], column: int | None) -> str:
    value = (
        display_value(row[column])
        if column is not None and 0 <= column < len(row)
        else ""
    )
    # Remove grouping commas only from numeric strings, never from category text.
    return (
        value.replace(",", "")
        if re.fullmatch(r"[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?", value)
        else value
    )


def build_suggestions_from_compact(
    categories: list[Any], series_list: list[dict[str, Any]], citation: str
) -> list[list[SuggestionCell]]:
    check_dimensions(len(categories) + 1, len(series_list) + 1)
    result = [
        [
            cell("Category"),
            *(cell(series.get("name", "Series")) for series in series_list),
        ]
    ]
    for index, category in enumerate(categories):
        result.append(
            [
                cell(category, citation=citation),
                *(
                    cell(_value_at(series.get("values", []), index), citation=citation)
                    for series in series_list
                ),
            ]
        )
    return result


def build_standard_suggestions(
    rows: list[list[str]],
    series_names: list[str],
    series_to_col_idx: dict[str, int],
    category_idx: int,
    category_column: str,
    citation: str,
) -> list[list[SuggestionCell]]:
    check_dimensions(len(rows) + 1, len(series_names) + 1)
    result = [[cell(name, name) for name in [category_column, *series_names]]]
    for row in rows:
        category = row[category_idx] if 0 <= category_idx < len(row) else ""
        result.append(
            [
                cell(category, citation=citation),
                *(
                    cell(_value_at(row, series_to_col_idx.get(name)), citation=citation)
                    for name in series_names
                ),
            ]
        )
    return result


def build_transposed_suggestions(
    rows: list[list[str]],
    series_names: list[str],
    series_to_col_idx: dict[str, int],
    category_idx: int,
    citation: str,
) -> list[list[SuggestionCell]]:
    check_dimensions(len(series_names) + 1, len(rows) + 1)
    result = [
        [
            cell(),
            *(
                cell(
                    row[category_idx] if 0 <= category_idx < len(row) else "",
                    citation=citation,
                )
                for row in rows
            ),
        ]
    ]
    for name in series_names:
        result.append(
            [
                cell(name, name),
                *(
                    cell(_value_at(row, series_to_col_idx.get(name)), citation=citation)
                    for row in rows
                ),
            ]
        )
    return result
