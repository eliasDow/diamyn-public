"""Apply validated candidate operations to a copy of the selected table."""

from diamyn.proposals.models import AppendColumn, AppendRow, CellChange
from diamyn.proposals.table_data import check_dimensions


def apply(cells: list[list[str]], change: CellChange | AppendRow | AppendColumn):
    height, width = len(cells), len(cells[0]) if cells else 0
    if isinstance(change, CellChange):
        if change.row >= height or change.column >= width:
            raise ValueError("Cell target is outside the selected table")
        cells[change.row][change.column] = change.replacement.value
    elif isinstance(change, AppendRow):
        if width == 0 or len(change.values) != width:
            raise ValueError("Appended row must match the table width")
        check_dimensions(height + 1, width)
        cells.append([value.value for value in change.values])
    else:
        if height == 0 or len(change.values) != height:
            raise ValueError("Appended column must match the table height")
        check_dimensions(height, width + 1)
        for row, value in zip(cells, change.values):
            row.append(value.value)
