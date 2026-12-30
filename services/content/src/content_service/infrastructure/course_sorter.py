"""Asks an AI which field of study a course belongs to: a hosted model an administrator set up, or the local one. Both
speak the same (OpenAI-compatible) language. Only the public name of a course, its industry and, for a Kolej
Vokasional course, its public description are sent; nothing about a student ever is.

Measured on 90 course names sorted by hand: gemini-3.5-flash-lite placed 88 well, the local Qwen 2.5 7B 78."""

from __future__ import annotations

import json
import time
from dataclasses import dataclass

import httpx

from .local_models import ModelUnavailable

NONE = "none"
# A hosted model is asked about many courses at once: its free tier counts requests, not courses.
TOGETHER = 40
_FIT = 'none of them fits (as for hairdressing, beauty care, massage, laundry or cleaning)'
_ONE = (
    "You match a Malaysian skills or vocational course to the field of study whose work is closest. The course name is "
    "in Malay. Judge by the work a trained person does, not by a word the names share. Answer with one key from the list."
)
_MANY = (
    "You match Malaysian skills and vocational courses to the field of study whose work is closest. Course names are in "
    "Malay. Judge by the work a trained person does, not by a word the names share. For each course answer one of its "
    f"own allowed keys, or {NONE} when {_FIT}."
)
_BUSY_WAITS = (20.0, 60.0)


@dataclass(frozen=True)
class Course:
    name: str
    about: str
    """Its industry or official description."""
    allowed: tuple[str, ...]
    """Keys of the fields it can belong to."""


class CourseSorter:
    def __init__(
        self, url: str, key: str = "", model: str = "", timeout_seconds: float = 120.0, busy_waits: tuple[float, ...] = _BUSY_WAITS
    ) -> None:
        self._url = f"{url.rstrip('/')}/chat/completions"
        self._headers = {"authorization": f"Bearer {key}"} if key else {}
        self._model = {"model": model} if model else {}
        self._timeout = timeout_seconds
        self._waits = busy_waits
        # The small local model does better with one course and a short list.
        self.together = TOGETHER if key else 1

    def fields_of(self, courses: list[Course], work: dict[str, str]) -> list[str | None]:
        """For each course one of its allowed fields, or None when the AI says none of them fits. `work`: what each
        field covers, by key."""
        asked = [i for i, c in enumerate(courses) if c.allowed]
        out: list[str | None] = [None] * len(courses)
        if len(asked) == 1:
            out[asked[0]] = self._one(courses[asked[0]], work)
        elif asked:
            answers = self._many([courses[i] for i in asked], work)
            for n, i in enumerate(asked):
                answer = answers.get(n)
                # Left out, or a field its industry does not have: asked again by itself, from its own list only.
                out[i] = None if answer == NONE else answer if answer in courses[i].allowed else self._one(courses[i], work)
        return out

    def _one(self, course: Course, work: dict[str, str]) -> str | None:
        listed = "\n".join(f"- {key}: {work[key]}" for key in course.allowed)
        text = f"Course: {course.name}\n{course.about}\n\nFields:\n{listed}\n- {NONE}: {_FIT}"
        answer = self._ask(_ONE, text, {"field": {"type": "string", "enum": [*course.allowed, NONE]}}).get("field")
        if answer != NONE and answer not in course.allowed:
            raise ModelUnavailable(f"the model answered {answer!r}, which is not a field it was given")
        return None if answer == NONE else answer

    def _many(self, courses: list[Course], work: dict[str, str]) -> dict[int, str]:
        keys = [k for k in work if any(k in c.allowed for c in courses)]
        listed = "\n".join(f"- {key}: {work[key]}" for key in keys)
        items = [{"id": n, "course": c.name, "about": c.about, "allowed": list(c.allowed)} for n, c in enumerate(courses)]
        item = {
            "type": "object",
            "properties": {"id": {"type": "integer"}, "field": {"type": "string", "enum": [*keys, NONE]}},
            "required": ["id", "field"],
        }
        found = self._ask(f"{_MANY}\n\nFields:\n{listed}", json.dumps(items, ensure_ascii=False), {"courses": {"type": "array", "items": item}})
        try:
            return {int(c["id"]): str(c["field"]) for c in found["courses"]}
        except (KeyError, TypeError, ValueError) as err:
            raise ModelUnavailable("the answer is not a list of courses") from err

    def _ask(self, system: str, text: str, properties: dict) -> dict:
        body = {
            **self._model,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": text}],
            "temperature": 0,
            "response_format": {
                "type": "json_schema",
                "json_schema": {"name": "answer", "schema": {"type": "object", "properties": properties, "required": list(properties)}},
            },
        }
        for wait in (*self._waits, None):
            try:
                res = httpx.post(self._url, json=body, headers=self._headers, timeout=self._timeout)
                if res.status_code in (429, 503) and wait is not None:
                    time.sleep(wait)
                    continue
                res.raise_for_status()
                answer = json.loads(res.json()["choices"][0]["message"]["content"])
                if not isinstance(answer, dict):
                    raise ModelUnavailable("the answer is not an object")
                return answer
            except httpx.HTTPStatusError as err:
                raise ModelUnavailable(f"HTTP {err.response.status_code}") from err
            except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as err:
                raise ModelUnavailable(type(err).__name__) from err
        raise ModelUnavailable("busy")
