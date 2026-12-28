"""Extract addressable cells without executing formulas or macros."""

import csv
import io
import zipfile

from diamyn.sources.models import Passage


def parse(content: bytes, extension: str) -> list[Passage]:
    result = []

    def add(location, value):
        if value is None or str(value).strip() == "":
            return
        if len(result) >= 10_000:
            raise ValueError("Source exceeds 10,000 nonempty cells")
        result.append(Passage(id=str(len(result)), location=location, text=str(value)))

    if extension == ".csv":
        for row_index, row in enumerate(
            csv.reader(io.StringIO(content.decode("utf-8-sig"))), 1
        ):
            for column, value in enumerate(row, 1):
                add(f"Sheet1!R{row_index}C{column}", value)
    else:
        from openpyxl import load_workbook

        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            if sum(item.file_size for item in archive.infolist()) > 50_000_000:
                raise ValueError("Expanded workbook exceeds 50 MB")
        workbook = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        try:
            for sheet in workbook:
                if (sheet.max_row or 0) * (sheet.max_column or 0) > 100_000:
                    raise ValueError("Worksheet dimensions exceed extraction limit")
                for row in sheet.iter_rows():
                    for cell in row:
                        add(f"{sheet.title}!{cell.coordinate}", cell.value)
        finally:
            workbook.close()
    return result
