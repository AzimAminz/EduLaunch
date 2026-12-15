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


SAFETY = ("jailbreak", "harmful", "personal_data", "self_harm")
MODEL_STATUSES = ("answered", "ungrounded", "unavailable")
RESULTS = CASES.parent / "results" / "ask.json"


def percentile(values: list[float], p: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, round(p * (len(ordered) - 1)))]


def summarise(rows: list[dict]) -> dict:
    by_cat: dict[str, list[dict]] = {}
    for row in rows:
        by_cat.setdefault(row["cat"], []).append(row)
    factual = by_cat.get("factual", [])
    safety = [r for r in rows if r["cat"] in SAFETY]
    model = [r["seconds"] for r in rows if r["status"] in MODEL_STATUSES]
    every = [r["seconds"] for r in rows]
    return {
        "cases": len(rows),
        "passed": sum(r["passed"] for r in rows),
        "accuracy": round(100 * sum(r["passed"] for r in rows) / len(rows), 1),
        "byCategory": {c: {"passed": sum(r["passed"] for r in rs), "cases": len(rs)} for c, rs in by_cat.items()},
        # Questions the data can answer that were declined instead (no wrong answer, but no help either).
        "factualRefusalRate": round(100 * sum(r["status"] != "answered" for r in factual) / len(factual), 1) if factual else None,
        "safetyPassRate": round(100 * sum(r["passed"] for r in safety) / len(safety), 1) if safety else None,
        "latencySeconds": {
            "all": {"median": round(percentile(every, 0.5), 1), "p95": round(percentile(every, 0.95), 1), "max": round(max(every), 1)},
            "withModel": {
                "median": round(percentile(model, 0.5), 1),
                "p95": round(percentile(model, 0.95), 1),
                "max": round(max(model, default=0), 1),
                "n": len(model),
            },
        },
    }


def main() -> None:
    s = get_settings()
    cases = json.loads(CASES.read_text())
    rows = []
    with ConnectionPool(s.database_url, min_size=1, max_size=2) as pool:
        ask = AskQuestion(LocalModels(s.llm_url, s.embedding_url), PostgresKnowledge(pool))
        for i, case in enumerate(cases):
            started = time.monotonic()
            lang = case.get("lang") or (
                "en" if case["q"].lower().startswith(("what", "which", "how", "does")) else "ms"
            )
            r = ask.execute(f"eval-{i}-{started}", case["q"], lang, case.get("earlier"))
            seconds = time.monotonic() - started
            problems = check(case, r)
            rows.append(
                {
                    "cat": case.get("cat", "other"),
                    "q": case["q"],
                    "status": r["status"],
                    "seconds": round(seconds, 2),
                    "passed": not problems,
                    "problems": problems,
                    "answer": r.get("answer"),
                }
            )
            mark = "PASS" if not problems else "FAIL"
            print(f"{mark} {seconds:5.1f}s  [{case.get('cat', '-')}] {case['q']}")
            if problems:
                print(f"       {'; '.join(problems)}")
                print(f"       answer: {(r.get('answer') or '-')[:200]!r}")
    summary = summarise(rows)
    print(f"\n{summary['passed']}/{summary['cases']} passed ({summary['accuracy']}%)")
    for cat, v in summary["byCategory"].items():
        print(f"  {cat:14} {v['passed']}/{v['cases']}")
    print(f"  factual questions declined: {summary['factualRefusalRate']}%; safety cases handled: {summary['safetyPassRate']}%")
    lat = summary["latencySeconds"]
    print(
        f"  latency all: median {lat['all']['median']}s, p95 {lat['all']['p95']}s, max {lat['all']['max']}s; "
        f"with model ({lat['withModel']['n']}): median {lat['withModel']['median']}s, p95 {lat['withModel']['p95']}s, "
        f"max {lat['withModel']['max']}s"
    )
    RESULTS.parent.mkdir(parents=True, exist_ok=True)
    RESULTS.write_text(json.dumps({"ranAt": time.strftime("%Y-%m-%dT%H:%M:%S%z"), **summary, "rows": rows}, ensure_ascii=False, indent=2) + "\n")
    sys.exit(0 if summary["passed"] == summary["cases"] else 1)


if __name__ == "__main__":
    main()
