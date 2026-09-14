import csv
import io
from typing import Optional

try:
    import openpyxl
except ImportError:
    openpyxl = None


def xlsx_to_csv(file_stream, sheet_name: Optional[str] = None) -> str:
    """
    Convert an XLSX file (as file-like object or bytes) to CSV string.
    Uses the first sheet by default, or a named sheet if specified.
    If the active sheet is empty, tries to find a non-empty sheet.
    """
    if openpyxl is None:
        raise ImportError("openpyxl is required for XLSX to CSV conversion")
    if hasattr(file_stream, "seek"):
        file_stream.seek(0)

    # Don't use read_only mode as it has issues with iterator reuse
    wb = openpyxl.load_workbook(file_stream, data_only=True)

    # Select the worksheet
    if sheet_name and sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
    else:
        ws = wb.active

        # Check if active sheet has data by looking at dimensions
        if ws.max_row is None or ws.max_row == 0:
            for name in wb.sheetnames:
                test_ws = wb[name]
                if test_ws.max_row and test_ws.max_row > 0:
                    ws = test_ws
                    break

    output = io.StringIO()
    writer = csv.writer(output, quoting=csv.QUOTE_MINIMAL)
    for row in ws.iter_rows(values_only=True):
        # Skip completely empty rows
        if all(v is None for v in row):
            continue
        writer.writerow([v if v is not None else "" for v in row])

    result = output.getvalue()

    # Close workbook to free resources
    wb.close()

    return result
