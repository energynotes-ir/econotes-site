"""Small local SQLite store with automatic schema initialization."""

from __future__ import annotations

import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

DEFAULT_PATH = Path(__file__).resolve().parents[1] / "econotes.db"
SCHEMA = Path(__file__).with_name("schema.sql")


def db_path() -> Path:
    return Path(os.environ.get("ECONOTES_DB", DEFAULT_PATH)).expanduser().resolve()


@contextmanager
def database() -> Iterator[sqlite3.Connection]:
    path = db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys=ON")
    connection.execute("PRAGMA journal_mode=WAL")
    connection.executescript(SCHEMA.read_text(encoding="utf-8"))
    columns = {row["name"] for row in connection.execute("PRAGMA table_info(observations)")}
    added_source_published_at = "source_published_at" not in columns
    added_retrieved_at = "retrieved_at" not in columns
    if added_source_published_at:
        connection.execute("ALTER TABLE observations ADD COLUMN source_published_at TEXT")
    if added_retrieved_at:
        connection.execute("ALTER TABLE observations ADD COLUMN retrieved_at TEXT")
    if added_retrieved_at:
        # macro_observations.fetched_at is the time EcoNotes ingested that row.
        connection.execute(
            """UPDATE observations SET retrieved_at=(
                 SELECT m.fetched_at FROM macro_observations m
                 WHERE m.series_id=observations.series_id AND m.observed_on=observations.observed_on
               ) WHERE retrieved_at IS NULL AND EXISTS (
                 SELECT 1 FROM macro_observations m
                 WHERE m.series_id=observations.series_id AND m.observed_on=observations.observed_on
               )"""
        )
    if added_source_published_at:
        # Only these report identifiers represent explicitly documented release timestamps.
        connection.execute(
            """UPDATE observations SET source_published_at=substr(published_at, 1, 10)
               WHERE series_id IN ('cpi-mom-cbi','cpi-yoy-cbi')
                 AND (source_record_id LIKE 'cbi-release-%'
                      OR source_record_id LIKE 'https://newsmedia.tasnimnews.ir/%')"""
        )
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()
