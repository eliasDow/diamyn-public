"""Run the real upload/proposal API with synthetic evidence and a scripted model."""

import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from diamyn.app import create_app
from diamyn.config import Settings


class ExampleModel:
    """Deterministic fixture, not a claim about live model accuracy."""

    def generate(self, *, instruction: str, context: str, schema: dict) -> str:
        data = json.loads(context)
        evidence_id = next(
            key for key, item in data["evidence"].items() if item["text"] == "120"
        )
        return json.dumps(
            {
                "edits": [
                    {
                        "kind": "cell",
                        "slide_id": 256,
                        "shape_id": 2,
                        "row": 1,
                        "column": 1,
                        "replacement": {"value": "120", "evidence_ids": [evidence_id]},
                    }
                ]
            }
        )


def main():
    fixture = json.loads(
        (
            Path(__file__).resolve().parents[1] / "examples/quarterly-update.json"
        ).read_text()
    )
    with TemporaryDirectory(prefix="diamyn-demo-") as directory:
        settings = Settings(
            data_dir=Path(directory),
            auth_mode="development",
            dev_token="synthetic-demo-token-32-characters",
        )
        app = create_app(settings, model=ExampleModel())
        client = app.test_client()
        client.environ_base["HTTP_AUTHORIZATION"] = "Bearer " + settings.dev_token
        source = client.post(
            "/sources",
            data={
                "file": (
                    io.BytesIO(fixture["source_csv"].encode()),
                    "synthetic-income.csv",
                )
            },
        )
        assert source.status_code == 201, source.json
        payload = {
            "presentation_id": "synthetic-deck",
            "revision": "selected-shapes-v1",
            "instruction": "Update revenue from the source.",
            "source_ids": [source.json["id"]],
            "shapes": [
                {
                    "slide_id": 256,
                    "shape_id": 2,
                    "kind": "table",
                    "cells": fixture["table"],
                }
            ],
        }
        response = client.post("/proposals", json=payload)
        assert response.status_code == 200, response.json
        proposal = response.json
        edit = proposal["cell_edits"][0]
        reference = proposal["evidence"][edit["evidence_ids"][0]]
        assert edit["old_value"] == "100" and edit["new_value"] == "120"
        assert client.get("/proposals/" + proposal["id"]).status_code == 200
        print(
            "Synthetic demo: real HTTP handlers, CSV parser, validation, and SQLite storage."
        )
        print(f"Revenue: {edit['old_value']} → {edit['new_value']}")
        print(f"Evidence: {reference['name']} · {reference['location']}")
        print(
            "Proposal saved and retrieved. No model API or PowerPoint host was called."
        )


if __name__ == "__main__":
    main()
