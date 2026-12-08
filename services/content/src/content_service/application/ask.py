"""Ask AI: answers questions about published programmes and careers from the catalogue's own facts (retrieval first,
then a free local model writes a short answer that cites them). Nothing about the student is sent to the model; the
log keeps the question, never who asked."""

from __future__ import annotations

import logging
import re
import threading
import time
from collections import defaultdict, deque
from dataclasses import astuple

import httpx

from ..domain.guard import classify, clean
from ..domain.knowledge import (
    Chunk,
    Passage,
    asks_about_own_eligibility,
    attribute_lists,
    build_messages,
    career_chunk,
    check_citations,
    critical_careers_chunks,
    fuse,
    institution_chunks,
    is_refusal,
    leaks_instructions,
    programme_chunks,
    unknown_programme_names,
    unsupported_negative,
    verify_numbers,
)
from ..infrastructure.catalogue_client import CatalogueClient
from ..infrastructure.knowledge_repository import PostgresKnowledge
from ..infrastructure.local_models import LocalModels, ModelUnavailable

log = logging.getLogger(__name__)

EMBED_BATCH = 16
SEARCH_DEPTH = 20
RATE_WINDOW_SECONDS = 600
RATE_MAX = 20
OFF_TOPIC_DISTANCE = 0.69  # measured: education and career questions <= 0.65, others >= 0.71
MAX_EARLIER = 3
MAX_EXTRA = 2
NAMED_PAIRS = 3
MAX_PINNED = 3
PINNED_OTHERS = 2
IN_DEMAND = re.compile(
    r"\b(femes|famous|popular|laku|hot|trending|permintaan tinggi|banyak permintaan|diperlukan|banyak peluang"
    r"|in demand|high demand|kritikal|critical)\b",
    re.IGNORECASE,
)
RETRY_WITHIN_SECONDS = 12
# Not logged as written: the text may say who the student is or how they feel.
SENSITIVE = {"personal_data", "self_harm"}


class BuildKnowledge:
    def __init__(self, catalogue: CatalogueClient, models: LocalModels, knowledge: PostgresKnowledge) -> None:
        self._catalogue = catalogue
        self._models = models
        self._knowledge = knowledge
        self._lock = threading.Lock()

    def collect(self) -> list[Chunk]:
        institutions = self._catalogue.institutions()
        nec_names = self._catalogue.nec_names()
        programmes = [self._catalogue.programme(p["id"]) for p in self._catalogue.programmes()]
        requirements: dict[str, list[dict]] = defaultdict(list)
        for r in self._catalogue.requirements([p["id"] for p in programmes]):
            requirements[r["programId"]].append(r)
        chunks: list[Chunk] = []
        for p in programmes:
            nec = p.get("necCode") or (p.get("details") or {}).get("necCode")
            chunks.extend(
                programme_chunks(
                    p, institutions.get(p.get("institutionId") or ""), nec_names.get(nec or ""), requirements[p["id"]]
                )
            )
        offered: dict[str, list[dict]] = defaultdict(list)
        for p in programmes:
            if p.get("institutionId") in institutions:
                offered[p["institutionId"]].append(p)
        for institution_id, items in offered.items():
            chunks.extend(institution_chunks(institution_id, institutions[institution_id], items))
        try:
            careers = self._catalogue.careers()
        except httpx.HTTPError:
            log.warning("MASCO careers unavailable; building without them")
            careers = {}
        if careers.get("release"):
            edition = careers["release"].get("edition", "MASCO")
            by_nec: dict[str, list[str]] = defaultdict(list)
            for p in programmes:
                nec = p.get("necCode") or (p.get("details") or {}).get("necCode")
                if nec:
                    where = institutions.get(p.get("institutionId") or "")
                    by_nec[nec].append(f"{p['name']} ({where})" if where else p["name"])
            chunks.extend(career_chunk(u, edition, nec_names, by_nec) for u in careers["unitGroups"])
            chunks.extend(critical_careers_chunks(careers["unitGroups"], edition))
        return chunks

    def run(self) -> int:
        """Rebuilds everything; one at a time. Returns the number of passages."""
        if not self._lock.acquire(blocking=False):
            raise RuntimeError("a rebuild is already running")
        build_id = self._knowledge.start_build()
        try:
            chunks = self.collect()
            embeddings: list[list[float]] = []
            for i in range(0, len(chunks), EMBED_BATCH):
                embeddings.extend(
                    self._models.embed_documents([(c.title, c.text) for c in chunks[i : i + EMBED_BATCH]])
                )
            self._knowledge.replace(chunks, embeddings)
            self._knowledge.finish_build(build_id, len(chunks))
            return len(chunks)
        except Exception as err:
            log.exception("knowledge rebuild failed")
            self._knowledge.finish_build(build_id, None, str(err)[:500])
            raise
        finally:
            self._lock.release()


class AskQuestion:
    def __init__(self, models: LocalModels, knowledge: PostgresKnowledge) -> None:
        self._models = models
        self._knowledge = knowledge
        self._recent: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def allowed(self, account_id: str) -> bool:
        now = time.monotonic()
        with self._lock:
            q = self._recent[account_id]
            while q and now - q[0] > RATE_WINDOW_SECONDS:
                q.popleft()
            if len(q) >= RATE_MAX:
                return False
            q.append(now)
            return True

    def retrieve(self, question: str, earlier: list[str] | None = None) -> tuple[list[Passage], float | None, bool]:
        passages, distance, named, _ = self._retrieve(question, earlier)
        return passages, distance, named

    def _retrieve(
        self, question: str, earlier: list[str] | None = None
    ) -> tuple[list[Passage], float | None, bool, set[str]]:
        """Passages for the question, and how far it is from anything EduLaunch knows. A follow-up ("how long is it?")
        is also searched together with the question before it."""
        texts = [question, *(earlier or [])[-1:]]
        titles = [self._knowledge.by_title(q, SEARCH_DEPTH) for q in texts]
        rankings = [self._knowledge.by_keywords(q, SEARCH_DEPTH) for q in texts] + [[i for i, _ in t] for t in titles]
        # A programme, institution or career named in the question (three or more word pairs of its title, side by
        # side) goes first, whatever the other rankings say. For a follow-up, the one named just before.
        named = next((t for t in titles if t and t[0][1] >= NAMED_PAIRS), [])
        pinned = [i for i, hits in named if hits == named[0][1]][:2]
        # A short name said in full ("pembangun perisian", "atendan") is pinned too: every word of the title's name
        # (after "Kerjaya:" and before any bracket) is in the question.
        # "Which jobs are in demand / popular now?" always gets KESUMA's critical-occupation list.
        if IN_DEMAND.search(question):
            pinned = self._knowledge.ids_for("career", "critical")[:2] + pinned
        spoken = set(re.findall(r"[^\W_]+", " ".join(texts).lower()))
        candidates = self._knowledge.title_words(" ".join(texts))
        for i, title in sorted(candidates, key=lambda c: len(c[1])):
            name = re.findall(r"[^\W_]+", title.split(":", 1)[-1].split("(", 1)[0].lower())
            if name and set(name) <= spoken and i not in pinned and len(pinned) < MAX_PINNED:
                pinned.append(i)
        distance: float | None = None
        queries = [question] + ([f"{earlier[-1]} {question}"] if earlier else [])
        for i, q in enumerate(queries):
            try:
                embedding = self._models.embed_query(q)
            except ModelUnavailable:
                break
            rankings.insert(i, self._knowledge.by_vector(embedding, SEARCH_DEPTH))
            d = self._knowledge.nearest_distance(embedding)
            if d is not None:
                distance = d if distance is None else min(distance, d)
        ids = fuse(*rankings)
        # With something named, fewer other passages: they only distract a small model.
        others = [i for i in ids if i not in pinned][: (PINNED_OTHERS if pinned else len(ids))]
        ids = pinned + others
        rows = self._knowledge.chunks(ids)
        # A programme's requirements passage brings its facts passage along, so "how long is it?" after "what are the
        # requirements?" finds the duration.
        found = [rows[i] for i in ids if i in rows]
        need = list(dict.fromkeys(r["source_key"] for r in found if r["source_kind"] == "programme" and r["part"] > 0))
        facts = self._knowledge.programme_facts(need[:MAX_EXTRA]) if need else {}
        if facts:
            rows.update(self._knowledge.chunks(list(facts.values())))
            ordered: list[str] = []
            for i in ids:
                ordered.append(i)
                key = rows[i]["source_key"] if i in rows else None
                if key in facts and facts[key] not in ordered and facts[key] not in ids:
                    ordered.append(facts.pop(key))
            ids = ordered
        passages = [
            Passage(n, r["source_kind"], r["source_key"], r["title"], r["url"], r["official_url"], r["chunk_text"])
            for n, r in enumerate((rows[i] for i in ids if i in rows), start=1)
        ]
        # Whether the question names something EduLaunch has, however far its wording is from our passages.
        pinned_keys = {rows[i]["source_key"] for i in pinned if i in rows}
        return passages, distance, bool(candidates), pinned_keys

    def _log(self, lang: str, question: str, keys: list[str], grounded: bool, started: float) -> None:
        self._knowledge.log(lang, question, keys, grounded, int((time.monotonic() - started) * 1000))

    def _answer(
        self, question: str, lang: str, passages: list[Passage], context: list[str]
    ) -> tuple[str, list[int], bool]:
        """The model's answer, its citations, and whether it passed every check."""
        raw = self._models.answer(build_messages(question, lang, passages, context))
        answer, cited = check_citations(attribute_lists(raw, passages), passages)
        checked = verify_numbers(answer, cited, passages) if cited else None
        if checked and checked != cited:
            answer = re.sub(r"\[\d{1,2}\]", f"[{checked[0]}]", answer)
        cited = checked or []
        grounded = (
            bool(cited)
            and not is_refusal(answer)
            and not leaks_instructions(answer)
            and not unknown_programme_names(answer, passages)
            and not unsupported_negative(answer, cited, passages, question)
        )
        return answer, cited, grounded

    def execute(self, account_id: str, question: str, lang: str, earlier: list[str] | None = None) -> dict:
        if not self.allowed(account_id):
            return {"status": "busy"}
        started = time.monotonic()
        question = clean(question)
        stop = classify(question)
        if stop:
            self._log(lang, f"[{stop}]" if stop in SENSITIVE else question, [], False, started)
            return {"status": stop}
        # Earlier questions pass the same checks; any that would stop here are left out.
        context = [q for q in (clean(e) for e in (earlier or [])[-MAX_EARLIER:]) if len(q) >= 3 and classify(q) is None]
        passages, distance, named, pinned_keys = self._retrieve(question, context)
        sources = [
            {"n": p.n, "kind": p.kind, "title": p.title, "url": p.url, "officialUrl": p.official_url} for p in passages
        ]
        if asks_about_own_eligibility(question):
            # Point to the programmes' own check instead of letting the model guess; nothing is sent to the model.
            self._log(lang, question, [], False, started)
            return {"status": "eligibility", "sources": [s for s in sources if s["kind"] == "programme"][:3]}
        if not passages:
            self._log(lang, question, [], False, started)
            return {"status": "no_sources"}
        if distance is not None and distance > OFF_TOPIC_DISTANCE and not named:
            self._log(lang, question, [], False, started)
            return {"status": "off_topic"}
        try:
            answer, cited, grounded = self._answer(question, lang, passages, context)
            # Rejected, and the question named something: once more with only what it named, which a small model
            # reads more reliably than the same facts among others.
            focus = [p for p in passages if p.key in pinned_keys]
            if (
                not grounded
                and focus
                and len(focus) < len(passages)
                and time.monotonic() - started < RETRY_WITHIN_SECONDS
            ):
                focus = [Passage(n, *astuple(p)[1:]) for n, p in enumerate(focus, start=1)]
                answer, cited, grounded = self._answer(question, lang, focus, context)
                passages = focus
                sources = [
                    {"n": p.n, "kind": p.kind, "title": p.title, "url": p.url, "officialUrl": p.official_url}
                    for p in passages
                ]
        except ModelUnavailable:
            return {"status": "unavailable", "sources": sources}
        self._log(lang, question, [passages[n - 1].key for n in cited] if grounded else [], grounded, started)
        if not grounded:
            # An answer that cites nothing cannot be checked against the sources, so it is not shown.
            return {"status": "ungrounded"}
        return {"status": "answered", "answer": answer, "sources": [s for s in sources if s["n"] in cited]}
