"""Apply an operation to a private grid and record the affected coordinates."""

from diamyn.proposals.models import AppendColumn, AppendRow, CellChange, CellEdit
from diamyn.proposals.table_data import check_dimensions


def apply(
    cells: list[list[str]], change: CellChange | AppendRow | AppendColumn
) -> list[CellEdit]:
    height = len(cells)
    width = len(cells[0]) if cells else 0
    if isinstance(change, CellChange):
        if change.row >= height or change.column >= width:
            raise ValueError("Cell target is outside the selected table")
        positions = [(change.row, change.column, change.replacement)]
    elif isinstance(change, AppendRow):
        if width == 0 or len(change.values) != width:
            raise ValueError("Appended row must match the table width")
        check_dimensions(height + 1, width)
        cells.append([""] * width)
        positions = [(height, i, value) for i, value in enumerate(change.values)]
    else:
        if height == 0 or len(change.values) != height:
            raise ValueError("Appended column must match the table height")
        check_dimensions(height, width + 1)
        for row in cells:
            row.append("")
        positions = [(i, width, value) for i, value in enumerate(change.values)]

    edits = []
    for row, column, value in positions:
        edits.append(
            CellEdit(
                slide_id=change.slide_id,
                shape_id=change.shape_id,
                row=row,
                column=column,
                old_value=cells[row][column],
                new_value=value.value,
                evidence_ids=value.evidence_ids,
            )
        )
        cells[row][column] = value.value
    return edits
