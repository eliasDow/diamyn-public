"""Transport, extraction, and domain edge cases independent of live services."""

import io
import json
from threading import Event

import pytest
from google import genai
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject
from test_workflow import EVIDENCE, domain_request, request_for, upload
from werkzeug.exceptions import Unauthorized

from diamyn.api.auth import Identity
from diamyn.config import Settings
from diamyn.jobs.runner import Runner
from diamyn.llm.gemini import Gemini
from diamyn.proposals.models import Candidate
from diamyn.proposals.validation import validate
from diamyn.sources.parsers.pdf import parse


def test_gemini_adapter_uses_installed_sdk_types(monkeypatch):
    captured = {}

    class Models:
        def generate_content(self, **kwargs):
            captured.update(kwargs)
            return type("Response", (), {"text": '{"edits": []}'})()

    class Client:
        def __init__(self, **kwargs):
            captured.update(kwargs)
            self.models = Models()

        def __enter__(self):
            return self

        def __exit__(self, *_):
            captured["closed"] = True

    monkeypatch.setattr(genai, "Client", Client)
    assert (
        Gemini("test-key", "configured-model").generate(
            instruction="Propose edits.",
            context="{}",
            schema=Candidate.model_json_schema(),
        )
        == '{"edits": []}'
    )
    assert captured["closed"]
    assert captured["http_options"].timeout == 60_000
    assert captured["config"].response_mime_type == "application/json"
    assert "evidence_ids" in captured["config"].system_instruction
    assert captured["model"] == "configured-model"


def test_development_auth_requires_explicit_strong_token():
    with pytest.raises(ValueError):
        Settings(auth_mode="development", dev_token="short")
    identity = Identity(Settings(auth_mode="development", dev_token="a" * 32))
    assert identity("Bearer " + "a" * 32) == "local-developer"
    for header in ["", "Basic test", "Bearer wrong"]:
        with pytest.raises(Unauthorized):
            identity(header)


def pdf_bytes(text=None):
    writer = PdfWriter()
    page = writer.add_blank_page(width=300, height=200)
    if text:
        font = DictionaryObject(
            {
                NameObject("/Type"): NameObject("/Font"),
                NameObject("/Subtype"): NameObject("/Type1"),
                NameObject("/BaseFont"): NameObject("/Helvetica"),
            }
        )
        page[NameObject("/Resources")] = DictionaryObject(
            {NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})}
        )
        stream = DecodedStreamObject()
        stream.set_data(f"BT /F1 12 Tf 20 100 Td ({text}) Tj ET".encode())
        page[NameObject("/Contents")] = writer._add_object(stream)
    output = io.BytesIO()
    writer.write(output)
    return output.getvalue()


def test_pdf_extraction_and_scanned_pdf_rejection():
    passages = parse(pdf_bytes("Revenue 120"))
    assert passages[0].location.startswith("page 1,")
    assert "Revenue 120" in passages[0].text
    with pytest.raises(ValueError, match="OCR"):
        parse(pdf_bytes())


def test_chart_and_append_row_validation():
    request = domain_request("chart").model_copy(
        update={
            "shapes": [
                domain_request("chart")
                .shapes[0]
                .model_copy(
                    update={"cells": [["Category", "Revenue"], ["2025", "100"]]}
                )
            ]
        }
    )
    evidence = EVIDENCE | {"label": EVIDENCE["ref"] | {"text": "2026"}}
    candidate = Candidate.model_validate(
        {
            "edits": [
                {
                    "kind": "append_row",
                    "slide_id": 1,
                    "shape_id": 2,
                    "values": [
                        {"value": "2026", "evidence_ids": ["label"]},
                        {"value": "120", "evidence_ids": ["ref"]},
                    ],
                }
            ]
        }
    )
    proposal = validate(request, candidate, evidence)
    assert proposal.shapes[0].cells[-1] == ["2026", "120"]
    bad = Candidate.model_validate(
        {
            "edits": [
                {
                    "kind": "cell",
                    "slide_id": 1,
                    "shape_id": 2,
                    "row": 1,
                    "column": 1,
                    "replacement": {"value": "Revenue", "evidence_ids": ["ref"]},
                }
            ]
        }
    )
    with pytest.raises(ValueError, match="finite numbers"):
        validate(request, bad, evidence)
    with pytest.raises(ValueError):
        validate(
            domain_request(),
            candidate.model_copy(
                update={
                    "edits": [
                        candidate.edits[0].model_copy(
                            update={"values": candidate.edits[0].values[:1]}
                        )
                    ]
                }
            ),
            evidence,
        )


def test_autocomplete_and_text_refine_share_workflow(app, client):
    source = upload(client)
    # Reserve upload URL for the old frontend contract.
    reserved = client.post("/generate-upload-url", json={"filename": "report.csv"}).json
    assert (
        client.put(
            reserved["upload_url"], data=b"Metric,2025\nRevenue,120\n"
        ).status_code
        == 204
    )
    response = client.post(
        "/autocomplete",
        json={
            "table_context": [
                [["Metric", {}], ["2025", {}]],
                [["Revenue", {}], ["100", {}]],
            ],
            "gcs_url": reserved["gcs_url"],
            "user_text": "Update",
        },
    )
    assert response.status_code == 200, response.json
    assert response.json["suggestions"][1][1]["oldValue"] == "100"
    app.extensions["workflow"].model.output = json.dumps(
        {
            "edits": [
                {
                    "kind": "text",
                    "slide_id": 5,
                    "shape_id": 3,
                    "replacement": {
                        "value": "Revenue rose.",
                        "evidence_ids": ["shape:5:3"],
                    },
                }
            ]
        }
    )
    response = client.post(
        "/text-refine",
        json={
            "slide_text": {
                "shapes": [{"shapeId": 3, "slideId": 5, "text": "Revenue grew."}]
            },
            "user_text": "Rewrite concisely",
        },
    )
    assert response.status_code == 200, response.json
    assert response.json["refinements"][0]["originalText"] == "Revenue grew."
    assert source["id"]


def test_stream_disconnect_cancels_later_work():
    runner = Runner(1)
    started, observed, release, done = Event(), Event(), Event(), Event()
    from diamyn.jobs.events import Progress

    def job(publish, cancelled):
        started.set()
        publish(Progress("generating", "Working"))
        release.wait(2)
        if cancelled.is_set():
            observed.set()
        done.set()
        return {}

    stream = runner.stream(job)
    assert started.wait(1)
    assert "generating" in next(stream)
    stream.close()
    release.set()
    assert done.wait(1) and observed.is_set()


@pytest.mark.parametrize(
    "endpoint",
    [
        "/conversations",
        "/generate-upload-url",
        "/parse-file",
        "/proposals",
        "/tag-chat",
    ],
)
def test_invalid_top_level_payload_is_client_error(client, endpoint):
    assert client.post(endpoint, json=[]).status_code == 400


def test_context_budget_rejects_before_calling_model(app, client):
    source = app.extensions["ingest"].run(
        "alice", "large.txt", ("120 " * 40000).encode()
    )
    response = client.post("/proposals", json=request_for(source.model_dump()))
    assert response.status_code == 422
    assert not app.extensions["workflow"].model.calls


def test_extra_model_old_value_rejected(app, client):
    source = upload(client)
    app.extensions["workflow"].model.output = json.dumps(
        {
            "edits": [
                {
                    "kind": "cell",
                    "slide_id": 256,
                    "shape_id": 2,
                    "row": 1,
                    "column": 1,
                    "old_value": "999",
                    "replacement": {
                        "value": "120",
                        "evidence_ids": [source["id"] + ":3"],
                    },
                }
            ]
        }
    )
    assert client.post("/proposals", json=request_for(source)).status_code == 422


def test_gemini_sdk_round_trips_search_and_correction(app, client, monkeypatch):
    import httpx
    from test_source_search import draft, lookup

    real_client = genai.Client
    source = upload(client)
    replies = iter([lookup(source), draft(source, "999"), draft(source)])
    calls = []

    def transport(request):
        calls.append(json.loads(request.content))
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "content": {
                            "role": "model",
                            "parts": [{"text": json.dumps(next(replies))}],
                        },
                        "finishReason": "STOP",
                    }
                ]
            },
        )

    def factory(**kwargs):
        kwargs["http_options"].client_args = {
            "transport": httpx.MockTransport(transport)
        }
        return real_client(**kwargs)

    monkeypatch.setattr(genai, "Client", factory)
    app.extensions["workflow"].model = Gemini("synthetic-test-key", Settings.model)
    result = client.post(
        "/proposals", json=request_for(source) | {"source_mode": "search"}
    )
    assert result.status_code == 200
    assert result.json["cell_edits"][0]["new_value"] == "120"
    first, second, last = [
        json.loads(call["contents"][0]["parts"][0]["text"]) for call in calls
    ]
    assert not first["evidence"]
    assert second["evidence"][source["id"] + ":3"]["text"] == "120"
    assert "not present" in last["rejected"]["reason"]
    for call in calls:
        assert call["generationConfig"]["responseMimeType"] == "application/json"
        prompt = call["systemInstruction"]["parts"][0]["text"]
        assert "evidence_ids" in prompt
        assert ("SourceSearch" in prompt) == (call is not calls[-1])


def test_com_coordinates_are_preserved_or_rejected():
    from diamyn.proposals.table_data import content_rows_to_table

    rows = [
        {"rowIndex": 1, "cells": [{"columnIndex": 0, "value": "Revenue"}]},
        {"rowIndex": 0, "cells": [{"columnIndex": 0, "value": "Metric"}]},
    ]
    assert content_rows_to_table(rows) == [["Metric"], ["Revenue"]]
    rows[0]["rowIndex"] = 0
    with pytest.raises(ValueError, match="coordinates"):
        content_rows_to_table(rows)


@pytest.mark.parametrize(
    "name,content",
    [
        ("broken.pdf", b"not a pdf"),
        ("broken.xlsx", b"not a zip"),
        ("empty.csv", b"\n\n"),
    ],
)
def test_unreadable_sources_are_client_errors(client, name, content):
    response = client.post("/sources", data={"file": (io.BytesIO(content), name)})
    assert response.status_code == 422, response.json


def test_stream_can_cancel_before_first_iteration():
    runner = Runner(1)
    release, done, observed = Event(), Event(), Event()

    def job(publish, cancelled):
        release.wait(2)
        if cancelled.is_set():
            observed.set()
        done.set()

    stream = runner.stream(job)
    stream.close()
    release.set()
    assert done.wait(1) and observed.is_set()
