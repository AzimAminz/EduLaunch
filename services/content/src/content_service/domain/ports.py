from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from uuid import UUID

from .epanduan import FoundProgramme

# One result page: (jenprog, category, page number, address, html).
ListingHtml = tuple[str, str, int, str, str]


class EpanduanSource(ABC):
    """Port: ePanduan's programme lists for one institution, and the requirement panels of its programmes."""

    @abstractmethod
    def listings(self, institution_code: str, categories: list[tuple[str, str]]) -> AsyncIterator[ListingHtml]:
        """Yields every result page of these (jenprog, category) lists, in no particular order between categories."""

    @abstractmethod
    async def is_open(self, jenprog: str, category: str) -> bool:
        """Whether the category lists any programme at all now, of any institution."""

    @abstractmethod
    def special_requirements(
        self, items: list[tuple[str, str, str]]
    ) -> AsyncIterator[tuple[str, str, str | None, str | None]]:
        """Syarat Khas for (jenprog, category, code) items; yields (category, code, text or None, error or None).
        One item that cannot be read is reported with its error and the rest are still read."""


class EpanduanRuns(ABC):
    """Port: runs of 'find this institution's programmes on ePanduan' and what each run found."""

    @abstractmethod
    def start(self, institution_code: str, requested_by: UUID | None) -> UUID | None:
        """Starts a run, or returns None when one is already running for that institution."""

    @abstractmethod
    def progress(self, run_id: UUID, pages_read: int, category: str | None = None) -> None: ...

    @abstractmethod
    def finish(self, run_id: UUID, programmes: list[FoundProgramme], pages_read: int) -> None: ...

    @abstractmethod
    def fail(self, run_id: UUID, error: str, pages_read: int) -> None: ...

    @abstractmethod
    def latest(self, institution_code: str) -> dict | None:
        """The newest run with its programmes, as plain values."""

    @abstractmethod
    def found(self, institution_code: str, codes: list[str]) -> list[dict]:
        """These programmes as the newest finished run found them."""

    @abstractmethod
    def last_found(self, institution_code: str) -> list[dict]:
        """Every programme of the newest finished run."""

    @abstractmethod
    def seen(self) -> dict[str, list[str]]:
        """The updates the admin has already seen, by institution code."""

    @abstractmethod
    def mark_seen(self, institution_code: str, keys: list[str]) -> None: ...

    @abstractmethod
    def recover(self) -> list[tuple[str, str, str]]:
        """After a restart: ends the runs that were cut off, and returns the panels still waiting to be read (recent
        requests only; older ones are marked failed)."""

    @abstractmethod
    def request_special(self, items: list[tuple[str, str, str]]) -> None:
        """Marks Syarat Khas for (jenprog, category, code) items as waiting to be read."""

    @abstractmethod
    def save_special(self, code: str, category: str, text: str | None) -> None: ...

    @abstractmethod
    def fail_special(self, items: list[tuple[str, str, str]], error: str) -> None:
        """Marks the items still waiting as failed."""

    @abstractmethod
    def special(self, codes: list[str]) -> list[dict]:
        """Syarat Khas (with status) for these programme codes, every category."""

    @abstractmethod
    def how_far(self, institution_code: str, codes: list[str]) -> dict:
        """How far the newest run and the Syarat Khas of these codes are, as a few numbers (asked every few seconds)."""
