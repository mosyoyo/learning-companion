"""app/processing.py — durable single-GPU extraction lifecycle + source validation (Todo 4).

Uses the target schema (db/migrations/0001_initial.sql). Provides:
  - material ingestion with normalized text + content_sha256 (idempotent by hash)
  - extraction_run lifecycle (queued -> running -> verified|failed -> requeue)
  - candidate unit creation from full-model output
  - source validation: exact quote/offset match + field-level entailment
  - candidate -> verified | duplicate | rejected transitions

All functions are pure-logic + SQLite (no model calls); the API (Todo 8) wires
the worker thread and endpoints. A test DB path can be injected via db_path.
"""
from __future__ import annotations

import hashlib
import json
import re
import sqlite3
import unicodedata
from datetime import datetime
from pathlib import Path
from typing import Optional

DEFAULT_DB = Path("/persistent/learning-companion/data/learning.db")

RUN_QUEUED = "queued"
RUN_RUNNING = "running"
RUN_VERIFIED = "verified"
RUN_FAILED = "failed"

UNIT_CANDIDATE = "candidate"
UNIT_VERIFIED = "verified"
UNIT_DUPLICATE = "duplicate"
UNIT_REJECTED = "rejected"
UNIT_PREVIEW = "preview"
UNIT_SUPERSEDED = "superseded"

MAX_RETRY = 3


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


_WAL_INITIALIZED: set[str] = set()


def connect(db_path: Path | None = None) -> sqlite3.Connection:
    p = Path(db_path) if db_path else DEFAULT_DB
    p.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(p, timeout=30)
    con.row_factory = sqlite3.Row
    # journal_mode=WAL is PERSISTENT for the database file — running the pragma
    # on every connection makes concurrent requests take an exclusive lock and
    # deadlock under load (all worker threads spin on futex). Set it once per
    # database process; later connections skip it entirely.
    key = str(p.resolve())
    if key not in _WAL_INITIALIZED:
        con.execute("PRAGMA journal_mode=WAL")
        _WAL_INITIALIZED.add(key)
    con.execute("PRAGMA busy_timeout=5000")
    con.execute("PRAGMA foreign_keys=ON")
    return con


def ensure_schema(db_path: Path | None = None) -> None:
    migration = Path(__file__).resolve().parent.parent / "db" / "migrations" / "0001_initial.sql"
    con = connect(db_path)
    con.executescript(migration.read_text())
    con.commit()
    con.close()


def normalize_text(text: str) -> str:
    """Line endings to \\n, NFC normalization."""
    return unicodedata.normalize("NFC", text.replace("\r\n", "\n").replace("\r", "\n"))


def content_sha(text: str) -> str:
    return hashlib.sha256(normalize_text(text).encode("utf-8")).hexdigest()


def normalize_key(s: str) -> str:
    """Exact normalized key: lowercase, stripped whitespace/punctuation."""
    return re.sub(r"[\s\W_]+", "", s.lower())


# ---- material ingestion ---------------------------------------------------------------

def ingest_material(skill_id: int, text: str, db_path: Path | None = None) -> tuple[int, bool]:
    """Create material (idempotent by content_sha256). Returns (material_id, created)."""
    con = connect(db_path)
    norm = normalize_text(text)
    sha = hashlib.sha256(norm.encode()).hexdigest()
    row = con.execute("SELECT id FROM materials WHERE content_sha256=?", (sha,)).fetchone()
    if row:
        con.close()
        return row["id"], False
    cur = con.execute(
        "INSERT INTO materials(skill_id, raw_text, normalized_text, content_sha256, created_at) "
        "VALUES(?,?,?,?,?)",
        (skill_id, text, norm, sha, _now()),
    )
    con.commit()
    mid = cur.lastrowid
    con.close()
    return mid, True


def create_run(material_id: int, model: str, db_path: Path | None = None) -> int:
    con = connect(db_path)
    cur = con.execute(
        "INSERT INTO extraction_runs(material_id, status, model, created_at, updated_at) "
        "VALUES(?,?,?,?,?)",
        (material_id, RUN_QUEUED, model, _now(), _now()),
    )
    con.commit()
    rid = cur.lastrowid
    con.close()
    return rid


def mark_run(rid: int, status: str, error: str | None = None, db_path: Path | None = None) -> None:
    con = connect(db_path)
    con.execute("UPDATE extraction_runs SET status=?, error_detail=?, updated_at=? WHERE id=?",
                (status, error, _now(), rid))
    con.commit()
    con.close()


def requeue_stale_runs(db_path: Path | None = None) -> int:
    """Requeue interrupted `running` runs at startup (worker crash recovery)."""
    con = connect(db_path)
    cur = con.execute("UPDATE extraction_runs SET status=?, updated_at=? WHERE status=?",
                      (RUN_QUEUED, _now(), RUN_RUNNING))
    con.commit()
    n = cur.rowcount
    con.close()
    return n


def retry_failed_run(rid: int, db_path: Path | None = None) -> bool:
    con = connect(db_path)
    row = con.execute("SELECT retries FROM extraction_runs WHERE id=?", (rid,)).fetchone()
    if not row or row["retries"] >= MAX_RETRY:
        con.close()
        return False
    con.execute("UPDATE extraction_runs SET status=?, retries=retries+1, updated_at=? WHERE id=?",
                (RUN_QUEUED, _now(), rid))
    con.commit()
    con.close()
    return True


# ---- source validation ----------------------------------------------------------------

def validate_unit_source(unit: dict, material: dict) -> tuple[bool, str]:
    """Exact quote/offset validation against the persisted normalized source."""
    norm = material["normalized_text"]
    start, end = unit.get("source_start"), unit.get("source_end")
    quote = unit.get("source_quote", "")
    if start is None or end is None or quote is None:
        return False, "missing source span or quote"
    if start < 0 or end <= start or end > len(norm):
        return False, f"invalid source span [{start}:{end}]"
    if norm[start:end] != quote:
        return False, f"quote does not match source at [{start}:{end}]"
    return True, "ok"


def entailment_ok(unit: dict) -> tuple[bool, str]:
    """Field-level entailment: every explanation/key point/example/pitfall must be
    entailed by the unit's quoted span (normalized-key containment)."""
    quote_norm = normalize_key(unit.get("source_quote", ""))
    if not quote_norm:
        return False, "empty source quote"
    for field in ("content", "example", "pitfall"):
        val = unit.get(field, "")
        if val and normalize_key(val) not in quote_norm:
            return False, f"field '{field}' not entailed by source quote"
    for kp in unit.get("key_points", []):
        if normalize_key(kp) not in quote_norm:
            return False, f"key point '{kp}' not entailed by source quote"
    return True, "ok"


def _create_unit(con: sqlite3.Connection, skill_id: int, unit: dict) -> int:
    cur = con.execute(
        "INSERT INTO learning_units(skill_id, content, source_material, source_start, source_end, "
        "source_quote, key_points, example, pitfall, accepted_misconceptions, status, created_at, updated_at) "
        "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (skill_id, unit.get("content", ""), unit.get("source_material"),
         unit.get("source_start"), unit.get("source_end"), unit.get("source_quote"),
         json.dumps(unit.get("key_points", []), ensure_ascii=False),
         unit.get("example"), unit.get("pitfall"),
         json.dumps(unit.get("accepted_misconceptions", []), ensure_ascii=False),
         UNIT_CANDIDATE, _now(), _now()),
    )
    return cur.lastrowid


def commit_candidates(skill_id: int, material_id: int, candidates: list[dict],
                      db_path: Path | None = None) -> dict:
    """Validate + persist candidates -> verified | duplicate | rejected.

    Exact normalized-key duplicate rule: a second candidate whose normalized content
    key matches an already-verified unit in the same skill becomes `duplicate`.
    """
    material = connect(db_path).execute(
        "SELECT normalized_text FROM materials WHERE id=?", (material_id,)).fetchone()
    con = connect(db_path)
    seen: set[str] = set()
    stats = {"verified": 0, "duplicate": 0, "rejected": 0}
    try:
        for c in candidates:
            ok, err = validate_unit_source(c, material)
            if not ok:
                stats["rejected"] += 1
                c["status"] = UNIT_REJECTED
                c["reject_reason"] = err
                _create_unit(con, skill_id, c)
                continue
            ok2, err2 = entailment_ok(c)
            if not ok2:
                stats["rejected"] += 1
                c["status"] = UNIT_REJECTED
                c["reject_reason"] = err2
                _create_unit(con, skill_id, c)
                continue
            key = normalize_key(c.get("content", ""))
            if key in seen:
                stats["duplicate"] += 1
                c["status"] = UNIT_DUPLICATE
                _create_unit(con, skill_id, c)
                continue
            seen.add(key)
            stats["verified"] += 1
            c["status"] = UNIT_VERIFIED
            uid = _create_unit(con, skill_id, c)
            con.execute("UPDATE learning_units SET status=? WHERE id=?",
                        (UNIT_VERIFIED, uid))
        con.commit()
    finally:
        con.close()
    return stats
