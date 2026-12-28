"""Apply an operation to a private grid and record the affected coordinates."""

from diamyn.proposals.evidence import AMOUNT
from diamyn.proposals.models import AppendColumn, AppendRow, CellChange, CellEdit
from diamyn.proposals.table_data import check_dimensions


def match_amount_format(original: str, replacement: str) -> str:
    """Match grouping and decimal places without rounding or inferring units."""
    old = AMOUNT.fullmatch(original)
    new = AMOUNT.fullmatch(replacement)
    if (
        not old
        or not new
        or old["currency"] != new["currency"]
        or old["percent"] != new["percent"]
    ):
        return replacement

    integer, _, fraction = new["number"].partition(".")
    digits = integer.replace(",", "")
    if len(digits) > 1 and digits.startswith("0"):
        return replacement  # May be a code with significant leading zeros.
    if "," in old["number"]:
        # Group the original digits directly, without a floating-point conversion.
        groups = [digits[max(0, end - 3) : end] for end in range(len(digits), 0, -3)]
        integer = ",".join(reversed(groups))
    places = len(old["number"].partition(".")[2])
    fraction = fraction.ljust(places, "0")
    amount = integer + ("." + fraction if fraction else "")
    start, end = new.span("number")
    return replacement[:start] + amount + replacement[end:]


def apply(
    cells: list[list[str]],
    change: CellChange | AppendRow | AppendColumn,
    *,
    match_format: bool,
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
        old = cells[row][column]
        new = match_amount_format(old, value.value) if match_format else value.value
        edits.append(
            CellEdit(
                slide_id=change.slide_id,
                shape_id=change.shape_id,
                row=row,
                column=column,
                old_value=old,
                new_value=new,
                evidence_ids=value.evidence_ids,
            )
        )
        cells[row][column] = new
    return edits
