"""Resolve cloud objects only within the authenticated user's configured bucket."""

import os
from urllib.parse import unquote, urlsplit


def user_object(url: str, user_id: str | None) -> tuple[str, str]:
    if not user_id or "/" in user_id or user_id in (".", ".."):
        raise ValueError("Authenticated user is required for file access")
    parsed = urlsplit(url)
    if (
        parsed.scheme != "https"
        or parsed.netloc != "storage.googleapis.com"
        or parsed.query
        or parsed.fragment
    ):
        raise ValueError("Expected a canonical cloud storage URL")
    parts = unquote(parsed.path).lstrip("/").split("/", 1)
    if len(parts) != 2:
        raise ValueError("Missing cloud object path")
    bucket, blob = parts
    if bucket != os.environ.get("GCS_BUCKET_NAME", "fin-llm") or not blob.startswith(
        f"{user_id}/"
    ):
        raise ValueError("File is outside the current user storage scope")
    if any(part in (".", "..", "") for part in blob.split("/")):
        raise ValueError("Invalid cloud object path")
    return bucket, blob
