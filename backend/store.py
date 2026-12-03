"""A SQLite transaction is the unit of work for each request."""

import secrets
import sqlite3
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path

from fastapi import HTTPException

from .models import Event, Incident, NewIncident, Status, Update
from .seed import seed, stamp


class Store:
    def __init__(self, path: Path):
        self.path = path

    @contextmanager
    def transaction(self, *, write=False):
        db = sqlite3.connect(self.path, timeout=10)
        try:
            db.execute("PRAGMA foreign_keys = ON")
            db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            yield db
            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    def initialize(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.transaction(write=True) as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS workspaces (token TEXT PRIMARY KEY, touched TEXT NOT NULL)"
            )
            db.execute("""CREATE TABLE IF NOT EXISTS incidents (
                workspace TEXT NOT NULL REFERENCES workspaces(token) ON DELETE CASCADE,
                id INTEGER NOT NULL, request_id TEXT, payload TEXT NOT NULL,
                PRIMARY KEY (workspace, id), UNIQUE (workspace, request_id))""")

    def open_workspace(self, token: str | None):
        now = datetime.now(UTC)
        with self.transaction(write=True) as db:
            db.execute(
                "DELETE FROM workspaces WHERE touched < ?", (stamp(now - timedelta(days=30)),)
            )
            exists = (
                token
                and db.execute("SELECT 1 FROM workspaces WHERE token = ?", (token,)).fetchone()
            )
            if not exists:
                token = secrets.token_urlsafe(32)
                db.execute("INSERT INTO workspaces VALUES (?, ?)", (token, stamp(now)))
                db.executemany(
                    "INSERT INTO incidents (workspace, id, payload) VALUES (?, ?, ?)",
                    [(token, item.id, item.model_dump_json()) for item in seed(now)],
                )
            else:
                db.execute("UPDATE workspaces SET touched = ? WHERE token = ?", (stamp(now), token))
            rows = db.execute(
                "SELECT payload FROM incidents WHERE workspace = ? ORDER BY id DESC", (token,)
            )
            return token, [Incident.model_validate_json(row[0]) for row in rows]

    @staticmethod
    def require_workspace(db, token):
        if (
            not token
            or not db.execute("SELECT 1 FROM workspaces WHERE token = ?", (token,)).fetchone()
        ):
            raise HTTPException(
                401, "Your demo workspace expired. Reload Relay to start a new workspace."
            )

    def create(self, token: str | None, data: NewIncident):
        with self.transaction(write=True) as db:
            self.require_workspace(db, token)
            existing = db.execute(
                "SELECT payload FROM incidents WHERE workspace = ? AND request_id = ?",
                (token, str(data.request_id)),
            ).fetchone()
            if existing:
                return Incident.model_validate_json(existing[0])
            next_id = db.execute(
                "SELECT MAX(id) + 1 FROM incidents WHERE workspace = ?", (token,)
            ).fetchone()[0]
            at = stamp(datetime.now(UTC))
            item = Incident(
                id=next_id,
                **data.model_dump(exclude={"request_id"}),
                status=Status.triage,
                opened_at=at,
                history=[Event(at=at, summary="Incident opened")],
            )
            db.execute(
                "INSERT INTO incidents VALUES (?, ?, ?, ?)",
                (token, next_id, str(data.request_id), item.model_dump_json()),
            )
            return item

    def update(self, token: str | None, incident_id: int, data: Update):
        with self.transaction(write=True) as db:
            self.require_workspace(db, token)
            row = db.execute(
                "SELECT payload FROM incidents WHERE workspace = ? AND id = ?", (token, incident_id)
            ).fetchone()
            if not row:
                raise HTTPException(404, "This incident could not be found.")
            item = Incident.model_validate_json(row[0])
            if item.version != data.version:
                raise HTTPException(
                    409,
                    "This incident changed in another tab. Review the latest details and try again.",
                )
            at = stamp(datetime.now(UTC))
            changes = []
            status_changed = data.status != item.status
            if status_changed:
                changes.append(f"Status changed to {data.status}")
                item.status = data.status
                item.resolved_at = at if data.status == Status.resolved else None
            if data.owner != item.owner:
                changes.append(f"Owner changed to {data.owner}")
                item.owner = data.owner
            if not (changes or data.note):
                raise HTTPException(422, "Change the status or owner, or add a note.")
            item.history.append(
                Event(
                    at=at,
                    status=data.status if status_changed else None,
                    summary=" · ".join(changes) or "Response note added",
                    note=data.note,
                )
            )
            item.version += 1
            db.execute(
                "UPDATE incidents SET payload = ? WHERE workspace = ? AND id = ?",
                (item.model_dump_json(), token, incident_id),
            )
            return item
