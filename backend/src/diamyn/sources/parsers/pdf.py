"""Text PDF extraction. Scanned PDFs require an explicit OCR implementation."""

from io import BytesIO

from pypdf import PdfReader

from diamyn.sources.models import Passage


def parse(content: bytes) -> list[Passage]:
    reader = PdfReader(BytesIO(content))
    if reader.is_encrypted or len(reader.pages) > 100:
        raise ValueError("Expected an unencrypted PDF of at most 100 pages")
    result = []
    for index, page in enumerate(reader.pages, 1):
        text = page.extract_text() or ""
        for start in range(0, len(text), 8000):
            result.append(
                Passage(
                    id=str(len(result)),
                    location=f"page {index}, text {start}:{start + 8000}",
                    text=text[start : start + 8000],
                )
            )
    if not result:
        raise ValueError("PDF has no extractable text; OCR is not supported")
    return result
