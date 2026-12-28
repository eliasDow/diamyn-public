"""Charts use a category column followed by one numeric column per series."""

import math
import re

NUMBER = re.compile(
    r"[+-]?(?:(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.[0-9]*)?|\.[0-9]+)"
)


def validate(cells: list[list[str]]) -> None:
    if not cells:
        return
    if len(cells[0]) < 2:
        raise ValueError("Chart requires categories and at least one series")
    for row in cells[1:]:
        for value in row[1:]:
            if not value.strip():
                continue
            amount = value.strip()
            if not NUMBER.fullmatch(amount) or not math.isfinite(
                float(amount.replace(",", ""))
            ):
                raise ValueError(
                    "Chart values must be finite numbers with explicit units in headers"
                )
