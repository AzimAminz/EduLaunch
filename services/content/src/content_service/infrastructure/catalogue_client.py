"""Reads published catalogue facts for Ask AI (programmes, requirements, MASCO careers) from the catalogue service.
Without a caller the catalogue answers as to the public: published data only, never a draft."""

from __future__ import annotations

from collections.abc import Iterator

import httpx

PAGE_SIZE = 50
MAX_PAGES = 400


class CatalogueClient:
    def __init__(self, base_url: str, internal_token: str) -> None:
        self._client = httpx.Client(
            base_url=base_url.rstrip("/"), headers={"x-internal-token": internal_token}, timeout=60
        )

    def _get(self, path: str, **params: str | int) -> dict | list:
        res = self._client.get(path, params=params)
        res.raise_for_status()
        return res.json()

    def programmes(self) -> Iterator[dict]:
        for page in range(1, MAX_PAGES + 1):
            items = self._get("/programmes", pageSize=PAGE_SIZE, page=page)["items"]  # type: ignore[index]
            yield from items
            if len(items) < PAGE_SIZE:
                return

    def programme(self, programme_id: str) -> dict:
        return self._get(f"/programmes/{programme_id}")  # type: ignore[return-value]

    def requirements(self, programme_ids: list[str]) -> list[dict]:
        out: list[dict] = []
        for i in range(0, len(programme_ids), 100):
            out.extend(self._get("/requirements/published", programIds=",".join(programme_ids[i : i + 100])))  # type: ignore[arg-type]
        return out

    def institutions(self) -> dict[str, str]:
        """Names with the short form students use ("Universiti Teknikal Malaysia Melaka (UTeM)"), so a question that
        says UTeM finds UTeM and not UTM."""
        return {
            i["id"]: f"{i['name']} ({i['shortName']})" if i.get("shortName") else i["name"]
            for i in self._get("/institutions")  # type: ignore[union-attr]
        }

    def nec_names(self) -> dict[str, str]:
        return {n["code"]: n["name"] for n in self._get("/nec-fields")}  # type: ignore[union-attr]

    def careers(self) -> dict:
        return self._get("/careers/unit-groups")  # type: ignore[return-value]

    def epanduan_codes(self) -> list[str]:
        """Every institution's ePanduan code (two letters), for the weekly re-check."""
        return list(self._get("/internal/epanduan-codes"))  # type: ignore[arg-type]

    def course_fields(self) -> dict:
        """The fields of study with the work each covers, and the fields each industry's courses can belong to."""
        return self._get("/internal/course-fields")  # type: ignore[return-value]

    def programme_fields(self) -> list[dict]:
        """Published diplomas and certificates by name, each with the field of study it belongs to."""
        return self._get("/internal/programme-fields")  # type: ignore[return-value]

    def college_courses(self) -> list[dict]:
        """Kolej Vokasional courses: the choices after Form 3 that are taught at campuses."""
        out: list[dict] = []
        for page in range(1, MAX_PAGES + 1):
            items = self._get("/programmes", studyLevel="form4_stream", pageSize=PAGE_SIZE, page=page)["items"]  # type: ignore[index]
            out.extend(i for i in items if i.get("campuses"))
            if len(items) < PAGE_SIZE:
                break
        return out
