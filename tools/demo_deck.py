"""Offline stand-in for PowerPoint, limited to the bundled single-table slide."""

import io
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

EXAMPLES = Path(__file__).resolve().parents[1] / "examples"
DECK = EXAMPLES / "quarterly.pptx"
SLIDE = "ppt/slides/slide1.xml"


def read_table():
    with ZipFile(DECK) as deck:
        presentation = ET.fromstring(deck.read("ppt/presentation.xml"))
        [slide_id] = presentation.findall(".//{*}sldId")
        [frame] = ET.fromstring(deck.read(SLIDE)).findall(".//{*}graphicFrame")
        [shape] = frame.findall(".//{*}cNvPr")
        return {
            "slideId": int(slide_id.attrib["id"]),
            "slideIndex": 1,
            "shapeId": int(shape.attrib["id"]),
            "shapeType": "table",
            "contentRows": [
                [cell.find(".//{*}t").text for cell in row.findall("{*}tc")]
                for row in frame.findall(".//{*}tr")
            ],
        }


def updated_deck(*edits: dict) -> bytes:
    """Change only the text runs in the reviewed cells."""
    result = io.BytesIO()
    with ZipFile(DECK) as source, ZipFile(result, "w") as target:
        slide = ET.fromstring(source.read(SLIDE))
        [table] = slide.findall(".//{*}tbl")
        for edit in edits:
            row = table.findall("{*}tr")[edit["row"]]
            cell = row.findall("{*}tc")[edit["column"]]
            [run] = cell.findall(".//{*}t")
            if run.text != edit["old_value"]:
                raise ValueError("The example cell no longer matches the proposal")
            run.text = edit["new_value"]
        for part in source.infolist():
            data = (
                ET.tostring(slide, encoding="utf-8", xml_declaration=True)
                if part.filename == SLIDE
                else source.read(part)
            )
            target.writestr(part, data)
    return result.getvalue()
