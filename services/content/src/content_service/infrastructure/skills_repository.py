from __future__ import annotations

from collections.abc import Iterable
from uuid import UUID

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from ..domain.skills import SkillProgramme, Standard

KEEP_RUNS = 20
_RUN = "id, status, pages, pages_read, found, added, removed, error, started_at, finished_at"


class PostgresSkills:
    """JPK's accredited programmes, as last read, and the field of study of each course (`content` schema)."""

    def __init__(self, pool: ConnectionPool) -> None:
        self._pool = pool

    # --- readings ---

    def start(self, requested_by: UUID | None) -> UUID | None:
        """None while another reading is still going."""
        with self._pool.connection() as conn:
            row = conn.execute(
                "insert into skill_run (requested_by) values (%s) on conflict do nothing returning id", (requested_by,)
            ).fetchone()
            return row[0] if row else None

    def clear_stopped(self) -> None:
        """A reading cut off when the service stopped would otherwise block the next one."""
        with self._pool.connection() as conn:
            conn.execute(
                "update skill_run set status = 'failed', error = 'stopped', finished_at = now() where status = 'running'"
            )

    def progress(self, run_id: UUID, pages_read: int, pages: int) -> None:
        with self._pool.connection() as conn:
            conn.execute("update skill_run set pages_read = %s, pages = %s where id = %s", (pages_read, pages, run_id))

    def finish(self, run_id: UUID, programmes: list[SkillProgramme]) -> None:
        """The new list takes the place of the old one, all at once."""
        with self._pool.connection() as conn, conn.transaction():
            before = {(r[0], r[1]) for r in conn.execute("select name, level from skill_programme").fetchall()}
            now = {(p.name, p.level) for p in programmes}
            conn.execute("delete from skill_programme")
            with conn.cursor() as cur:
                cur.executemany(
                    "insert into skill_programme (name, level, codes, centres) values (%s, %s, %s, %s)",
                    [(p.name, p.level, list(p.codes), p.centres) for p in programmes],
                )
            conn.execute(
                """update skill_run set status = 'done', found = %s, added = %s, removed = %s, finished_at = now()
                   where id = %s""",
                (len(programmes), len(now - before), len(before - now), run_id),
            )
            conn.execute(
                "delete from skill_run where id not in (select id from skill_run order by started_at desc limit %s)",
                (KEEP_RUNS,),
            )

    def fail(self, run_id: UUID, error: str) -> None:
        with self._pool.connection() as conn:
            conn.execute(
                "update skill_run set status = 'failed', error = %s, finished_at = now() where id = %s", (error[:500], run_id)
            )

    def count(self) -> int:
        with self._pool.connection() as conn:
            return conn.execute("select count(*) from skill_programme").fetchone()[0]

    def latest(self) -> dict | None:
        with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
            r = cur.execute(f"select {_RUN} from skill_run order by started_at desc limit 1").fetchone()
        return _run(r) if r else None

    def read_at(self) -> str | None:
        """When the list now shown was read."""
        with self._pool.connection() as conn:
            row = conn.execute("select max(finished_at) from skill_run where status = 'done'").fetchone()
        return row[0].isoformat() if row[0] else None

    # --- industries and fields ---

    def save_industries(self, standards: Iterable[Standard]) -> None:
        with self._pool.connection() as conn, conn.cursor() as cur:
            cur.executemany(
                """insert into noss_industry (code, division, industry) values (%s, %s, %s)
                   on conflict (code) do update set division = excluded.division, industry = excluded.industry""",
                [(s.code, s.division, s.industry) for s in standards],
            )

    def unsorted(self) -> list[dict]:
        """Courses no field was looked for yet: name, NOSS codes, and the industries those are registered under."""
        with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
            return cur.execute(
                """select p.name, array_agg(distinct c.code) as codes,
                          coalesce(array_agg(distinct i.division) filter (where i.division is not null), '{}') as divisions,
                          coalesce(array_agg(distinct i.industry) filter (where i.industry is not null), '{}') as industries
                   from skill_programme p cross join unnest(p.codes) as c(code) left join noss_industry i on i.code = c.code
                   where not exists (select 1 from course_field f where f.name = p.name)
                   group by p.name order by p.name"""
            ).fetchall()

    def sorted_names(self) -> set[str]:
        with self._pool.connection() as conn:
            return {r[0] for r in conn.execute("select name from course_field").fetchall()}

    def place(self, name: str, field_key: str | None, method: str) -> None:
        """An admin's choice is never replaced by the AI's."""
        with self._pool.connection() as conn:
            conn.execute(
                """insert into course_field (name, field_key, method) values (%s, %s, %s)
                   on conflict (name) do update set field_key = excluded.field_key, method = excluded.method, decided_at = now()
                   where excluded.method = 'admin' or course_field.method = 'ai'""",
                (name, field_key, method),
            )

    # --- the other fields a programme or course prepares for ---

    def industries_of(self) -> dict[str, list[str]]:
        """The industries each course now offered is registered under."""
        with self._pool.connection() as conn:
            rows = conn.execute(
                """select p.name, array_agg(distinct i.industry) from skill_programme p cross join unnest(p.codes) as c(code)
                   join noss_industry i on i.code = c.code group by p.name"""
            ).fetchall()
        return dict(rows)

    def related(self) -> list[dict]:
        with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
            return cur.execute("select kind, name, field_keys as fields, method from related_field order by kind, name").fetchall()

    def relate(self, kind: str, name: str, fields: list[str], method: str) -> None:
        """An admin's choice is never replaced by the AI's."""
        with self._pool.connection() as conn:
            conn.execute(
                """insert into related_field (kind, name, field_keys, method) values (%s, %s, %s, %s)
                   on conflict (kind, name) do update set field_keys = excluded.field_keys, method = excluded.method, decided_at = now()
                   where excluded.method = 'admin' or related_field.method = 'ai'""",
                (kind, name, fields, method),
            )

    # --- what the pages show ---

    def courses(self) -> list[dict]:
        """Every course now offered, with its field (None: none fits, or not looked for yet)."""
        with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
            return cur.execute(
                """select p.name, p.level, p.centres, p.codes, f.field_key as field, f.method
                   from skill_programme p left join course_field f on f.name = p.name order by p.name, p.level"""
            ).fetchall()

    def main_fields(self) -> dict[str, dict]:
        with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
            return {r["name"]: r for r in cur.execute("select name, field_key as field, method from course_field").fetchall()}


def _run(r: dict) -> dict:
    return {
        "id": str(r["id"]),
        "status": r["status"],
        "pages": r["pages"],
        "pagesRead": r["pages_read"],
        "found": r["found"],
        "added": r["added"],
        "removed": r["removed"],
        "error": r["error"],
        "startedAt": r["started_at"].isoformat(),
        "finishedAt": r["finished_at"].isoformat() if r["finished_at"] else None,
    }
