"""The model can read selected evidence and revise a draft, never apply it."""

import json
from threading import Event

import pytest
from test_workflow import request_for, upload

from diamyn.proposals.models import ProposalRequest
from diamyn.sources.models import Passage, Source
from diamyn.sources.retrieve import retrieve


class Script:
    def __init__(self, *actions):
        self.actions = iter(actions)
        self.calls = []

    def generate(self, *, instruction, context, schema):
        self.calls.append(json.loads(context))
        return json.dumps(next(self.actions))


def lookup(source, phrase="Revenue"):
    return {"search": phrase, "source_ids": [source["id"]]}


def draft(source, value="120"):
    return {
        "edits": [
            {
                "kind": "cell",
                "slide_id": 256,
                "shape_id": 2,
                "row": 1,
                "column": 1,
                "replacement": {"value": value, "evidence_ids": [source["id"] + ":3"]},
            }
        ]
    }


def test_search_rejection_and_correction_only_save_final_edit(app, client):
    source = upload(client)
    model = Script(lookup(source), draft(source, "999"), draft(source))
    app.extensions["workflow"].model = model
    response = client.post(
        "/proposals", json=request_for(source) | {"source_mode": "search"}
    )
    assert response.status_code == 200
    first, second, last = model.calls
    assert first["sources"] == {source["id"]: "report.csv"}
    assert first["evidence"] == {}
    assert second["searches"][0]["matches"] == 4
    assert second["evidence"][source["id"] + ":3"]["text"] == "120"
    assert last["rejected"]["draft"]["edits"] == draft(source, "999")["edits"]
    assert "not present" in last["rejected"]["reason"]
    assert last["turns_remaining"] == 0
    [saved] = app.extensions["records"].list("alice", "proposals")
    assert saved["id"] == response.json["id"]
    assert saved["searches"] == [{**lookup(source), "matches": 4}]
    assert saved["cell_edits"][0]["new_value"] == "120"
    assert "rejected" not in saved


def test_agent_can_refine_empty_search_and_stop(app, client):
    source = upload(client)
    model = Script(lookup(source, "sales"), lookup(source, "revenue"), draft(source))
    app.extensions["workflow"].model = model
    response = client.post(
        "/proposals?stream=true", json=request_for(source) | {"source_mode": "search"}
    )
    events = [
        json.loads(line[6:])
        for line in response.text.splitlines()
        if line.startswith("data: ")
    ]
    assert model.calls[1]["searches"][0]["matches"] == 0
    assert events[-1]["stage"] == "complete"
    assert events[-1]["result"]["searches"] == [
        {**lookup(source, "sales"), "matches": 0},
        {**lookup(source, "revenue"), "matches": 4},
    ]
    assert events[-1]["result"]["cell_edits"][0]["new_value"] == "120"
    assert len(model.calls) == 3


def test_unanswered_search_can_end_with_a_question(app, client):
    source = upload(client)
    question = "Which file contains operating margin?"
    model = Script(lookup(source, "margin"), {"questions": [question]})
    app.extensions["workflow"].model = model
    response = client.post(
        "/proposals", json=request_for(source) | {"source_mode": "search"}
    )
    assert response.json["questions"] == [question]
    assert response.json["cell_edits"] == []
    assert response.json["searches"][0]["matches"] == 0
    assert len(model.calls) == 2


@pytest.mark.parametrize(
    "failure", ["unknown source", "budget", "unseen reference", "malformed"]
)
def test_search_stops_without_writing_on_failure(app, client, failure):
    source = upload(client)
    cases = {
        "unknown source": [lookup({"id": "not-selected"})],
        "budget": [lookup(source)] * 3,
        "unseen reference": [draft(source)] * 3,
        "malformed": [{"edits": [], **lookup(source)}],
    }
    model = Script(*cases[failure])
    app.extensions["workflow"].model = model
    response = client.post(
        "/proposals", json=request_for(source) | {"source_mode": "search"}
    )
    assert response.status_code == 422
    assert len(model.calls) == len(cases[failure])
    assert not app.extensions["records"].list("alice", "proposals")


def test_cancellation_after_search_stops_the_next_call(app, client):
    source = upload(client)
    workflow = app.extensions["workflow"]
    workflow.model = Script(lookup(source))
    cancelled = Event()

    def publish(event):
        if event.message == "Searching selected documents":
            cancelled.set()

    request = ProposalRequest.model_validate(
        request_for(source) | {"source_mode": "search"}
    )
    with pytest.raises(InterruptedError):
        workflow.run("alice", request, publish, cancelled)
    assert len(workflow.model.calls) == 1
    assert not app.extensions["records"].list("alice", "proposals")


@pytest.mark.parametrize(
    "name,first,last", [("report.csv", "R1C1", "R2C2"), ("report.xlsx", "A1", "B2")]
)
def test_search_includes_period_and_row_without_disclosing_other_rows_or_sheets(
    name, first, last
):
    coordinates = (
        ["R1C1", "R1C2", "R2C1", "R2C2", "R3C1", "R3C2"]
        if name.endswith("csv")
        else ["A1", "B1", "A2", "B2", "A3", "B3"]
    )
    cells = list(zip(coordinates, ["Metric", "2025", "Revenue", "120", "Costs", "80"]))
    source = Source(
        id="report",
        version="v1",
        name=name,
        passages=[
            Passage(id=str(i), location="Income!" + address, text=value)
            for i, (address, value) in enumerate(cells)
        ]
        + [Passage(id="6", location="Other!" + first, text="Unrelated")],
    )
    results = list(retrieve([source], "rEvEnUe").values())
    assert [r["text"] for r in results] == ["Metric", "2025", "Revenue", "120"]
    assert results[0]["location"] == "Income!" + first
    assert results[-1]["location"] == "Income!" + last
