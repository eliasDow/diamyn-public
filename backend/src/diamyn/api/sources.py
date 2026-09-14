"""Upload sources directly, plus the old two-step upload contract."""

import hmac
import secrets
from threading import Lock
from time import time
from urllib.parse import urlsplit

from flask import Blueprint, current_app, g, jsonify, request
from werkzeug.exceptions import BadRequest, Forbidden

from diamyn.api.auth import authenticated
from diamyn.api.payload import payload

bp = Blueprint("sources", __name__)


class Uploads:
    def __init__(self):
        self.pending, self.lock = {}, Lock()

    def reserve(self, owner, filename):
        with self.lock:
            self.pending = {
                key: item
                for key, item in self.pending.items()
                if item["expires"] > time()
            }
            if len(self.pending) >= 100:
                raise BadRequest("Too many pending uploads")
            key, token = secrets.token_hex(16), secrets.token_urlsafe(32)
            self.pending[key] = {
                "owner": owner,
                "name": filename,
                "token": token,
                "expires": time() + 300,
            }
            return key, token

    def consume(self, key, token):
        with self.lock:
            item = self.pending.get(key)
            if (
                not item
                or item["expires"] < time()
                or not hmac.compare_digest(item["token"], token)
            ):
                raise Forbidden("Invalid or expired upload token")
            return self.pending.pop(key)


def source_id(owner: str, value: dict) -> str:
    records = current_app.extensions["records"]
    documents = current_app.extensions["documents"]
    candidate = value.get("source_id") or value.get("id")
    if candidate:
        try:
            return documents.get(owner, candidate).id
        except LookupError:
            pass
    url = value.get("gcsUrl") or value.get("gcs_url") or value.get("url")
    if url:
        parsed = urlsplit(url)
        if parsed.netloc and parsed.netloc != request.host:
            raise BadRequest("Import the source into this backend before linking it")
        prefix = "/sources/references/"
        if parsed.path.startswith(prefix) and not parsed.query and not parsed.fragment:
            reference = parsed.path[len(prefix) :]
            record = records.get(owner, "source_references", reference)
            return documents.get(owner, record["source_id"]).id
    raise LookupError("Source not found; upload it before requesting a proposal")


@bp.post("/sources")
@authenticated
def upload():
    file = request.files.get("file")
    if file is None:
        raise BadRequest("file is required")
    result = current_app.extensions["ingest"].run(
        g.owner, file.filename or "", file.read()
    )
    return jsonify(result.model_dump()), 201


@bp.get("/sources/<source>")
@authenticated
def read(source):
    return jsonify(
        current_app.extensions["documents"].get(g.owner, source).model_dump()
    )


@bp.post("/generate-upload-url")
@authenticated
def reserve():
    data = payload()
    filename = data.get("filename")
    if not isinstance(filename, str) or not 0 < len(filename) <= 200:
        raise BadRequest("filename is required")
    key, token = current_app.extensions["uploads"].reserve(g.owner, filename)
    return jsonify(
        upload_url=f"{request.host_url}sources/uploads/{key}?token={token}",
        gcs_url=f"{request.host_url}sources/references/{key}",
        filename=filename,
        content_type=data.get("content_type", "application/octet-stream"),
    )


@bp.put("/sources/uploads/<key>")
def finish_upload(key):
    item = current_app.extensions["uploads"].consume(key, request.args.get("token", ""))
    source = current_app.extensions["ingest"].run(
        item["owner"], item["name"], request.get_data()
    )
    current_app.extensions["records"].create(
        item["owner"], "source_references", {"source_id": source.id}, record_id=key
    )
    return "", 204


@bp.post("/parse-file")
@authenticated
def parse_file():
    data = payload()
    source = current_app.extensions["documents"].get(g.owner, source_id(g.owner, data))
    return jsonify(
        parsedData="\n".join(f"{p.location}: {p.text}" for p in source.passages),
        source_id=source.id,
    )
