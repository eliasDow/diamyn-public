"""One ingestion path shared by uploads and compatibility requests."""

from pathlib import Path
from xml.etree.ElementTree import ParseError
from zipfile import BadZipFile

from openpyxl.utils.exceptions import InvalidFileException
from pypdf.errors import PyPdfError

from diamyn.sources.models import Passage
from diamyn.sources.parsers import pdf, spreadsheets
from diamyn.storage.documents import Documents


class Ingest:
    def __init__(self, documents: Documents):
        self.documents = documents

    def run(self, owner: str, name: str, content: bytes):
        if not content or len(content) > 10_000_000:
            raise ValueError("Source must contain 1 byte to 10 MB")
        source_id = self.documents.source_id(owner, name, content)
        try:
            return self.documents.get(owner, source_id)
        except LookupError:
            pass
        extension = Path(name).suffix.lower()
        try:
            if extension in (".xlsx", ".csv"):
                passages = spreadsheets.parse(content, extension)
            elif extension == ".pdf":
                passages = pdf.parse(content)
            elif extension in (".txt", ".md"):
                text = content.decode("utf-8-sig")
                passages = [
                    Passage(
                        id=str(index),
                        location=f"text {index}:{index + 8000}",
                        text=text[index : index + 8000],
                    )
                    for index in range(0, len(text), 8000)
                ]
            else:
                raise ValueError(
                    "Supported source formats: .xlsx, .csv, .pdf, .txt, .md"
                )
        except (BadZipFile, InvalidFileException, PyPdfError, ParseError) as error:
            raise ValueError(
                "Source is not a readable document in the supplied format"
            ) from error
        if not passages:
            raise ValueError("Source has no extractable content")
        return self.documents.save(owner, name, content, passages)
