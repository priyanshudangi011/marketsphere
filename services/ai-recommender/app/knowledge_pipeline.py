from __future__ import annotations

import hashlib
import math
import re
from typing import Literal

from pydantic import BaseModel, Field


class KnowledgeDocumentInput(BaseModel):
    source_type: Literal["product", "policy", "seller_guide", "faq"]
    source_id: str
    tenant_id: str = "global"
    access_scope: Literal["public", "seller_owner", "customer_owner", "admin_only"] = "public"
    allowed_roles: list[str] = Field(default_factory=lambda: ["customer", "seller", "admin"])
    text: str
    is_revoked: bool = False


class IndexedChunk(BaseModel):
    chunk_id: str
    source_type: str
    source_id: str
    tenant_id: str
    access_scope: str
    allowed_roles: list[str]
    content: str
    content_hash: str
    embedding_version: str = "hash-v1-64"
    embedding: list[float]
    is_revoked: bool = False


def deterministic_embed(text: str, dims: int = 64) -> list[float]:
    vec = [0.0] * dims
    tokens = [t for t in re.sub(r"[^a-z0-9\s]", " ", text.lower()).split() if len(t) > 1]
    for tok in tokens:
        digest = hashlib.md5(tok.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:2], "big") % dims
        sign = 1.0 if (digest[2] & 1) == 0 else -1.0
        vec[idx] += sign
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec]


def cosine_sim(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b))


class KnowledgePipeline:
    """Reproducible AI knowledge ingestion, chunking, deduplication & tenant-safe retrieval."""

    def __init__(self) -> None:
        self.chunks: dict[str, IndexedChunk] = {}

    def ingest_batch(self, docs: list[KnowledgeDocumentInput], chunk_size: int = 240) -> dict[str, int]:
        ingested = 0
        skipped_empty = 0
        deduplicated = 0

        for doc in docs:
            cleaned = " ".join(doc.text.split())
            if not cleaned:
                skipped_empty += 1
                continue

            parts = [cleaned[i : i + chunk_size] for i in range(0, len(cleaned), chunk_size)]
            for idx, part in enumerate(parts):
                content_hash = hashlib.sha256(part.encode("utf-8")).hexdigest()[:16]
                chunk_id = f"{doc.source_type}:{doc.source_id}:{idx}"
                existing = self.chunks.get(chunk_id)
                if existing and existing.content_hash == content_hash and existing.is_revoked == doc.is_revoked:
                    deduplicated += 1
                    continue

                self.chunks[chunk_id] = IndexedChunk(
                    chunk_id=chunk_id,
                    source_type=doc.source_type,
                    source_id=doc.source_id,
                    tenant_id=doc.tenant_id,
                    access_scope=doc.access_scope,
                    allowed_roles=doc.allowed_roles,
                    content=part,
                    content_hash=content_hash,
                    embedding=deterministic_embed(part),
                    is_revoked=doc.is_revoked,
                )
                ingested += 1

        return {"ingested": ingested, "skipped_empty": skipped_empty, "deduplicated": deduplicated}

    def search(self, query: str, role: str, tenant_id: str | None = None, limit: int = 3) -> list[dict]:
        q_vec = deterministic_embed(query)
        q_terms = [t for t in query.lower().split() if len(t) > 2]
        scored: list[tuple[float, IndexedChunk]] = []

        for chunk in self.chunks.values():
            if chunk.is_revoked:
                continue
            if role not in chunk.allowed_roles:
                continue
            if chunk.access_scope == "seller_owner" and role != "admin" and chunk.tenant_id != tenant_id:
                continue
            if chunk.access_scope == "admin_only" and role != "admin":
                continue

            sim = cosine_sim(q_vec, chunk.embedding)
            lexical = sum(0.15 for term in q_terms if term in chunk.content.lower())
            scored.append((round(sim + lexical, 4), chunk))

        scored.sort(key=lambda pair: pair[0], reverse=True)
        return [
            {"chunk_id": c.chunk_id, "source_id": c.source_id, "score": s, "content": c.content}
            for s, c in scored[:limit]
        ]
