from __future__ import annotations

import hashlib
import re
from decimal import Decimal, ROUND_HALF_UP
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class PricingLineItem(BaseModel):
    sku_code: str = Field(min_length=2, max_length=64)
    seller_id: str = Field(min_length=2)
    unit_price_cents: int = Field(gt=0)
    quantity: int = Field(gt=0, le=500)
    commission_bps: int = Field(ge=0, le=5000, default=1200)


class PromotionRule(BaseModel):
    code: str
    discount_type: Literal["percentage", "fixed_cents"]
    value: int = Field(gt=0)
    min_subtotal_cents: int = Field(ge=0, default=0)


class PricingRequest(BaseModel):
    items: list[PricingLineItem] = Field(min_length=1)
    promotion: PromotionRule | None = None
    tax_rate_bps: int = Field(ge=0, le=3000, default=800)


class SellerCommissionBreakdown(BaseModel):
    seller_id: str
    gross_cents: int
    commission_cents: int
    net_seller_cents: int


class PricingResult(BaseModel):
    subtotal_cents: int
    discount_cents: int
    tax_cents: int
    shipping_cents: int
    total_cents: int
    seller_breakdowns: list[SellerCommissionBreakdown]


def calculate_deterministic_pricing(req: PricingRequest) -> PricingResult:
    """Deterministic integer-cent + Decimal pricing & multi-vendor commission calculator."""
    subtotal = sum(item.unit_price_cents * item.quantity for item in req.items)

    discount = 0
    if req.promotion and subtotal >= req.promotion.min_subtotal_cents:
        if req.promotion.discount_type == "percentage":
            discount = (Decimal(subtotal) * Decimal(req.promotion.value) / Decimal(100)).quantize(
                Decimal("1"), rounding=ROUND_HALF_UP
            )
            discount = int(discount)
        else:
            discount = min(subtotal, req.promotion.value)

    taxable = max(0, subtotal - discount)
    tax = int(
        (Decimal(taxable) * Decimal(req.tax_rate_bps) / Decimal(10000)).quantize(
            Decimal("1"), rounding=ROUND_HALF_UP
        )
    )
    shipping = 0 if taxable >= 20000 else 995
    total = taxable + tax + shipping

    by_seller: dict[str, tuple[int, int]] = {}
    for item in req.items:
        line_gross = item.unit_price_cents * item.quantity
        comm = int(
            (Decimal(line_gross) * Decimal(item.commission_bps) / Decimal(10000)).quantize(
                Decimal("1"), rounding=ROUND_HALF_UP
            )
        )
        prev_g, prev_c = by_seller.get(item.seller_id, (0, 0))
        by_seller[item.seller_id] = (prev_g + line_gross, prev_c + comm)

    breakdowns = [
        SellerCommissionBreakdown(
            seller_id=sid,
            gross_cents=gross,
            commission_cents=comm,
            net_seller_cents=gross - comm,
        )
        for sid, (gross, comm) in sorted(by_seller.items())
    ]

    return PricingResult(
        subtotal_cents=subtotal,
        discount_cents=discount,
        tax_cents=tax,
        shipping_cents=shipping,
        total_cents=total,
        seller_breakdowns=breakdowns,
    )


class RawFeedRow(BaseModel):
    sku_code: str
    title: str
    category: str
    price_dollars: str
    stock: int = Field(ge=0)

    @field_validator("sku_code")
    @classmethod
    def clean_sku(cls, v: str) -> str:
        cleaned = re.sub(r"[^A-Za-z0-9_-]", "", v.strip().upper())
        if len(cleaned) < 3:
            raise ValueError("sku_code must have at least 3 alphanumeric characters")
        return cleaned


class NormalizedFeedItem(BaseModel):
    sku_code: str
    title: str
    category: str
    price_cents: int
    stock: int
    dedupe_hash: str


class FeedIngestionReport(BaseModel):
    accepted: list[NormalizedFeedItem]
    rejected: list[dict[str, str]]
    duplicates_skipped: int


def process_bulk_feed(rows: list[dict]) -> FeedIngestionReport:
    """Normalize, validate, and deduplicate bulk seller catalog feed rows with partial-failure isolation."""
    accepted: list[NormalizedFeedItem] = []
    rejected: list[dict[str, str]] = []
    seen_skus: set[str] = set()
    duplicates_skipped = 0

    for idx, raw in enumerate(rows):
        try:
            parsed = RawFeedRow.model_validate(raw)
            if parsed.sku_code in seen_skus:
                duplicates_skipped += 1
                continue
            seen_skus.add(parsed.sku_code)

            price_dec = Decimal(parsed.price_dollars.replace("$", "").strip())
            if price_dec <= 0:
                raise ValueError("price_dollars must be positive")
            price_cents = int((price_dec * Decimal(100)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))

            title_norm = " ".join(parsed.title.strip().split())
            cat_norm = parsed.category.strip().title()
            dedupe_hash = hashlib.sha256(f"{parsed.sku_code}:{title_norm}:{price_cents}".encode()).hexdigest()[:16]

            accepted.append(
                NormalizedFeedItem(
                    sku_code=parsed.sku_code,
                    title=title_norm,
                    category=cat_norm,
                    price_cents=price_cents,
                    stock=parsed.stock,
                    dedupe_hash=dedupe_hash,
                )
            )
        except Exception as exc:
            rejected.append({"row_index": str(idx), "error": str(exc)})

    return FeedIngestionReport(
        accepted=accepted,
        rejected=rejected,
        duplicates_skipped=duplicates_skipped,
    )
