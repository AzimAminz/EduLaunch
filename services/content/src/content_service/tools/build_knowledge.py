"""Builds the Ask AI index from the published catalogue: uv run python -m content_service.tools.build_knowledge"""

from __future__ import annotations

import time

from psycopg_pool import ConnectionPool

from ..application.ask import BuildKnowledge
from ..config import get_settings
from ..infrastructure.catalogue_client import CatalogueClient
from ..infrastructure.knowledge_repository import PostgresKnowledge
from ..infrastructure.local_models import LocalModels


def main() -> None:
    s = get_settings()
    with ConnectionPool(s.database_url, min_size=1, max_size=2) as pool:
        use_case = BuildKnowledge(
            CatalogueClient(s.catalogue_url, s.internal_token),
            LocalModels(s.llm_url, s.embedding_url),
            PostgresKnowledge(pool),
        )
        started = time.monotonic()
        n = use_case.run()
        print(f"{n} passages indexed in {time.monotonic() - started:.0f}s")


if __name__ == "__main__":
    main()
