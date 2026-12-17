# MarketSphere Incident Simulation & RCA Runbooks (Assessment 15)

## 1. Concurrent Last-Item Purchase (Overselling Prevention)
- **Scenario**: Two customers attempt to buy the final unit of `LMN-DAC-LTD` simultaneously.
- **Root Cause Risk**: Without atomic row-level serialization, two concurrent `SELECT available -> UPDATE reserved` requests both read `1` and oversell to `-1`.
- **Remediation & Verification**: Checkout executes inside `store.withLock()` (and PostgreSQL `SELECT ... FOR UPDATE` + `CHECK (reserved <= on_hand)`). Verified by `commerce.test.ts` (`Promise.all` returns `[201, 409]`).

## 2. Stale Stock Reservations (Abandoned Checkouts)
- **Scenario**: Customer creates checkout reservation (`pending_payment`) and never completes payment.
- **Remediation**: `POST /api/v1/inventory/expire-reservations` scans `status = 'active'` past `expires_at`, decrements `reserved`, marks `expired`, and appends a `release` entry to `stock_ledger`.

## 3. Duplicate Payment / Refund Webhooks
- **Scenario**: Sandbox payment gateway delivers the same `payment.captured` or `payment.refunded` event twice.
- **Remediation**: `webhook_events` enforces `UNIQUE (provider, event_id)` and `payments.refunded_cents` checks `status !== 'refunded'` inside the transaction lock.

## 4. Failed Shipping Callback & Slow Catalog Search
- **Shipping Callback**: Invalid HMAC returns `401` without mutating order state; valid retries use `event_id` deduplication.
- **Slow Search**: PostgreSQL GIN index (`idx_products_search`) + pagination (`limit <= 50`) prevents full-table scans.

## 5. AI Provider Outage & Prompt Regression Exercise
- **Detection**: Spike in `fallbackCount` or `blockedSecurityCount` on `GET /api/v1/ai/observability`, correlated via `correlationId`.
- **Containment**: Admin toggles kill-switch (`POST /api/v1/ai/admin/config` with `enabled: false`) or rolls back `promptVersion` to `v1.1.0`.
- **Recovery & Core Preservation**: Verified in `ai_and_incidents.test.ts` that core cart and checkout continue returning `201` while AI is degraded or disabled.
