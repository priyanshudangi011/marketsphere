from __future__ import annotations

from collections import Counter
from pydantic import BaseModel

# Synthetic catalog & interaction matrix for deterministic recommendations
SYNTHETIC_CATALOG = {
    "prd-keyb-1": {"title": "Apex Tactile 75 Mechanical Keyboard", "category": "Electronics", "popularity": 96},
    "prd-pack-2": {"title": "Apex Nomad 28L Commuter Backpack", "category": "Accessories", "popularity": 82},
    "prd-anc-3": {"title": "Lumen Studio ANC Wireless Headphones", "category": "Audio", "popularity": 94},
    "prd-dac-4": {"title": "Lumen Reference USB-C DAC Amplifier", "category": "Audio", "popularity": 79},
    "prd-mouse-5": {"title": "Apex Aero 8K Wireless Pro Mouse", "category": "Electronics", "popularity": 90},
    "prd-dock-6": {"title": "Apex Thunderbolt 5 Pro Dock (14-in-1)", "category": "Electronics", "popularity": 88},
    "prd-hub-18": {"title": "Kinetix Atmos Matter Air Quality Hub", "category": "Smart Home", "popularity": 87},
    "prd-lens-23": {"title": "Verve 35mm f/1.4 Prime Cinema Lens", "category": "Photography", "popularity": 91},
    "prd-bar-28": {"title": "Kinetix HaloBar Asymmetric Monitor Light", "category": "Workspace", "popularity": 89},
}

CO_PURCHASE_BASKETS = [
    ["prd-keyb-1", "prd-anc-3"],
    ["prd-keyb-1", "prd-pack-2"],
    ["prd-keyb-1", "prd-mouse-5", "prd-bar-28"],
    ["prd-anc-3", "prd-dac-4"],
    ["prd-keyb-1", "prd-anc-3", "prd-pack-2"],
    ["prd-lens-23", "prd-pack-2"],
    ["prd-hub-18", "prd-bar-28"],
]


class RecommendationItem(BaseModel):
    product_id: str
    title: str
    category: str
    score: float
    explanation: str


class RecommendationResponse(BaseModel):
    user_id: str | None
    strategy: str
    recommendations: list[RecommendationItem]


def recommend_products(
    user_id: str | None,
    viewed_or_purchased: list[str],
    category_hint: str | None = None,
    limit: int = 3,
) -> RecommendationResponse:
    """Co-occurrence collaborative filtering with explainable cold-start fallback."""
    history = [pid for pid in viewed_or_purchased if pid in SYNTHETIC_CATALOG]

    if not history:
        # Cold-start explainable fallback: category match + popularity
        candidates = []
        for pid, meta in SYNTHETIC_CATALOG.items():
            bonus = 20.0 if category_hint and meta["category"].lower() == category_hint.lower() else 0.0
            score = float(meta["popularity"]) + bonus
            reason = (
                f"Popular in {meta['category']} (cold-start fallback)"
                if bonus > 0
                else "Top marketplace bestseller (cold-start fallback)"
            )
            candidates.append(
                RecommendationItem(
                    product_id=pid,
                    title=str(meta["title"]),
                    category=str(meta["category"]),
                    score=score,
                    explanation=reason,
                )
            )
        candidates.sort(key=lambda r: r.score, reverse=True)
        return RecommendationResponse(
            user_id=user_id,
            strategy="cold_start_popularity_fallback",
            recommendations=candidates[:limit],
        )

    co_counts: Counter[str] = Counter()
    history_set = set(history)
    for basket in CO_PURCHASE_BASKETS:
        if history_set.intersection(basket):
            for pid in basket:
                if pid not in history_set:
                    co_counts[pid] += 1

    ranked: list[RecommendationItem] = []
    for pid, count in co_counts.most_common():
        meta = SYNTHETIC_CATALOG[pid]
        ranked.append(
            RecommendationItem(
                product_id=pid,
                title=str(meta["title"]),
                category=str(meta["category"]),
                score=round(float(count) + float(meta["popularity"]) / 100.0, 3),
                explanation=f"Frequently bought together with {', '.join(history)} ({count} co-occurrences)",
            )
        )

    if len(ranked) < limit:
        existing = {r.product_id for r in ranked} | history_set
        for pid, meta in sorted(SYNTHETIC_CATALOG.items(), key=lambda kv: int(kv[1]["popularity"]), reverse=True):
            if pid not in existing:
                ranked.append(
                    RecommendationItem(
                        product_id=pid,
                        title=str(meta["title"]),
                        category=str(meta["category"]),
                        score=round(float(meta["popularity"]) / 100.0, 3),
                        explanation="Catalog popularity backfill",
                    )
                )

    return RecommendationResponse(
        user_id=user_id,
        strategy="co_occurrence_collaborative",
        recommendations=ranked[:limit],
    )
