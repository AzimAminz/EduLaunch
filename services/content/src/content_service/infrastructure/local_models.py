"""Free models on this machine through llama.cpp's llama-server (OpenAI-compatible): EmbeddingGemma 300M for search,
Qwen 2.5 3B Instruct for answers. Nothing leaves the machine."""

from __future__ import annotations

import httpx


class ModelUnavailable(Exception):
    """The local model server is not running or did not answer."""


class LocalModels:
    def __init__(self, llm_url: str, embedding_url: str, timeout_seconds: float = 120.0) -> None:
        self._llm = llm_url.rstrip("/")
        self._emb = embedding_url.rstrip("/")
        self._timeout = timeout_seconds

    def _post(self, url: str, body: dict) -> dict:
        if not url:
            raise ModelUnavailable("not configured")
        try:
            res = httpx.post(url, json=body, timeout=self._timeout)
            res.raise_for_status()
            return res.json()
        except (httpx.HTTPError, ValueError) as err:
            raise ModelUnavailable(str(err)) from err

    def embed_documents(self, items: list[tuple[str, str]]) -> list[list[float]]:
        """(title, text) pairs, written the way EmbeddingGemma expects documents."""
        data = self._post(f"{self._emb}/v1/embeddings", {"input": [f"title: {t} | text: {x}" for t, x in items]})
        return [d["embedding"] for d in sorted(data["data"], key=lambda d: d["index"])]

    def embed_query(self, question: str) -> list[float]:
        return self._post(f"{self._emb}/v1/embeddings", {"input": [f"task: search result | query: {question}"]})[
            "data"
        ][0]["embedding"]

    def answer(self, messages: list[dict]) -> str:
        data = self._post(
            f"{self._llm}/v1/chat/completions", {"messages": messages, "temperature": 0, "max_tokens": 350}
        )
        choice = data["choices"][0]
        text = choice["message"]["content"].strip()
        if choice.get("finish_reason") == "length" and "\n" in text:
            text = text.rsplit("\n", 1)[0].rstrip()  # cut off mid-sentence: keep the complete lines
        return text

    def extract(self, messages: list[dict], max_tokens: int = 900) -> str:
        """A longer, deterministic answer for reading documents (JSON the caller checks)."""
        data = self._post(
            f"{self._llm}/v1/chat/completions", {"messages": messages, "temperature": 0, "max_tokens": max_tokens}
        )
        return data["choices"][0]["message"]["content"]
