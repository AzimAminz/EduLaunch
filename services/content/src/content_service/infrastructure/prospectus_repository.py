from __future__ import annotations

from uuid import UUID

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from ..domain.prospectus import ProspectusProgramme

STALE_MINUTES = 60
KEEP_RUNS = 5


class PostgresProspectusRuns:
    """Prospectus readings in the `content` schema (content_svc role)."""

    def __init__(self, pool: ConnectionPool) -> None:
        self._pool = pool

    def start(
        self,
        institution_id: UUID,
        file_name: str,
        sha256: str,
        source_url: str | None,
        requested_by: UUID | None,
        pages: int,
    ) -> UUID | None:
        """None while another reading of this institution is still running."""
        with self._pool.connection() as conn:
            conn.execute(
                """update prospectus_run set status = 'failed', error = 'stopped: the service restarted', finished_at = now()
                   where institution_id = %s and status = 'running' and started_at < now() - make_interval(mins => %s)""",
                (institution_id, STALE_MINUTES),
            )
            if conn.execute(
                "select 1 from prospectus_run where institution_id = %s and status = 'running'", (institution_id,)
            ).fetchone():
                return None
            row = conn.execute(
                """insert into prospectus_run (institution_id, file_name, sha256, source_url, requested_by, pages)
                   values (%s, %s, %s, %s, %s, %s) returning id""",
                (institution_id, file_name, sha256, source_url, requested_by, pages),
            ).fetchone()
            return row[0]

    def already_read(self, institution_id: UUID, sha256: str) -> bool:
        """The same file was read for this institution and is still among the kept readings."""
        with self._pool.connection() as conn:
            return bool(
                conn.execute(
                    "select 1 from prospectus_run where institution_id = %s and sha256 = %s and status = 'done'",
                    (institution_id, sha256),
                ).fetchone()
            )

    def progress(self, run_id: UUID, pages_read: int) -> None:
        with self._pool.connection() as conn:
            conn.execute("update prospectus_run set pages_read = %s where id = %s", (pages_read, run_id))

    def finish(self, run_id: UUID, found: list[ProspectusProgramme], pages_read: int) -> None:
        with self._pool.connection() as conn, conn.transaction():
            with conn.cursor() as cur:
                cur.executemany(
                    """insert into prospectus_found (run_id, position, name, level, duration_semesters, page, quote)
                       values (%s, %s, %s, %s, %s, %s, %s)""",
                    [(run_id, i, p.name, p.level, p.duration_semesters, p.page, p.quote) for i, p in enumerate(found)],
                )
            row = conn.execute(
                """update prospectus_run set status = 'done', found = %s, pages_read = %s, finished_at = now()
                   where id = %s returning institution_id""",
                (len(found), pages_read, run_id),
            ).fetchone()
            conn.execute(
                """delete from prospectus_run where institution_id = %s and id not in (
                     select id from prospectus_run where institution_id = %s order by started_at desc limit %s)""",
                (row[0], row[0], KEEP_RUNS),
            )

    def fail(self, run_id: UUID, error: str, pages_read: int) -> None:
        with self._pool.connection() as conn:
            conn.execute(
                "update prospectus_run set status = 'failed', error = %s, pages_read = %s, finished_at = now() where id = %s",
                (error[:500], pages_read, run_id),
            )

    def latest(self, institution_id: UUID) -> dict | None:
        """The newest reading with what it found, for the admin page."""
        # A cursor of its own: setting row_factory on the pooled connection would leak to its next user.
        with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
            run = cur.execute(
                """select id, file_name, source_url, status, pages, pages_read, found, error, started_at, finished_at
                   from prospectus_run where institution_id = %s order by started_at desc limit 1""",
                (institution_id,),
            ).fetchone()
            if not run:
                return None
            rows = cur.execute(
                """select name, level, duration_semesters, page, quote from prospectus_found
                   where run_id = %s order by position""",
                (run["id"],),
            ).fetchall()
        return {
            "id": str(run["id"]),
            "fileName": run["file_name"],
            "sourceUrl": run["source_url"],
            "status": run["status"],
            "pages": run["pages"],
            "pagesRead": run["pages_read"],
            "found": run["found"],
            "error": run["error"],
            "startedAt": run["started_at"].isoformat(),
            "finishedAt": run["finished_at"].isoformat() if run["finished_at"] else None,
            "programmes": [
                {
                    "name": r["name"],
                    "level": r["level"],
                    "durationSemesters": r["duration_semesters"],
                    "page": r["page"],
                    "quote": r["quote"],
                }
                for r in rows
            ],
        }
