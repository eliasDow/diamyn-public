"""Workspace metadata scoped to the authenticated owner on every operation."""

import sqlite3
from hashlib import sha256

from flask import Blueprint, current_app, g, jsonify, request
from werkzeug.exceptions import BadRequest

from diamyn.api.auth import authenticated
from diamyn.api.payload import payload
from diamyn.api.sources import source_id

bp = Blueprint("workspaces", __name__, url_prefix="/userWorkspaces")


def records():
    return current_app.extensions["records"]


def namespace(workspace, collection):
    records().get(g.owner, "workspaces", workspace)
    return f"{workspace}:{collection}"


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
        # A workspace file is a link. Saved proposals still reference the source version.
        with records().transaction():
            records().delete(g.owner, collection, record_id)
            tags = namespace(workspace, "tags")
            for tag in records().list(g.owner, tags):
                links = tag.get("fileIds", [])
                if record_id in links:
                    remaining = [key for key in links if key != record_id]
                    records().update(g.owner, tags, tag["id"], {"fileIds": remaining})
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
    with records().transaction():
        validate_files(workspace, data.get("fileIds", []))
        result = records().create(g.owner, collection, data)
    return jsonify(result), 201


@bp.route("/<workspace>/tags/<record_id>", methods=["PUT", "DELETE"])
@authenticated
def tag(workspace, record_id):
    collection = namespace(workspace, "tags")
    if request.method == "DELETE":
        records().delete(g.owner, collection, record_id)
    else:
        data = payload()
        with records().transaction():
            validate_files(workspace, data.get("fileIds", []))
            records().update(g.owner, collection, record_id, data)
    return jsonify(success=True)


def validate_files(workspace, file_ids):
    if not isinstance(file_ids, list) or len(file_ids) > 20:
        raise BadRequest("Expected at most 20 linked file IDs")
    collection = namespace(workspace, "files")
    for file_id in file_ids:
        if not isinstance(file_id, str) or not file_id:
            raise BadRequest("Expected a file ID")
        records().get(g.owner, collection, file_id)


def change_links(workspace, tag_ids, file_ids, *, unlink=False):
    collection = namespace(workspace, "tags")
    results = []
    with records().transaction():
        validate_files(workspace, file_ids)
        for tag_id in tag_ids:
            tag = records().get(g.owner, collection, tag_id)
            existing = tag.get("fileIds", [])
            updated = (
                [key for key in existing if key not in file_ids]
                if unlink
                else list(dict.fromkeys([*existing, *file_ids]))
            )
            validate_files(workspace, updated)
            results.append(
                records().update(g.owner, collection, tag_id, {"fileIds": updated})
            )
    return results


@bp.post("/<workspace>/tags/<tag_id>/<operation>")
@authenticated
def link(workspace, tag_id, operation):
    if operation not in ("link-files", "unlink-files"):
        raise BadRequest("Unknown tag operation")
    file_ids = payload().get("fileIds", [])
    [tag] = change_links(
        workspace, [tag_id], file_ids, unlink=operation == "unlink-files"
    )
    return jsonify(tag=tag)


@bp.post("/<workspace>/tags/bulk-link-files")
@authenticated
def bulk_link(workspace):
    data = payload()
    tag_ids = data.get("tagIds", [])
    if not isinstance(tag_ids, list) or not all(
        isinstance(key, str) for key in tag_ids
    ):
        raise BadRequest("Expected a list of tag IDs")
    return jsonify(results=change_links(workspace, tag_ids, data.get("fileIds", [])))


@bp.post("/<workspace>/conversations/add")
@authenticated
def add_conversation(workspace):
    namespace(workspace, "conversations")
    data = payload()
    result = records().get(g.owner, "conversations", data["conversationId"])
    records().update(g.owner, "conversations", result["id"], {"workspaceId": workspace})
    return jsonify(success=True)
