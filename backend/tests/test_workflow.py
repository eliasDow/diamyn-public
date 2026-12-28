"""Exercise real parsing, SQLite persistence, and HTTP boundaries with a fake model."""

import io
import json
from threading import Event

import pytest
from openpyxl import Workbook
from pydantic import ValidationError

from diamyn.jobs.runner import BusyError, Runner
from diamyn.proposals.models import Candidate, ProposalRequest
from diamyn.proposals.validation import validate


def upload(client):
    response = client.post(
        "/sources",
        data={"file": (io.BytesIO(b"Metric,2025\nRevenue,120\n"), "report.csv")},
    )
    assert response.status_code == 201, response.json
    return response.json


def request_for(source):
    return dict(
        presentation_id="deck",
        revision="revision-1",
        instruction="Update revenue",
        source_ids=[source["id"]],
        shapes=[
            dict(
                slide_id=256,
                shape_id=2,
                kind="table",
                cells=[["Metric", "2025"], ["Revenue", "100"]],
            )
        ],
    )


def test_end_to_end_upload_propose_read_and_owner_isolation(app, client):
    source = upload(client)
    request = request_for(source)
    response = client.post("/proposals", json=request)
    assert response.status_code == 200, response.json
    proposal = response.json
    assert proposal["revision"] == "revision-1"
    assert proposal["cell_edits"][0]["old_value"] == "100"
    assert proposal["cell_edits"][0]["new_value"] == "120"
    ref = proposal["cell_edits"][0]["evidence_ids"][0]
    assert proposal["evidence"][ref]["location"] == "Sheet1!R2C2"
    assert proposal["evidence"][ref]["version"] == source["version"]
    assert client.get("/proposals/" + proposal["id"]).status_code == 200
    for path in ["/sources/" + source["id"], "/proposals/" + proposal["id"]]:
        assert (
            client.get(path, headers={"Authorization": "Bearer bob"}).status_code == 404
        )
    assert (
        client.post(
            "/proposals", json=request, headers={"Authorization": "Bearer bob"}
        ).status_code
        == 404
    )
    assert len(app.extensions["workflow"].model.calls) == 1


@pytest.mark.parametrize(
    "output",
    [
        "{}",
        '{"questions": [" "]}',
        '{"edits": [',
        '{"edits":[],"edits":[]}',
        '{"edits":[{"kind":"delete"}]}',
        '{"questions":[NaN]}',
    ],
)
def test_bad_model_output_never_persists(app, client, output):
    source = upload(client)
    app.extensions["workflow"].model.output = output
    assert client.post("/proposals", json=request_for(source)).status_code == 422
    assert app.extensions["records"].list("alice", "proposals") == []


def test_stream_is_complete_validated_proposal(client):
    response = client.post("/proposals?stream=true", json=request_for(upload(client)))
    events = [
        json.loads(line[6:])
        for line in response.text.splitlines()
        if line.startswith("data: ")
    ]
    assert [event["stage"] for event in events] == [
        "loading_sources",
        "generating",
        "validating",
        "complete",
    ]
    assert events[-1]["result"]["cell_edits"][0]["old_value"] == "100"


def test_stream_rejection_is_terminal_and_does_not_persist(app, client):
    source = upload(client)
    app.extensions["workflow"].model.output = "bad json"
    response = client.post("/proposals?stream=true", json=request_for(source))
    assert '"stage": "error"' in response.text
    assert app.extensions["records"].list("alice", "proposals") == []


def test_dedup_versions_and_parser_identity(app, client):
    first, second = upload(client), upload(client)
    assert first["id"] == second["id"]
    ingest = app.extensions["ingest"]
    other = ingest.run("bob", "report.csv", b"Metric,2025\nRevenue,120\n")
    assert other.id != first["id"]
    changed = ingest.run("alice", "report.csv", b"Metric,2025\nRevenue,121\n")
    assert changed.version != first["version"]
    text = ingest.run("alice", "report.txt", b"Metric,2025\nRevenue,120\n")
    assert text.id != first["id"]


def test_xlsx_source_addresses(app):
    workbook = Workbook()
    workbook.active.title = "Income"
    workbook.active.append(["Revenue", 120])
    stream = io.BytesIO()
    workbook.save(stream)
    source = app.extensions["ingest"].run("alice", "report.xlsx", stream.getvalue())
    assert [(p.location, p.text) for p in source.passages] == [
        ("Income!A1", "Revenue"),
        ("Income!B1", "120"),
    ]


def test_cancel_before_model_and_before_persistence(app, client):
    data = ProposalRequest.model_validate(request_for(upload(client)))
    workflow = app.extensions["workflow"]
    cancelled = Event()
    cancelled.set()
    with pytest.raises(InterruptedError):
        workflow.run("alice", data, cancelled=cancelled)
    assert workflow.model.calls == []
    cancelled.clear()

    def publish(progress):
        if progress.stage == "validating":
            cancelled.set()

    with pytest.raises(InterruptedError):
        workflow.run("alice", data, publish, cancelled)
    assert app.extensions["records"].list("alice", "proposals") == []


def test_busy_and_release_after_failure():
    runner = Runner(1)
    with runner.slot():
        with pytest.raises(BusyError):
            runner.stream(lambda *_: None)
    with pytest.raises(RuntimeError):
        runner.run(lambda: (_ for _ in ()).throw(RuntimeError()))
    assert runner.run(lambda: 7) == 7


@pytest.mark.parametrize(
    "method,path",
    [
        ("get", "/conversations"),
        ("post", "/sources"),
        ("post", "/proposals"),
        ("post", "/userWorkspaces/fetch-or-create"),
    ],
)
def test_auth_required(app, method, path):
    assert getattr(app.test_client(), method)(path).status_code == 401


def test_upload_capability_one_use_and_no_remote_fetch(client):
    reserved = client.post("/generate-upload-url", json={"filename": "report.csv"}).json
    assert client.put(reserved["upload_url"], data=b"120").status_code == 204
    assert client.put(reserved["upload_url"], data=b"120").status_code == 403
    parsed = client.post("/parse-file", json={"gcs_url": reserved["gcs_url"]})
    assert parsed.status_code == 200
    assert "120" in parsed.json["parsedData"]
    assert (
        client.post(
            "/parse-file",
            json={"gcs_url": reserved["gcs_url"]},
            headers={"Authorization": "Bearer bob"},
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/parse-file", json={"gcs_url": "http://127.0.0.1/private"}
        ).status_code
        == 400
    )


def test_workspace_file_tag_and_conversation_roundtrip(client):
    workspace = client.post(
        "/userWorkspaces/fetch-or-create", json={"fileHash": "deck1"}
    ).json["id"]
    assert (
        client.post("/userWorkspaces/fetch-or-create", json={"fileHash": "deck1"}).json[
            "id"
        ]
        == workspace
    )
    base = "/userWorkspaces/" + workspace
    source = upload(client)
    file = client.post(
        base + "/files", json={"source_id": source["id"], "name": "report"}
    ).json
    tag = client.post(
        base + "/tags", json={"name": "Revenue", "fileIds": [file["id"]]}
    ).json
    assert client.get(base + "/tags").json[0]["id"] == tag["id"]
    assert (
        client.get(base + "/tags", headers={"Authorization": "Bearer bob"}).status_code
        == 404
    )
    assert client.post(base + "/tags", json={"fileIds": ["unknown"]}).status_code == 404
    conversation = client.post("/conversations", json={"title": "Revenue update"}).json
    message = {
        "role": "assistant",
        "content": {"text": "Review", "tagChatData": {"tables": []}},
    }
    assert (
        client.post(
            "/conversations/" + conversation["id"] + "/messages", json=message
        ).status_code
        == 201
    )
    assert (
        client.get("/conversations/" + conversation["id"] + "/messages").json[
            "messages"
        ][0]["content"]
        == message["content"]
    )
    assert (
        client.post(
            base + "/conversations/add", json={"conversationId": conversation["id"]}
        ).status_code
        == 200
    )


@pytest.mark.parametrize("linked", [True, False])
def test_tag_chat_respects_source_links(client, linked):
    source = upload(client)
    response = client.post(
        "/tag-chat",
        json={
            "user_text": "Update revenue",
            "linked_files": [{"id": source["id"]}],
            "tags": [
                {
                    "id": "tag",
                    "name": "Revenue",
                    "slideMetadata": {"slideId": 256},
                    "fileIds": [source["id"]] if linked else [],
                    "content": [
                        {
                            "shapeId": 2,
                            "shapeType": "table",
                            "contentRows": [
                                {
                                    "rowIndex": 0,
                                    "cells": [
                                        {"columnIndex": 0, "value": "Metric"},
                                        {"columnIndex": 1, "value": "2025"},
                                    ],
                                },
                                {
                                    "rowIndex": 1,
                                    "cells": [
                                        {"columnIndex": 0, "value": "Revenue"},
                                        {"columnIndex": 1, "value": "100"},
                                    ],
                                },
                            ],
                        }
                    ],
                }
            ],
        },
    )
    if not linked:
        assert response.status_code == 422, response.json
        return
    assert response.status_code == 200, response.json
    cell = response.json["updated_tags"][0]["content"][0]["suggestions"][1][1]
    assert cell["value"] == "120" and cell["oldValue"] == "100"
    assert "Sheet1!R2C2" in cell["citation"]


def domain_request(kind="table", source_ids=None):
    return ProposalRequest(
        presentation_id="deck",
        revision="r1",
        instruction="Update",
        source_ids=["source"],
        shapes=[
            {
                "slide_id": 1,
                "shape_id": 2,
                "kind": kind,
                "cells": [["Revenue", "100"]] if kind != "text" else [],
                "text": "Revenue grew.",
                "source_ids": source_ids,
            }
        ],
    )


def candidate(**changes):
    return Candidate.model_validate(
        {
            "edits": [
                {
                    "kind": "cell",
                    "slide_id": 1,
                    "shape_id": 2,
                    "row": 0,
                    "column": 1,
                    "replacement": {"value": "120", "evidence_ids": ["ref"]},
                    **changes,
                }
            ]
        }
    )


EVIDENCE = {
    "ref": {
        "document_id": "source",
        "version": "v1",
        "name": "report",
        "location": "A1",
        "text": "Revenue 120",
    }
}


@pytest.mark.parametrize(
    "changes",
    [
        {"shape_id": 3},
        {"row": 10},
        {"column": 10},
        {"replacement": {"value": "12", "evidence_ids": ["ref"]}},
        {"replacement": {"value": "120", "evidence_ids": ["fake"]}},
        {"replacement": {"value": "$", "evidence_ids": ["ref"]}},
    ],
)
def test_domain_rejects_invalid_edits(changes):
    with pytest.raises(ValueError):
        validate(domain_request(), candidate(**changes), EVIDENCE)


def test_source_scope_and_atomic_batch():
    with pytest.raises(ValueError, match="linked"):
        validate(domain_request(source_ids=[]), candidate(), EVIDENCE)
    valid = candidate().edits[0]
    batch = Candidate(edits=[valid, valid.model_copy(update={"shape_id": 99})])
    original = domain_request()
    with pytest.raises(ValueError):
        validate(original, batch, EVIDENCE)
    assert original.shapes[0].cells[0][1] == "100"
    with pytest.raises(ValueError, match="Conflicting"):
        validate(original, Candidate(edits=[valid, valid]), EVIDENCE)


def test_append_and_text_contracts():
    value = {"value": "120", "evidence_ids": ["ref"]}
    batch = Candidate.model_validate(
        {
            "edits": [
                {
                    "kind": "append_column",
                    "slide_id": 1,
                    "shape_id": 2,
                    "values": [value],
                }
            ]
        }
    )
    proposal = validate(domain_request(), batch, EVIDENCE)
    assert proposal.cell_edits[0].old_value == ""
    assert proposal.shapes[0].cells == [["Revenue", "100", "120"]]
    batch = Candidate.model_validate(
        {
            "edits": [
                {
                    "kind": "text",
                    "slide_id": 1,
                    "shape_id": 2,
                    "replacement": {
                        "value": "Revenue reached 120.",
                        "evidence_ids": ["ref"],
                    },
                }
            ]
        }
    )
    proposal = validate(domain_request("text"), batch, EVIDENCE)
    assert proposal.text_edits[0].old_text == "Revenue grew."


@pytest.mark.parametrize(
    "change",
    [
        {"shapes": []},
        {"revision": ""},
        {"source_ids": ["source", "source"]},
        {"shapes": [{"slide_id": True, "shape_id": 2, "kind": "table"}]},
    ],
)
def test_invalid_requests(change):
    with pytest.raises(ValidationError):
        ProposalRequest.model_validate(domain_request().model_dump() | change)


def test_rewrite_only_cites_its_own_text_and_updates_the_proposed_shape():
    original = domain_request("text")
    evidence = {
        key: EVIDENCE["ref"] | {"document_id": "presentation", "text": "Revenue grew."}
        for key in ("shape:1:2", "shape:1:3")
    }

    def rewrite(ref):
        return Candidate.model_validate(
            {
                "edits": [
                    {
                        "kind": "text",
                        "slide_id": 1,
                        "shape_id": 2,
                        "replacement": {
                            "value": "Revenue rose.",
                            "evidence_ids": [ref],
                        },
                    }
                ]
            }
        )

    with pytest.raises(ValueError, match="selected text"):
        validate(original, rewrite("shape:1:3"), evidence)
    proposal = validate(original, rewrite("shape:1:2"), evidence)
    assert proposal.shapes[0].text == proposal.text_edits[0].new_text == "Revenue rose."
    assert original.shapes[0].text == proposal.text_edits[0].old_text == "Revenue grew."


def test_tagged_text_shows_the_cited_slide(app, client):
    app.extensions["workflow"].model.output = json.dumps(
        {
            "edits": [
                {
                    "kind": "text",
                    "slide_id": 256,
                    "shape_id": 8,
                    "replacement": {
                        "value": "Q1 results",
                        "evidence_ids": ["shape:256:8"],
                    },
                }
            ]
        }
    )
    response = client.post(
        "/tag-chat",
        json={
            "presentation_id": "Quarterly",
            "user_text": "Shorten the title",
            "tags": [
                {
                    "id": "title",
                    "content": [
                        {
                            "shapeId": 8,
                            "slideId": 256,
                            "slideIndex": 3,
                            "shapeType": "text",
                            "content": "Results for Q1",
                        }
                    ],
                }
            ],
        },
    )
    assert response.status_code == 200, response.json
    assert response.json["text_refinements"] == [
        {
            "shapeId": 8,
            "slideId": 256,
            "slideIndex": 3,
            "originalText": "Results for Q1",
            "suggestedText": "Q1 results",
            "reasoning": "Quarterly — slide 256, shape 8",
        }
    ]


def test_delete_file_unlinks_every_tag_but_preserves_other_files_and_sources(client):
    workspace = client.post(
        "/userWorkspaces/fetch-or-create", json={"fileHash": "deck"}
    ).json
    base = "/userWorkspaces/" + workspace["id"]
    source = upload(client)
    first, second = [
        client.post(
            base + "/files", json={"name": name, "source_id": source["id"]}
        ).json["id"]
        for name in ("first.csv", "second.csv")
    ]
    for links in [[first, second], [first], [second]]:
        assert client.post(base + "/tags", json={"fileIds": links}).status_code == 201
    url = base + "/files/" + first
    assert (
        client.delete(url, headers={"Authorization": "Bearer bob"}).status_code == 404
    )
    assert client.delete(url).status_code == 200
    assert [tag["fileIds"] for tag in client.get(base + "/tags").json] == [
        [second],
        [],
        [second],
    ]
    assert [file["id"] for file in client.get(base + "/files").json] == [second]
    assert client.get("/sources/" + source["id"]).status_code == 200
    assert client.post(base + "/tags", json={"fileIds": [first]}).status_code == 404


def test_unlink_preserves_file_and_other_tag_links(client):
    workspace = client.post(
        "/userWorkspaces/fetch-or-create", json={"fileHash": "deck"}
    ).json
    base = "/userWorkspaces/" + workspace["id"]
    file = client.post(base + "/files", json={"source_id": upload(client)["id"]}).json
    links = {"fileIds": [file["id"]]}
    target, other = [client.post(base + "/tags", json=links).json for _ in range(2)]
    url = f"{base}/tags/{target['id']}/unlink-files"
    assert client.post(url, json=links).json["tag"]["fileIds"] == []
    assert client.get(base + "/files").json == [file]
    assert client.get(base + "/tags").json[1] == other


def test_linking_several_tags_rolls_back_if_a_tag_is_missing(client):
    workspace = client.post(
        "/userWorkspaces/fetch-or-create", json={"fileHash": "deck"}
    ).json
    base = "/userWorkspaces/" + workspace["id"]
    file = client.post(base + "/files", json={"source_id": upload(client)["id"]}).json
    tag = client.post(base + "/tags", json={"fileIds": []}).json
    response = client.post(
        base + "/tags/bulk-link-files",
        json={
            "fileIds": [file["id"]],
            "tagIds": [tag["id"], "missing"],
        },
    )
    assert response.status_code == 404
    assert client.get(base + "/tags").json == [tag]


def test_conversation_picker_filters_by_workspace_before_limiting(client):
    def create(name):
        workspace = client.post(
            "/userWorkspaces/fetch-or-create", json={"fileHash": name}
        ).json["id"]
        conversation = client.post("/conversations", json={"title": name}).json
        client.post(
            f"/userWorkspaces/{workspace}/conversations/add",
            json={"conversationId": conversation["id"]},
        )
        return workspace

    first = create("Q1")
    create("Q2")
    response = client.get(
        "/conversations", query_string={"workspaceId": first, "limit": 1}
    )
    assert [item["title"] for item in response.json["conversations"]] == ["Q1"]
