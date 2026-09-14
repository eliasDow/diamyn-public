"""Workspace metadata scoped to the authenticated owner on every operation."""

import sqlite3
from hashlib import sha256

from flask import Blueprint, current_app, g, jsonify, request
from werkzeug.exceptions import BadRequest

from diamyn.api.auth import authenticated
from diamyn.api.sources import source_id

bp = Blueprint("workspaces", __name__, url_prefix="/userWorkspaces")


def records():
    return current_app.extensions["records"]


def namespace(workspace, collection):
    records().get(g.owner, "workspaces", workspace)
    return f"{workspace}:{collection}"


def payload():
    value = request.get_json()
    if not isinstance(value, dict):
        raise BadRequest("Expected an object")
    return value


@bp.post("/fetch-or-create")
@authenticated
def get_workspace():
    data = payload()
    if not isinstance(data.get("fileHash"), str) or not data["fileHash"]:
        raise BadRequest("fileHash is required")
    key = sha256(f"{g.owner}:{data['fileHash']}".encode()).hexdigest()
    try:
        result = records().get(g.owner, "workspaces", key)
    except LookupError:
        try:
            result = records().create(
                g.owner,
                "workspaces",
                {
                    "userId": g.owner,
                    "fileHash": data["fileHash"],
                    "fileName": data.get("fileName", ""),
                },
                record_id=key,
            )
        except sqlite3.IntegrityError:
            result = records().get(g.owner, "workspaces", key)
    return jsonify(result)


@bp.route("/<workspace>/files", methods=["GET", "POST"])
@authenticated
def files(workspace):
    collection = namespace(workspace, "files")
    if request.method == "GET":
        return jsonify(records().list(g.owner, collection))
    data = payload()
    data["source_id"] = source_id(g.owner, data)
    return jsonify(records().create(g.owner, collection, data)), 201


@bp.route("/<workspace>/files/<record_id>", methods=["PATCH", "DELETE"])
@authenticated
def file(workspace, record_id):
    collection = namespace(workspace, "files")
    if request.method == "DELETE":
        records().delete(g.owner, collection, record_id)
        return jsonify(success=True)
    data = payload()
    data.pop("id", None)
    data["source_id"] = source_id(g.owner, data)
    return jsonify(records().update(g.owner, collection, record_id, data))


@bp.route("/<workspace>/tags", methods=["GET", "POST"])
@authenticated
def tags(workspace):
    collection = namespace(workspace, "tags")
    if request.method == "GET":
        return jsonify(records().list(g.owner, collection))
    data = payload()
    validate_files(workspace, data.get("fileIds", []))
    return jsonify(records().create(g.owner, collection, data)), 201


@bp.route("/<workspace>/tags/<record_id>", methods=["PUT", "DELETE"])
@authenticated
def tag(workspace, record_id):
    collection = namespace(workspace, "tags")
    if request.method == "DELETE":
        records().delete(g.owner, collection, record_id)
    else:
        data = payload()
        validate_files(workspace, data.get("fileIds", []))
        records().update(g.owner, collection, record_id, data)
    return jsonify(success=True)


def validate_files(workspace, file_ids):
    if not isinstance(file_ids, list) or len(file_ids) > 20:
        raise BadRequest("Expected at most 20 linked file IDs")
    collection = namespace(workspace, "files")
    for file_id in file_ids:
        records().get(g.owner, collection, file_id)


@bp.post("/<workspace>/tags/<tag_id>/<operation>")
@authenticated
def link(workspace, tag_id, operation):
    if operation not in ("link-files", "unlink-files"):
        raise BadRequest("Unknown tag operation")
    collection = namespace(workspace, "tags")
    data = payload()
    file_ids = data.get("fileIds", [])
    validate_files(workspace, file_ids)
    tag = records().get(g.owner, collection, tag_id)
    existing = tag.get("fileIds", [])
    updated = (
        list(dict.fromkeys([*existing, *file_ids]))
        if operation == "link-files"
        else [key for key in existing if key not in file_ids]
    )
    validate_files(workspace, updated)
    return jsonify(
        tag=records().update(g.owner, collection, tag_id, {"fileIds": updated})
    )


@bp.post("/<workspace>/tags/bulk-link-files")
@authenticated
def bulk_link(workspace):
    collection = namespace(workspace, "tags")
    data = payload()
    file_ids = data.get("fileIds", [])
    validate_files(workspace, file_ids)
    selected = [
        records().get(g.owner, collection, key) for key in data.get("tagIds", [])
    ]
    for tag in selected:
        validate_files(workspace, list(set(tag.get("fileIds", []) + file_ids)))
    results = [
        records().update(
            g.owner,
            collection,
            tag["id"],
            {"fileIds": list(dict.fromkeys([*tag.get("fileIds", []), *file_ids]))},
        )
        for tag in selected
    ]
    return jsonify(results=results)


@bp.post("/<workspace>/conversations/add")
@authenticated
def add_conversation(workspace):
    namespace(workspace, "conversations")
    data = payload()
    result = records().get(g.owner, "conversations", data["conversationId"])
    records().update(g.owner, "conversations", result["id"], {"workspaceId": workspace})
    return jsonify(success=True)
