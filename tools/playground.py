"""Run the sample proposal workflow in a browser worker, with a fresh store per request."""

import base64
import json
import re
from pathlib import Path
from tempfile import TemporaryDirectory

from demo_deck import DECK, read_table, updated_deck
from demo_model import TableModel

from diamyn.api.compatibility import normalize, response
from diamyn.proposals.generate import GenerateProposal
from diamyn.sources.parsers.spreadsheets import parse
from diamyn.storage.documents import Documents
from diamyn.storage.records import Records

OWNER = "demo"


def review(instruction: str, revenue: str, margin: str):
    for amount in (revenue, margin):
        if amount and not re.fullmatch(r"(?:0|[1-9]\d{0,6})(?:\.\d{1,2})?", amount):
            raise ValueError("Use a positive number with up to two decimal places.")
    sales = f"${revenue}" if revenue else ""
    rate = f"{margin}%" if margin else ""
    csv = f"Metric,2025\nRevenue,{sales}\nOperating margin,{rate}\n".encode()
    with TemporaryDirectory() as directory:
        records = Records(Path(directory) / "review.sqlite3")
        documents = Documents(records)
        source = documents.save(OWNER, "income.csv", csv, parse(csv, ".csv"))
        shape = read_table()
        tag = {"id": "results", "name": "Quarterly results", "content": [shape]}
        request, metadata = normalize(
            [tag], instruction, {source.id: source.id}, DECK.stem, source_mode="search"
        )
        proposal = GenerateProposal(TableModel(), documents, records).run(
            OWNER, request
        )
        return {
            "proposal": response(proposal, request, metadata),
            "searches": [item.model_dump() for item in proposal.searches],
            "edits": [item.model_dump() for item in proposal.cell_edits],
        }


def propose(payload: str) -> str:
    return json.dumps(review(**json.loads(payload)))


def export(edits: str) -> str:
    data = updated_deck(*json.loads(edits))
    return base64.b64encode(data).decode("ascii")
