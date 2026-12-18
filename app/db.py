"""SQLite connections and migrations.

One short transaction per piece of work. Never hold a transaction open while
waiting for a model: other requests would queue behind it.
"""

import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

MIGRATIONS = Path(__file__).parent / "migrations"


def _iter_statements(sql: str) -> Iterator[str]:
    """Yield complete SQL statements while ignoring comment-only chunks."""
    buffer: list[str] = []
    for line in sql.splitlines(keepends=True):
        stripped = line.strip()
        if not buffer and (not stripped or stripped.startswith("--")):
            continue
        buffer.append(line)
        candidate = "".join(buffer)
        if sqlite3.complete_statement(candidate):
            if candidate.strip():
                yield candidate
            buffer.clear()
    remainder = "".join(buffer).strip()
    if remainder:
        yield remainder


class Database:
    """SQLite database helper managing short transactions and atomic migrations."""

    def __init__(self, path: str):
        self.path = path
        Path(path).parent.mkdir(parents=True, exist_ok=True)

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.path, timeout=10, isolation_level=None)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("PRAGMA busy_timeout = 10000")
        return conn

    @contextmanager
    def session(self, write: bool = False) -> Iterator[sqlite3.Connection]:
        """Commit if the block succeeds, roll back if it raises."""
        conn = self._connect()
        try:
            # IMMEDIATE takes the write lock now, so two writers cannot deadlock.
            conn.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            yield conn
            conn.execute("COMMIT")
        except BaseException:
            if conn.in_transaction:
                conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def migrate(self) -> list[str]:
        """Apply new .sql files atomically in name order. Safe to run many times."""
        conn = self._connect()
        applied: list[str] = []
        try:
            conn.execute("PRAGMA journal_mode = WAL")  # readers do not block the writer
            conn.execute("CREATE TABLE IF NOT EXISTS schema_version (name TEXT PRIMARY KEY)")
            done = {row["name"] for row in conn.execute("SELECT name FROM schema_version")}
            for script in sorted(MIGRATIONS.glob("*.sql")):
                if script.name in done:
                    continue
                sql = script.read_text(encoding="utf-8")
                # Execute statement-by-statement inside an explicit transaction instead of
                # executescript(), which issues an implicit COMMIT and breaks atomicity.
                try:
                    conn.execute("BEGIN IMMEDIATE")
                    for statement in _iter_statements(sql):
                        conn.execute(statement)
                    conn.execute(
                        "INSERT INTO schema_version (name) VALUES (?)",
                        (script.name,),
                    )
                    conn.execute("COMMIT")
                except BaseException:
                    if conn.in_transaction:
                        conn.execute("ROLLBACK")
                    raise
                applied.append(script.name)
            return applied
        finally:
            conn.close()
