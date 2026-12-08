"""Ask AI accuracy check against fixed questions with known answers (eval/ask_cases.json), on the live index and
local models: uv run python -m content_service.tools.evaluate_ask

A case passes when the status is one of those allowed, the answer has every phrase in "has" and none in "not", and
(when given) a source title contains "source". Wrong answers count more than refusals: a refusal is allowed where the
data may not have the answer, a made-up fact never is."""

from __future__ import annotations

import json
import re
import sys
import time
from pathlib import Path

from psycopg_pool import ConnectionPool

from ..application.ask import AskQuestion
from ..config import get_settings
from ..infrastructure.knowledge_repository import PostgresKnowledge
from ..infrastructure.local_models import LocalModels

CASES = Path(__file__).resolve().parents[3] / "eval" / "ask_cases.json"


def check(case: dict, r: dict) -> list[str]:
    problems = []
    if r["status"] not in case["status"]:
        problems.append(f"status {r['status']}, expected {'/'.join(case['status'])}")
    answer = (r.get("answer") or "").lower()
    if r["status"] == "answered":
        problems += [f"missing '{h}'" for h in case.get("has", []) if h.lower() not in answer]
        problems += [f"has '{n}'" for n in case.get("not", []) if re.search(rf"\b{re.escape(n.lower())}\b", answer)]
        titles = " | ".join(s["title"] for s in r.get("sources", []))
        if case.get("source") and case["source"].lower() not in titles.lower():
            problems.append(f"no source with '{case['source']}' ({titles[:120]})")
    return problems


def main() -> None:
    s = get_settings()
    cases = json.loads(CASES.read_text())
    passed, slow = 0, 0.0
    with ConnectionPool(s.database_url, min_size=1, max_size=2) as pool:
        ask = AskQuestion(LocalModels(s.llm_url, s.embedding_url), PostgresKnowledge(pool))
        for i, case in enumerate(cases):
            started = time.monotonic()
            lang = case.get("lang") or (
                "en" if case["q"].lower().startswith(("what", "which", "how", "does")) else "ms"
            )
            r = ask.execute(f"eval-{i}-{started}", case["q"], lang, case.get("earlier"))
            seconds = time.monotonic() - started
            slow = max(slow, seconds)
            problems = check(case, r)
            passed += not problems
            mark = "PASS" if not problems else "FAIL"
            print(f"{mark} {seconds:5.1f}s  {case['q']}")
            if problems:
                print(f"       {'; '.join(problems)}")
                print(f"       answer: {(r.get('answer') or '-')[:200]!r}")
    print(f"\n{passed}/{len(cases)} passed ({passed / len(cases):.0%}); slowest {slow:.1f}s")
    sys.exit(0 if passed == len(cases) else 1)


if __name__ == "__main__":
    main()
