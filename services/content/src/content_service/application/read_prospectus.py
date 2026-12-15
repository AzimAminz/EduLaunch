"""Read a university prospectus PDF: find the programmes it lists, each with the line it quotes, for an admin."""

from __future__ import annotations

import asyncio
import hashlib
import io
import logging
from uuid import UUID

from ..domain.errors import DomainError
from ..domain.prospectus import MAX_PAGES, candidate_pages, checked, dedupe, messages_for, parse_answer
from ..infrastructure.local_models import LocalModels, ModelUnavailable
from ..infrastructure.prospectus_repository import PostgresProspectusRuns

log = logging.getLogger(__name__)

MAX_BYTES = 20 * 1024 * 1024


def page_texts(data: bytes) -> list[str]:
    from pypdf import PdfReader

    try:
        pdf = PdfReader(io.BytesIO(data))
        return [(p.extract_text() or "") for p in pdf.pages[:MAX_PAGES]]
    except Exception as err:  # pypdf raises many kinds for broken files
        raise DomainError("unreadable_pdf", "The file could not be read as a PDF") from err


class ReadProspectus:
    def __init__(self, runs: PostgresProspectusRuns, models: LocalModels) -> None:
        self._runs = runs
        self._models = models

    def start(
        self, institution_id: UUID, file_name: str, data: bytes, source_url: str | None, requested_by: UUID | None
    ) -> tuple[UUID, list[str]]:
        if not data.startswith(b"%PDF"):
            raise DomainError("not_pdf", "Only PDF files can be read")
        if len(data) > MAX_BYTES:
            raise DomainError("too_large", "The PDF is larger than 20 MB")
        sha = hashlib.sha256(data).hexdigest()
        if self._runs.already_read(institution_id, sha):
            raise DomainError("unchanged", "This same file was already read for this institution")
        pages = page_texts(data)
        if not any(t.strip() for t in pages):
            raise DomainError("no_text", "The PDF has no text layer (a scan); it cannot be read here")
        run_id = self._runs.start(institution_id, file_name[:200], sha, source_url, requested_by, len(pages))
        if run_id is None:
            raise DomainError("run_in_progress", "A prospectus for this institution is already being read")
        return run_id, pages

    async def run(self, run_id: UUID, pages: list[str]) -> None:
        found = []
        read = 0
        try:
            for index in candidate_pages(pages):
                raw = await asyncio.to_thread(self._models.extract, messages_for(pages[index]))
                found.extend(checked(parse_answer(raw), pages[index], index + 1))
                read += 1
                self._runs.progress(run_id, read)
            self._runs.finish(run_id, dedupe(found), read)
        except ModelUnavailable:
            self._runs.fail(run_id, "model_unavailable", read)
        except Exception as err:  # keep the run's state honest whatever went wrong
            log.exception("prospectus run %s failed", run_id)
            self._runs.fail(run_id, f"error: {err}", read)
