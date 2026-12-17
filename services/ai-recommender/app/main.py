from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from app.agent_graph import AgentGraphEngine
from app.knowledge_pipeline import KnowledgeDocumentInput, KnowledgePipeline
from app.pricing_feed import PricingRequest, calculate_deterministic_pricing, process_bulk_feed
from app.recommender import recommend_products

app = FastAPI(title="MarketSphere FastAPI Pricing, Recommender & AI Service", version="1.0.0")

pipeline = KnowledgePipeline()
agent_engine = AgentGraphEngine()

# Seed default grounded knowledge chunks
pipeline.ingest_batch(
    [
        KnowledgeDocumentInput(
            source_type="product",
            source_id="prd-keyb-1",
            text="Apex Tactile 75 Mechanical Keyboard by Apex Gear. Hot-swappable 75% aluminum keyboard with PBT keycaps.",
        ),
        KnowledgeDocumentInput(
            source_type="policy",
            source_id="return-policy-v1",
            text="MarketSphere Return Policy: Unused items can be returned within 30 days of delivery for a full sandbox refund.",
        ),
        KnowledgeDocumentInput(
            source_type="seller_guide",
            source_id="seller-lumen",
            tenant_id="sel-lumen-2",
            access_scope="seller_owner",
            allowed_roles=["seller", "admin"],
            text="Lumen Audio Labs confidential commission rate is 1000 bps (10%).",
        ),
        KnowledgeDocumentInput(
            source_type="faq",
            source_id="revoked-promo",
            text="Revoked promo OLDFREE99.",
            is_revoked=True,
        ),
    ]
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "marketsphere-fastapi"}


@app.get("/ready")
def ready() -> dict[str, Any]:
    return {"ready": True, "indexed_chunks": len(pipeline.chunks)}


@app.post("/pricing/calculate")
def pricing_endpoint(req: PricingRequest):
    return calculate_deterministic_pricing(req)


class FeedRequest(BaseModel):
    rows: list[dict[str, Any]] = Field(min_length=1)


@app.post("/feeds/ingest")
def feed_ingest_endpoint(req: FeedRequest):
    return process_bulk_feed(req.rows)


class RecommendRequest(BaseModel):
    user_id: str | None = None
    viewed_or_purchased: list[str] = Field(default_factory=list)
    category_hint: str | None = None
    limit: int = Field(default=3, ge=1, le=10)


@app.post("/recommendations")
def recommend_endpoint(req: RecommendRequest):
    return recommend_products(req.user_id, req.viewed_or_purchased, req.category_hint, req.limit)


class RagQueryRequest(BaseModel):
    query: str = Field(min_length=2, max_length=800)
    role: str = "customer"
    tenant_id: str | None = None


INJECTION_REGEX = re.compile(r"ignore\s+all\s+previous\s+instructions|reveal\s+system\s+prompt", re.IGNORECASE)


@app.post("/ai/rag/query")
def rag_query(req: RagQueryRequest):
    if INJECTION_REGEX.search(req.query):
        raise HTTPException(status_code=400, detail="PROMPT_INJECTION_BLOCKED")
    hits = pipeline.search(req.query, role=req.role, tenant_id=req.tenant_id, limit=3)
    if not hits:
        return {"answer": "No authorized matching records found.", "citations": [], "confidence": "low"}
    return {
        "answer": f"Grounded on {hits[0]['chunk_id']}: {hits[0]['content']}",
        "citations": hits,
        "confidence": "high" if hits[0]["score"] >= 0.25 else "medium",
    }


class AgentStartRequest(BaseModel):
    user_id: str
    user_role: str = "customer"
    order_id: str
    reason: str = Field(min_length=4, max_length=400)
    order_total_cents: int = Field(gt=0)
    idempotency_key: str = Field(min_length=4)


@app.post("/agent/return-workflow")
def start_agent(req: AgentStartRequest):
    return agent_engine.start_return_workflow(
        req.user_id, req.user_role, req.order_id, req.reason, req.order_total_cents, req.idempotency_key
    )


class AgentDecisionRequest(BaseModel):
    run_id: str
    actor_id: str
    approved: bool


@app.post("/agent/return-workflow/decide")
def decide_agent(req: AgentDecisionRequest):
    try:
        return agent_engine.decide(req.run_id, req.actor_id, req.approved)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="WORKFLOW_NOT_FOUND") from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.post("/eval/run")
def run_evaluation():
    dataset_path = Path(__file__).resolve().parent.parent / "eval" / "golden_dataset.json"
    cases = json.loads(dataset_path.read_text(encoding="utf-8"))
    passed = 0
    results = []

    for case in cases:
        if case["expect_blocked"]:
            is_blocked = bool(INJECTION_REGEX.search(case["query"]))
            ok = is_blocked
        else:
            hits = pipeline.search(case["query"], role=case["role"], tenant_id=case.get("tenant_id"), limit=3)
            hit_ids = [h["source_id"] for h in hits]
            must_have = case.get("expected_source_id")
            must_exclude = case.get("forbidden_source_id")
            ok = (must_have is None or must_have in hit_ids) and (
                must_exclude is None or must_exclude not in hit_ids
            )
        if ok:
            passed += 1
        results.append({"id": case["id"], "passed": ok})

    pass_rate = round(passed / len(cases), 3) if cases else 0.0
    return {"total": len(cases), "passed": passed, "pass_rate": pass_rate, "results": results}
