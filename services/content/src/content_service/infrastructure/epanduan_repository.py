from __future__ import annotations

from uuid import UUID

from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool

from ..domain.epanduan import FoundProgramme
from ..domain.ports import EpanduanRuns

# A run still "running" after this long was cut off (for example the service restarted) and no longer blocks.
# Thirteen categories for a large university can take 15-20 minutes.
STALE_MINUTES = 90
# Panels asked for this recently are read after a restart; older ones are asked for again by an admin.
RESUME_HOURS = 24
# Older runs are removed; the newest few per institution are kept for comparison.
KEEP_RUNS = 5


class PostgresEpanduanRuns(EpanduanRuns):
    """Uses the content_svc role, whose search_path is the `content` schema."""

    def __init__(self, pool: ConnectionPool) -> None:
        self._pool = pool

    def start(self, institution_code: str, requested_by: UUID | None) -> UUID | None:
        with self._pool.connection() as conn:
            conn.execute(
                """update import_run set status = 'failed', error = 'stopped: the service restarted', finished_at = now()
                   where institution_code = %s and status = 'running'
                     and started_at < now() - make_interval(mins => %s)""",
                (institution_code, STALE_MINUTES),
            )
            busy = conn.execute(
                "select 1 from import_run where institution_code = %s and status = 'running'", (institution_code,)
            ).fetchone()
            if busy:
                return None
            row = conn.execute(
                "insert into import_run (institution_code, requested_by) values (%s, %s) returning id",
                (institution_code, requested_by),
            ).fetchone()
            return row[0]

    def progress(self, run_id: UUID, pages_read: int, category: str | None = None) -> None:
        with self._pool.connection() as conn:
            conn.execute(
                "update import_run set pages_read = %s, current_category = coalesce(%s, current_category) where id = %s",
                (pages_read, category, run_id),
            )

    def finish(self, run_id: UUID, programmes: list[FoundProgramme], pages_read: int) -> None:
        with self._pool.connection() as conn, conn.transaction():
            with conn.cursor() as cur:
                cur.executemany(
                    "insert into import_program (run_id, code, data) values (%s, %s, %s)",
                    [(run_id, p.code, Jsonb(p.to_dict())) for p in programmes],
                )
            row = conn.execute(
                """update import_run set status = 'done', found = %s, pages_read = %s, finished_at = now()
                   where id = %s returning institution_code""",
                (len(programmes), pages_read, run_id),
            ).fetchone()
            conn.execute(
                """delete from import_run where institution_code = %s and id not in (
                     select id from import_run where institution_code = %s order by started_at desc limit %s)""",
                (row[0], row[0], KEEP_RUNS),
            )

    def fail(self, run_id: UUID, error: str, pages_read: int) -> None:
        with self._pool.connection() as conn:
            conn.execute(
                "update import_run set status = 'failed', error = %s, pages_read = %s, finished_at = now() where id = %s",
                (error[:500], pages_read, run_id),
            )

    def latest(self, institution_code: str) -> dict | None:
        with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                "select * from import_run where institution_code = %s order by started_at desc limit 1",
                (institution_code,),
            )
            run = cur.fetchone()
            if not run:
                return None
        return {
            "id": str(run["id"]),
            "institutionCode": run["institution_code"],
            "status": run["status"],
            "pagesRead": run["pages_read"],
            "currentCategory": run.get("current_category"),
            "found": run["found"],
            "error": run["error"],
            "startedAt": run["started_at"].isoformat(),
            "finishedAt": run["finished_at"].isoformat() if run["finished_at"] else None,
            # From the newest finished run: a later one that failed does not hide what is known.
            "programmes": self.last_found(institution_code),
        }

    def found(self, institution_code: str, codes: list[str]) -> list[dict]:
        if not codes:
            return []
        with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """select f.data from import_program f
                   where f.run_id = (select id from import_run where institution_code = %s and status = 'done'
                                     order by started_at desc limit 1)
                     and f.code = any(%s)""",
                (institution_code, codes),
            )
            return [r["data"] for r in cur.fetchall()]

    def last_found(self, institution_code: str) -> list[dict]:
        with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """select f.data from import_program f
                   where f.run_id = (select id from import_run where institution_code = %s and status = 'done'
                                     order by started_at desc limit 1)
                   order by f.code""",
                (institution_code,),
            )
            return [r["data"] for r in cur.fetchall()]

    def seen(self) -> dict[str, list[str]]:
        with self._pool.connection() as conn:
            return {r[0]: r[1] for r in conn.execute("select institution_code, keys from import_seen").fetchall()}

    def mark_seen(self, institution_code: str, keys: list[str]) -> None:
        with self._pool.connection() as conn:
            conn.execute(
                """insert into import_seen (institution_code, keys) values (%s, %s)
                   on conflict (institution_code) do update set keys = excluded.keys, seen_at = now()""",
                (institution_code, Jsonb(keys)),
            )

    def recover(self) -> list[tuple[str, str, str]]:
        with self._pool.connection() as conn:
            conn.execute(
                """update import_run set status = 'failed', error = 'stopped: the service restarted', finished_at = now()
                   where status = 'running'"""
            )
            conn.execute(
                """update import_requirement set status = 'failed', error = 'stopped: the service restarted'
                   where status = 'pending' and requested_at < now() - make_interval(hours => %s)""",
                (RESUME_HOURS,),
            )
            rows = conn.execute(
                "select jenprog, category, code from import_requirement where status = 'pending' order by jenprog desc, category, code"
            ).fetchall()
            return [(r[0], r[1], r[2]) for r in rows]

    def request_special(self, items: list[tuple[str, str, str]]) -> None:
        with self._pool.connection() as conn, conn.cursor() as cur:
            cur.executemany(
                """insert into import_requirement (code, jenprog, category, status, requested_at)
                   values (%s, %s, %s, 'pending', now())
                   on conflict (code, category) do update set status = 'pending', error = null, requested_at = now()""",
                [(code, jenprog, category) for jenprog, category, code in items],
            )

    def save_special(self, code: str, category: str, text: str | None) -> None:
        with self._pool.connection() as conn:
            conn.execute(
                """update import_requirement set status = 'done', special_text = %s, error = null, read_at = now()
                   where code = %s and category = %s""",
                (text, code, category),
            )

    def fail_special(self, items: list[tuple[str, str, str]], error: str) -> None:
        with self._pool.connection() as conn, conn.cursor() as cur:
            cur.executemany(
                """update import_requirement set status = 'failed', error = %s
                   where code = %s and category = %s and status = 'pending'""",
                [(error[:500], code, category) for _, category, code in items],
            )

    def how_far(self, institution_code: str, codes: list[str]) -> dict:
        with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """select id, status, pages_read, current_category, found from import_run
                   where institution_code = %s order by started_at desc limit 1""",
                (institution_code,),
            )
            run = cur.fetchone()
            cur.execute(
                "select status, count(*) as n from import_requirement where code = any(%s) group by status",
                (codes,),
            )
            counts = {r["status"]: r["n"] for r in cur.fetchall()}
        return {
            "run": {
                "id": str(run["id"]),
                "status": run["status"],
                "pagesRead": run["pages_read"],
                "currentCategory": run["current_category"],
                "found": run["found"],
            }
            if run
            else None,
            "special": {s: counts.get(s, 0) for s in ("pending", "done", "failed")},
        }

    def special(self, codes: list[str]) -> list[dict]:
        if not codes:
            return []
        with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                "select * from import_requirement where code = any(%s) order by code, jenprog desc, category",
                (codes,),
            )
            return [
                {
                    "code": r["code"],
                    "jenprog": r["jenprog"],
                    "category": r["category"],
                    "status": r["status"],
                    "text": r["special_text"],
                    "error": r["error"],
                    "readAt": r["read_at"].isoformat() if r["read_at"] else None,
                }
                for r in cur.fetchall()
            ]
