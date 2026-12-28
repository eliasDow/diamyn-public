"""Thin HTTP entry points for native proposals and tag-chat compatibility."""

import json

from flask import Blueprint, Response, current_app, g, jsonify, request
from werkzeug.exceptions import BadRequest

from diamyn.api.auth import authenticated
from diamyn.api.compatibility import normalize, response
from diamyn.api.sources import source_id
from diamyn.proposals.models import ProposalRequest

bp = Blueprint("proposals", __name__)


def legacy_request():
    data = (
        request.form.to_dict()
        if request.mimetype == "multipart/form-data"
        else request.get_json()
    )
    if not isinstance(data, dict):
        raise BadRequest("Expected a request object")
    for field in ("tags", "linked_files"):
        if isinstance(data.get(field), str):
            data[field] = json.loads(data[field])
        if not isinstance(data.get(field, []), list):
            raise BadRequest(f"{field} must be a list")
    sources = {}
    for linked in data.get("linked_files", []):
        if not isinstance(linked, dict) or not linked.get("id"):
            raise BadRequest("Linked files require an ID")
        sources[linked["id"]] = source_id(g.owner, linked)
    uploaded = request.files.get("file")
    if uploaded:
        source = current_app.extensions["ingest"].run(
            g.owner, uploaded.filename or "", uploaded.read()
        )
        sources[source.id] = source.id
    try:
        return normalize(
            data.get("tags", []),
            data.get("user_text") or "",
            sources,
            data.get("presentation_id", "legacy"),
            data.get("revision"),
            source_mode=data.get("source_mode", "inline"),
        )
    except (KeyError, TypeError, AttributeError, IndexError) as error:
        raise BadRequest("Invalid selected shape data") from error


def execute(proposal_request, serialize, streaming=False):
    owner = g.owner
    workflow, runner = (
        current_app.extensions["workflow"],
        current_app.extensions["runner"],
    )
    if streaming:
        events = runner.stream(
            lambda publish, cancelled: serialize(
                workflow.run(owner, proposal_request, publish, cancelled)
            )
        )
        return Response(
            events,
            mimetype="text/event-stream",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )
    return jsonify(runner.run(lambda: serialize(workflow.run(owner, proposal_request))))


@bp.post("/proposals")
@authenticated
def create():
    proposal_request = ProposalRequest.model_validate(request.get_json())
    return execute(
        proposal_request,
        lambda proposal: proposal.model_dump(),
        request.args.get("stream") == "true",
    )


@bp.get("/proposals/<proposal_id>")
@authenticated
def read(proposal_id):
    return jsonify(
        current_app.extensions["records"].get(g.owner, "proposals", proposal_id)
    )


@bp.post("/tag-chat")
@authenticated
def tag_chat():
    proposal_request, metadata = legacy_request()
    return execute(
        proposal_request,
        lambda proposal: response(proposal, proposal_request, metadata),
    )


@bp.post("/tag-chat/stream")
@authenticated
def tag_chat_stream():
    proposal_request, metadata = legacy_request()
    return execute(
        proposal_request,
        lambda proposal: response(proposal, proposal_request, metadata),
        True,
    )


@bp.post("/tag-chat/continue")
@authenticated
def continue_chat():
    raise BadRequest(
        "Resubmit the selected shapes and sources with the answer in user_text; continuation state is no longer cached"
    )


def selection_request(field):
    """Decode the two old single-selection endpoints into one proposal request."""
    from diamyn.api.payload import payload

    data = payload()
    selected = data.get(field)
    if isinstance(selected, str):
        try:
            selected = json.loads(selected)
        except json.JSONDecodeError as error:
            raise BadRequest("Select a shape before requesting an update") from error
    sources = {}
    if data.get("gcs_url"):
        key = source_id(g.owner, data)
        sources[key] = key
    uploaded = request.files.get("file")
    if uploaded:
        source = current_app.extensions["ingest"].run(
            g.owner, uploaded.filename or "", uploaded.read()
        )
        sources[source.id] = source.id
    if field == "table_context":
        if not isinstance(selected, list) or not selected:
            raise BadRequest("Select a table before requesting an update")
        rows = []
        for row in selected:
            if not isinstance(row, list):
                raise BadRequest("Expected table rows")
            rows.append(
                [
                    cell[0]
                    if isinstance(cell, list)
                    and len(cell) == 2
                    and isinstance(cell[1], dict)
                    else cell
                    for cell in row
                ]
            )
        content = [
            {"shapeId": 0, "slideId": 0, "shapeType": "table", "contentRows": rows}
        ]
    else:
        shapes = selected.get("shapes", []) if isinstance(selected, dict) else selected
        if not isinstance(shapes, list) or not shapes:
            raise BadRequest("Select text shapes before requesting a refinement")
        if any(
            not isinstance(shape, dict) or "shapeId" not in shape for shape in shapes
        ):
            raise BadRequest("Text shapes require shapeId and text")
        content = [
            {
                "shapeId": shape["shapeId"],
                "slideId": shape.get("slideId", 0),
                "slideIndex": shape.get("slideIndex", 1),
                "shapeType": "text",
                "text": shape.get("text", ""),
            }
            for shape in shapes
        ]
    return normalize(
        [{"id": "selection", "content": content}],
        data.get("user_text") or "Update the selected content.",
        sources,
    )


@bp.post("/autocomplete")
@authenticated
def autocomplete():
    selected, metadata = selection_request("table_context")

    def serialize(proposal):
        result = response(proposal, selected, metadata)
        return {
            "suggestions": result["updated_tags"][0]["content"][0]["suggestions"],
            "proposal_id": proposal.id,
            "questions": proposal.questions,
            "warnings": proposal.warnings,
        }

    return execute(selected, serialize)


@bp.post("/text-refine")
@authenticated
def text_refine():
    selected, metadata = selection_request("slide_text")

    def serialize(proposal):
        result = response(proposal, selected, metadata)
        return {
            "refinements": result["text_refinements"],
            "summary": " ".join(proposal.questions),
            "proposal_id": proposal.id,
            "warnings": proposal.warnings,
        }

    return execute(selected, serialize)
