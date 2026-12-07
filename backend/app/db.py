from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Iterator

from app.config import SQLITE_PATH


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    """Open a short-lived SQLite connection.

    ``sqlite3.Connection`` used directly in a ``with`` block commits/rolls back
    but never closes, which leaks file handles across requests (and can lock
    the database file on Windows). This context manager guarantees the
    connection is closed after each unit of work.
    """
    connection = sqlite3.connect(SQLITE_PATH, timeout=30)
    connection.row_factory = sqlite3.Row
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def init_db() -> None:
    with connect() as conn:
        conn.execute(
            """CREATE TABLE IF NOT EXISTS documents (
                id TEXT PRIMARY KEY,
                subject TEXT NOT NULL,
                filename TEXT NOT NULL,
                document_type TEXT NOT NULL,
                pages INTEGER NOT NULL,
                chunks INTEGER NOT NULL,
                created_at TEXT NOT NULL
            )"""
        )
        conn.execute(
            """CREATE TABLE IF NOT EXISTS exams (
                id TEXT PRIMARY KEY,
                subject TEXT NOT NULL,
                payload TEXT NOT NULL,
                created_at TEXT NOT NULL
            )"""
        )
        conn.commit()


def save_document(record: dict[str, Any]) -> None:
    with connect() as conn:
        conn.execute(
            """INSERT INTO documents
            (id, subject, filename, document_type, pages, chunks, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (
                record["id"], record["subject"], record["filename"],
                record["document_type"], record["pages"], record["chunks"],
                datetime.now(timezone.utc).isoformat(),
            ),
        )
        conn.commit()


def list_documents(subject: str | None = None) -> list[dict[str, Any]]:
    with connect() as conn:
        if subject:
            rows = conn.execute(
                "SELECT * FROM documents WHERE subject = ? ORDER BY created_at DESC", (subject,)
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM documents ORDER BY created_at DESC"
            ).fetchall()
    return [dict(row) for row in rows]


def save_exam(exam_id: str, subject: str, payload: dict[str, Any]) -> None:
    with connect() as conn:
        conn.execute(
            "INSERT INTO exams (id, subject, payload, created_at) VALUES (?, ?, ?, ?)",
            (exam_id, subject, json.dumps(payload, ensure_ascii=False), datetime.now(timezone.utc).isoformat()),
        )
        conn.commit()


def get_exam(exam_id: str) -> dict[str, Any] | None:
    with connect() as conn:
        row = conn.execute("SELECT payload FROM exams WHERE id = ?", (exam_id,)).fetchone()
    if row is None:
        return None
    return json.loads(row["payload"])


def delete_document(document_id: str) -> dict[str, Any] | None:
    """Delete one document metadata record and return its previous record."""
    with connect() as conn:
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (document_id,)).fetchone()
        if row is None:
            return None
        record = dict(row)
        conn.execute("DELETE FROM documents WHERE id = ?", (document_id,))
        conn.commit()
    return record


def delete_documents_for_subject(subject: str) -> list[dict[str, Any]]:
    """Delete all metadata records for a subject and return the deleted records."""
    with connect() as conn:
        rows = conn.execute("SELECT * FROM documents WHERE subject = ?", (subject,)).fetchall()
        records = [dict(row) for row in rows]
        conn.execute("DELETE FROM documents WHERE subject = ?", (subject,))
        conn.commit()
    return records
