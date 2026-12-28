"""Small SQLite record store. Every operation includes an owner and namespace."""

import json
import sqlite3
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4


class Records:
    def __init__(self, path: Path):
        self.path = path
        self._transaction: ContextVar[sqlite3.Connection | None] = ContextVar(
            "record_transaction", default=None
        )
        path.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, owner TEXT NOT NULL, namespace TEXT NOT NULL, body TEXT NOT NULL)"
            )
            db.execute(
                "CREATE INDEX IF NOT EXISTS records_owner ON records(owner, namespace)"
            )

    @contextmanager
    def transaction(self):
        """Share a write lock across related reads and writes in this request."""
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            token = self._transaction.set(db)
            try:
                yield
            finally:
                self._transaction.reset(token)

    @contextmanager
    def connect(self):
        current = self._transaction.get()
        if current is not None:
            yield current
            return
        db = sqlite3.connect(self.path, timeout=10)
        try:
            with db:
                yield db
        finally:
            db.close()

    def create(
        self, owner: str, namespace: str, body: dict, *, record_id: str | None = None
    ) -> dict:
        now = datetime.now(timezone.utc).isoformat()
        result = {
            **body,
            "id": record_id or uuid4().hex,
            "createdAt": now,
            "updatedAt": now,
        }
        with self.connect() as db:
            db.execute(
                "INSERT INTO records VALUES (?, ?, ?, ?)",
                (result["id"], owner, namespace, json.dumps(result)),
            )
        return result

    def get(self, owner: str, namespace: str, record_id: str) -> dict:
        with self.connect() as db:
            row = db.execute(
                "SELECT body FROM records WHERE id=? AND owner=? AND namespace=?",
                (record_id, owner, namespace),
            ).fetchone()
        if row is None:
            raise LookupError("Record not found")
        return json.loads(row[0])

    def list(self, owner: str, namespace: str) -> list[dict]:
        with self.connect() as db:
            rows = db.execute(
                "SELECT body FROM records WHERE owner=? AND namespace=? ORDER BY rowid",
                (owner, namespace),
            ).fetchall()
        return [json.loads(row[0]) for row in rows]

    def update(self, owner: str, namespace: str, record_id: str, updates: dict) -> dict:
        with self.connect() as db:
            if not db.in_transaction:
                db.execute("BEGIN IMMEDIATE")
            row = db.execute(
                "SELECT body FROM records WHERE id=? AND owner=? AND namespace=?",
                (record_id, owner, namespace),
            ).fetchone()
            if row is None:
                raise LookupError("Record not found")
            old = json.loads(row[0])
            result = {
                **old,
                **updates,
                "id": record_id,
                "createdAt": old["createdAt"],
                "updatedAt": datetime.now(timezone.utc).isoformat(),
            }
            db.execute(
                "UPDATE records SET body=? WHERE id=?", (json.dumps(result), record_id)
            )
        return result

    def delete(self, owner: str, namespace: str, record_id: str):
        with self.connect() as db:
            cursor = db.execute(
                "DELETE FROM records WHERE id=? AND owner=? AND namespace=?",
                (record_id, owner, namespace),
            )
            if cursor.rowcount == 0:
                raise LookupError("Record not found")
