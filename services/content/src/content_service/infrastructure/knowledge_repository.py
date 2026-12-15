from __future__ import annotations

import itertools
import re

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from ..domain.knowledge import Chunk


def _vector(values: list[float]) -> str:
    return "[" + ",".join(f"{v:.6f}" for v in values) + "]"


class PostgresKnowledge:
    def __init__(self, pool: ConnectionPool) -> None:
        self._pool = pool

    def start_build(self) -> str:
        with self._pool.connection() as conn:
            return str(conn.execute("insert into knowledge_build default values returning id").fetchone()[0])  # type: ignore[index]

    def finish_build(self, build_id: str, chunks: int | None, error: str | None = None) -> None:
        with self._pool.connection() as conn:
            conn.execute(
                "update knowledge_build set finished_at = now(), chunks = %s, error = %s where id = %s",
                (chunks, error, build_id),
            )

    def latest_build(self) -> dict | None:
        with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
            return cur.execute(
                "select started_at, finished_at, chunks, error from knowledge_build order by started_at desc limit 1"
            ).fetchone()

    def replace(self, chunks: list[Chunk], embeddings: list[list[float]]) -> None:
        """Swaps the whole knowledge in one transaction, so a question never sees half a rebuild."""
        with self._pool.connection() as conn, conn.transaction():
            conn.execute("delete from knowledge_chunk")
            with conn.cursor() as cur:
                cur.executemany(
                    "insert into knowledge_chunk (source_kind, source_key, part, title, url, official_url, chunk_text, embedding)"
                    " values (%s, %s, %s, %s, %s, %s, %s, %s::extensions.vector)",
                    [
                        (c.kind, c.key, c.part, c.title, c.url, c.official_url, c.text, _vector(e))
                        for c, e in zip(chunks, embeddings, strict=True)
                    ],
                )

    def by_vector(self, embedding: list[float], limit: int) -> list[str]:
        with self._pool.connection() as conn:
            rows = conn.execute(
                "select id from knowledge_chunk order by embedding operator(extensions.<=>) %s::extensions.vector limit %s",
                (_vector(embedding), limit),
            ).fetchall()
        return [str(r[0]) for r in rows]

    def nearest_distance(self, embedding: list[float]) -> float | None:
        """Cosine distance to the closest passage: how far the question is from anything EduLaunch knows."""
        with self._pool.connection() as conn:
            row = conn.execute(
                "select embedding operator(extensions.<=>) %s::extensions.vector from knowledge_chunk"
                " order by embedding operator(extensions.<=>) %s::extensions.vector limit 1",
                (_vector(embedding), _vector(embedding)),
            ).fetchone()
        return float(row[0]) if row else None

    def by_keywords(self, question: str, limit: int) -> list[str]:
        """Passages sharing any word with the question, those sharing more (and rarer) words first; any word, because
        a question in English or with filler words shares only some words with the Malay sources."""
        words = list(dict.fromkeys(w for w in re.findall(r"[^\W_]{3,}", question.lower())))[:20]
        if not words:
            return []
        with self._pool.connection() as conn:
            rows = conn.execute(
                "select id from knowledge_chunk, to_tsquery('simple', %s) q where search @@ q"
                " order by ts_rank_cd(search, q) desc, ts_rank(search, q) desc limit %s",
                (" | ".join(words), limit),
            ).fetchall()
        return [str(r[0]) for r in rows]

    def by_title(self, question: str, limit: int) -> list[tuple[str, int]]:
        """Passages whose title has the most word pairs from the question side by side, shorter titles first: for
        "syarat Diploma Sains Komputer", "Diploma Sains Komputer" ranks above "Sarjana Muda Sains Komputer (...)"."""
        words = re.findall(r"[^\W_]{2,}", question.lower())[:30]
        pairs = list(dict.fromkeys(f"{a} <-> {b}" for a, b in itertools.pairwise(words)))
        if not pairs:
            return []
        with self._pool.connection() as conn:
            rows = conn.execute(
                "select k.id, m.hits from knowledge_chunk k cross join lateral ("
                "  select count(*) as hits from unnest(%s::text[]) p where to_tsvector('simple', k.title) @@ to_tsquery('simple', p)"
                ") m where m.hits > 0 order by m.hits desc, length(k.title) limit %s",
                (pairs, limit),
            ).fetchall()
        return [(str(r[0]), int(r[1])) for r in rows]

    def title_words(self, question: str) -> list[tuple[str, str]]:
        """Passages whose title has a distinctive word of the question (in at most 30 titles, so "malaysia" or
        "universiti" do not count): (id, title)."""
        words = list(dict.fromkeys(w for w in re.findall(r"[^\W\d_]{5,}", question.lower())))[:15]
        if not words:
            return []
        with self._pool.connection() as conn:
            rows = conn.execute(
                "with w as (select unnest(%s::text[]) as word),"
                " hits as (select w.word, k.id, k.title from w join knowledge_chunk k"
                "   on to_tsvector('simple', k.title) @@ to_tsquery('simple', w.word)),"
                " rare as (select word from hits group by word having count(*) <= 30)"
                " select distinct hits.id::text, hits.title from hits join rare using (word)",
                (words,),
            ).fetchall()
        return [(r[0], r[1]) for r in rows]

    def ids_for(self, kind: str, key: str) -> list[str]:
        with self._pool.connection() as conn:
            rows = conn.execute(
                "select id::text from knowledge_chunk where source_kind = %s and source_key = %s order by part",
                (kind, key),
            ).fetchall()
        return [r[0] for r in rows]

    def programme_facts(self, keys: list[str]) -> dict[str, str]:
        """The facts passage (part 0) of each programme: its duration, merit and so on."""
        if not keys:
            return {}
        with self._pool.connection() as conn:
            rows = conn.execute(
                "select source_key, id::text from knowledge_chunk where source_kind = 'programme' and part = 0 and source_key = any(%s)",
                (keys,),
            ).fetchall()
        return {r[0]: r[1] for r in rows}

    def chunks(self, ids: list[str]) -> dict[str, dict]:
        if not ids:
            return {}
        with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
            rows = cur.execute(
                "select id::text, source_kind, source_key, part, title, url, official_url, chunk_text from knowledge_chunk"
                " where id = any(%s::uuid[])",
                (ids,),
            ).fetchall()
        return {r["id"]: r for r in rows}

    def log(self, lang: str, question: str, source_keys: list[str], grounded: bool, latency_ms: int) -> None:
        with self._pool.connection() as conn:
            conn.execute(
                "insert into ask_log (lang, question, source_keys, grounded, latency_ms) values (%s, %s, %s, %s, %s)",
                (lang, question, source_keys, grounded, latency_ms),
            )
