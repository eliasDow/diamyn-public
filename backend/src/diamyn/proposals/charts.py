"""Charts use a category column followed by one numeric column per series."""

import re
from decimal import Decimal, InvalidOperation


def validate(cells: list[list[str]]) -> None:
    if not cells:
        return
    if len(cells[0]) < 2:
        raise ValueError("Chart requires categories and at least one series")
    for row in cells[1:]:
        for value in row[1:]:
            if not value.strip():
                continue
            normalized = value.replace(",", "").strip()
            if not re.fullmatch(r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)", normalized):
                raise ValueError(
                    "Chart values must be finite numbers with explicit units in headers"
                )
            try:
                if not Decimal(normalized).is_finite():
                    raise ValueError("Chart values must be finite")
            except InvalidOperation as error:
                raise ValueError("Invalid chart number") from error
