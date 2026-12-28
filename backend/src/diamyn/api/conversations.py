"""Conversation persistence does not depend on the model workflow."""

from flask import Blueprint, current_app, g, jsonify, request
from werkzeug.exceptions import BadRequest

from diamyn.api.auth import authenticated
from diamyn.api.payload import payload

bp = Blueprint("conversations", __name__)


def store():
    return current_app.extensions["records"]


@bp.route("/conversations", methods=["GET", "POST"])
@authenticated
def conversations():
    if request.method == "GET":
        workspace = request.args.get("workspaceId")
        limit = min(100, max(1, request.args.get("limit", 100, type=int)))
        history = store().list(g.owner, "conversations")
        if workspace:
            store().get(g.owner, "workspaces", workspace)
            history = [item for item in history if item.get("workspaceId") == workspace]
        history.sort(key=lambda item: item["updatedAt"], reverse=True)
        return jsonify(conversations=history[:limit])
    data = payload()
    return jsonify(
        store().create(
            g.owner,
            "conversations",
            {"title": data.get("title") or "New conversation", "userId": g.owner},
        )
    ), 201


@bp.get("/conversations/<conversation_id>")
@authenticated
def read(conversation_id):
    return jsonify(store().get(g.owner, "conversations", conversation_id))


@bp.route("/conversations/<conversation_id>/messages", methods=["GET", "POST"])
@authenticated
def messages(conversation_id):
    store().get(g.owner, "conversations", conversation_id)
    collection = f"{conversation_id}:messages"
    if request.method == "GET":
        return jsonify(messages=store().list(g.owner, collection)[-200:])
    data = payload()
    if not data.get("content") or data.get("role", "user") not in (
        "user",
        "assistant",
        "llm",
    ):
        raise BadRequest("Message requires content and a valid role")
    result = store().create(
        g.owner,
        collection,
        {
            key: data[key]
            for key in ("content", "role", "attachments", "attachedTags")
            if key in data
        }
        | {"conversationId": conversation_id},
    )
    store().update(g.owner, "conversations", conversation_id, {})
    return jsonify(result), 201
