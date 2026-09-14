"""Persist extracted sources by content hash; proposals refer to immutable versions."""

import sqlite3
from hashlib import sha256
from pathlib import Path
from threading import Lock

from diamyn.sources.models import Source
from diamyn.storage.records import Records


class Documents:
    def __init__(self, records: Records):
        self.records = records
        self.lock = Lock()

    def save(self, owner: str, name: str, content: bytes, passages: list) -> Source:
        version = sha256(content).hexdigest()
        source_id = self.source_id(owner, name, content)
        source = Source(id=source_id, name=name, version=version, passages=passages)
        with self.lock:
            try:
                return self.get(owner, source_id)
            except LookupError:
                try:
                    self.records.create(
                        owner, "sources", source.model_dump(), record_id=source_id
                    )
                except sqlite3.IntegrityError:
                    return self.get(owner, source_id)
        return source

    @staticmethod
    def source_id(owner: str, name: str, content: bytes) -> str:
        return sha256(
            f"{owner}:v1:{Path(name).suffix.lower()}:{sha256(content).hexdigest()}".encode()
        ).hexdigest()

    def get(self, owner: str, source_id: str) -> Source:
        record = self.records.get(owner, "sources", source_id)
        return Source.model_validate({key: record[key] for key in Source.model_fields})
