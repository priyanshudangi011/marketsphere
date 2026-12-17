from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_deterministic_pricing_and_commissions():
    res = client.post(
        "/pricing/calculate",
        json={
            "items": [
                {"sku_code": "APX-KB75-BLK", "seller_id": "sel-apex-1", "unit_price_cents": 14900, "quantity": 2, "commission_bps": 1200},
                {"sku_code": "LMN-ANC-OBS", "seller_id": "sel-lumen-2", "unit_price_cents": 24900, "quantity": 1, "commission_bps": 1000},
            ],
            "promotion": {"code": "WELCOME10", "discount_type": "percentage", "value": 10, "min_subtotal_cents": 5000},
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["subtotal_cents"] == 54700
    assert body["discount_cents"] == 5470
    assert len(body["seller_breakdowns"]) == 2


def test_bulk_feed_partial_failure_and_deduplication():
    res = client.post(
        "/feeds/ingest",
        json={
            "rows": [
                {"sku_code": "apx-kb-10", "title": "  Apex  Pro Keyboard ", "category": "electronics", "price_dollars": "$129.99", "stock": 10},
                {"sku_code": "apx-kb-10", "title": "Duplicate Row", "category": "electronics", "price_dollars": "129.99", "stock": 10},
                {"sku_code": "x", "title": "Bad SKU", "category": "audio", "price_dollars": "-5.00", "stock": 1},
            ]
        },
    )
    assert res.status_code == 200
    report = res.json()
    assert len(report["accepted"]) == 1
    assert report["duplicates_skipped"] == 1
    assert len(report["rejected"]) == 1


def test_recommendations_with_history_and_cold_start_fallback():
    cold = client.post("/recommendations", json={"user_id": "new-user", "viewed_or_purchased": [], "category_hint": "Audio"})
    assert cold.status_code == 200
    assert cold.json()["strategy"] == "cold_start_popularity_fallback"

    warm = client.post("/recommendations", json={"user_id": "alex", "viewed_or_purchased": ["prd-keyb-1"]})
    assert warm.status_code == 200
    assert warm.json()["strategy"] == "co_occurrence_collaborative"


def test_agent_workflow_human_approval_and_golden_eval():
    start = client.post(
        "/agent/return-workflow",
        json={
            "user_id": "usr-buyer-1",
            "user_role": "customer",
            "order_id": "ord-123",
            "reason": "Wrong color shipped",
            "order_total_cents": 14900,
            "idempotency_key": "wf-key-1",
        },
    )
    assert start.status_code == 200
    run_id = start.json()["run_id"]
    assert start.json()["current_state"] == "awaiting_approval"

    approved = client.post("/agent/return-workflow/decide", json={"run_id": run_id, "actor_id": "usr-buyer-1", "approved": True})
    assert approved.status_code == 200
    assert approved.json()["current_state"] == "completed"

    eval_res = client.post("/eval/run")
    assert eval_res.status_code == 200
    assert eval_res.json()["pass_rate"] == 1.0
