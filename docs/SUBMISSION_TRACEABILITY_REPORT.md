# MarketSphere (Project 04) — Assessment-by-Assessment Traceability & Evidence Report

**Learner:** Priyanshu Dangi  
**Project:** MarketSphere — Multi-Vendor Commerce, Inventory, Order & AI Platform  
**Live Web URL (Verified Live):** https://web-production-f4aae8dc.up.railway.app  
**Live API Base URL (Verified Live):** https://api-production-2a60ad3c.up.railway.app/api/v1  
**Live FastAPI URL (Verified Live):** https://ai-recommender-production.up.railway.app  
**GitHub Repository (Public):** https://github.com/priyanshudangi011/marketsphere  
**GitHub Actions CI/CD Run:** https://github.com/priyanshudangi011/marketsphere/actions/runs/50123522878

---

## 1. Executive Summary of Verified Status

| Category | Verified Status | Observed Result & Evidence |
| --- | --- | --- |
| ESLint (`eslint.config.mjs`) | **PASS** | `npm run lint` (`packages/shared/src`, `apps/api/src`, `apps/web/src`) exited `0` (0 errors, 0 warnings) |
| TypeScript (`shared`, `api`, `web`) | **PASS** | `npm run typecheck` exited `0` |
| Node / Vitest API Suite | **PASS (with 1 conditional skip)** | `3 passed \| 1 skipped (4)` files (`11 passed \| 1 skipped (12)` tests): `commerce.test.ts` (6/6), `ai_and_incidents.test.ts` (4/4), `rbac_5roles.test.ts` (1/1). `postgres.integration.test.ts` skipped locally because `TEST_DATABASE_URL` is unset (verified `1/1` against PostgreSQL 18 prior to catalog/UI expansion; `pgTransactions.ts` unchanged) |
| Web UI Vitest Suite | **PASS** | `apps/web/tests/storefront.test.tsx`: `3/3` tests passed |
| Python FastAPI `pytest` Suite | **PASS** | `services/ai-recommender/tests/test_service.py`: `4/4` tests passed in `1.12s` (Python 3.12.10, `pytest 8.3.4`) |
| Production Build (`shared`, `api`, `web`) | **PASS** | `npm run build` exited `0`; `next build` (Next.js 15.5.31) generated all 10 routes cleanly |
| Playwright 5-Role E2E Suite | **PASS** | `apps/web/tests/e2e/marketplace.spec.ts`: `5/5` passed (`6.3s`) in Chromium against local FastAPI + Express API + Next.js |
| Desktop & Mobile Screenshots | **PASS** | Captured & visually inspected `desktop_storefront.png`, `desktop_product.png`, `desktop_seller.png`, `desktop_admin.png`, and `mobile_storefront.png` in `docs/screenshots/` |
| Live Railway Deployment (`web`, `api`, `ai-recommender`) | **PASS (Live & Verified)** | Deployments `abd00181` (`web`), `9f414975` (`api`), `0fc32155` (`ai-recommender`) `SUCCESS`; `/ready` (`postgresConnected: true`, `redisStatus: "ok"`, `fastApiStatus: "ok"`, `productsCount: 32`), `/products?limit=40` (`32` items with images), `/recommendations` (`4` items, `source: fastapi`), `/eval/run` (`5/5`, `pass_rate: 1.0`), and all 8 Next.js routes + assets HTTP `200` |
| Public GitHub Repository & Actions CI/CD | **PASS (Live & Green)** | Public repo https://github.com/priyanshudangi011/marketsphere created and pushed; GitHub Actions run `50123522878` passed all 5 jobs (`node-quality-and-tests`, `python-ai-and-eval-gate`, `docker-build`, `deploy-staging`, `deploy-production`) |

---

## 2. Assessment-by-Assessment Traceability Matrix (01–15)

### Assessment 01 — Marketplace Storefront & Seller UI (+ AI-Assisted UX)
- **Commercial Storefront & Dedicated Multi-Page Architecture:**
  - `apps/web/src/components/AppShell.tsx` & `Providers.tsx`: Sticky responsive header, category quick links, mobile nav drawer, persistent `sessionStorage` state, quick demo role switcher, slide-over `CartDrawer.tsx` (`$200` free-shipping progress bar), and `AiAssistantDrawer.tsx` (streaming SSE, grounded citations, abort cancellation, feedback buttons).
  - `apps/web/src/components/MarketplaceWorkspace.tsx`: Hero banner (`public/images/hero-banner.svg`), category strip, FastAPI recommendations strip, faceted sidebar filters (category, seller/brand, in-stock, price range, sort), 32-product grid with studio `.jpg`/`.svg` assets (`public/products/`), loading skeletons, and empty states.
  - `apps/web/src/app/products/[id]/page.tsx`: Dedicated Product Detail Page (gallery, SKU selector, attributes table, live reviews + review submission form, FastAPI related recommendations).
  - `apps/web/src/app/checkout/page.tsx`: Multi-step checkout (Shipping → Promo Preview & Review → Sandbox Payment Authorization).
  - `apps/web/src/app/orders/page.tsx`: Customer account overview, 5-step order fulfillment progress tracker, sandbox capture, HITL AI return modal, and customer support ticket form.
  - **Dedicated 5-Role Dashboards + SVG Analytics (`AnalyticsCharts.tsx`):**
    - **Customer:** Storefront (`/`), Product Detail (`/products/[id]`), Cart Drawer, 3-Step Checkout (`/checkout`), Orders & Account (`/orders`).
    - **Seller (`/seller`):** Revenue by category SVG chart, settlements summary, inventory management & `+10` restock, Publish Product + SKU form, live FastAPI Pricing Calculator, Seller fulfillment actions.
    - **Warehouse Operator (`/warehouse`):** Multi-SKU inventory balances, restock `+10`, stale reservation expiry sweep, and shipment/delivery queue.
    - **Support Agent (`/support`):** Open/resolved support ticket desk (`GET /support/tickets`, `POST /support/tickets/:id/resolve`) and Return & Refund HITL approval queue.
    - **Admin (`/admin`):** Marketplace GMV, order-status donut & category SVG charts (`GET /admin/analytics`), seller approval/suspension governance, AI kill-switch, outage simulation/restore, prompt rollback (`v1.1.0`/`v1.2.0`), and audit logs.
- **Evidence:** `apps/web/tests/storefront.test.tsx` (`3/3`), Playwright 5-role E2E (`5/5`), `npm run build` (`10/10` Next.js routes), and verified desktop/mobile screenshots.

### Assessment 02 — Commerce Backend APIs (+ LLM-Backed Application APIs)
- **Implementation:** Modular Express routers in `apps/api/src/modules/` (`auth`, `catalog`, `sellers`, `inventory`, `cartCheckout`, `orders`, `webhooks`, `ai`, `analyticsSupport`, `health`) using shared Zod schemas (`packages/shared/src/index.ts`), versioned `/api/v1`, request IDs, and `aiService.ts` (`PROMPT_REGISTRY`, bounded timeouts/tokens/budgets, correlation IDs).
- **Evidence:** `apps/api/tests/commerce.test.ts` (`6/6`), `apps/api/tests/ai_and_incidents.test.ts` (`4/4`).

### Assessment 03 — Commerce Database Model (+ AI-Ready Data Model & Retrieval)
- **Implementation:**
  - SQL DDL & `pgvector` schema: `db/migrations/001_core_commerce.sql`, `db/migrations/002_ai_pgvector_and_audit.sql`, `db/seeds/seed.sql`.
  - Seeded 32-product catalog (`apps/api/src/db/catalogSeed.ts`) + PostgreSQL snapshot upgrade helper (`ensureCatalogSeeded()` in `store.ts` & `postgresPersistence.ts`).
  - Runtime PostgreSQL transactional tables: `pgTransactions.ts` (`ms_inventory_balances` with `CHECK (reserved <= on_hand)`, `ms_stock_reservations`, `ms_stock_ledger`, `ms_idempotency_keys`, `ms_webhook_events`, `marketsphere_runtime_state`).
  - Tenant- & role-scoped retrieval (`aiKnowledgeChunks` with `tenantId`, `accessScope`, `allowedRoles`, `isRevoked`, `embeddingVersion`).
- **Evidence:** `ai_and_incidents.test.ts` (`4/4`); `postgres.integration.test.ts` previously verified `1/1` against Railway PostgreSQL 18 (skipped locally without `TEST_DATABASE_URL`).

### Assessment 04 — Marketplace Security (+ AI Security, Privacy & Responsible Access)
- **Implementation:** `apps/api/src/middleware/auth.ts` (JWT access/refresh rotation, `requireRole`), `rateLimit.ts`, `helmet`, `cors`, MIME upload validation (`thirdPartySandboxes.ts`), prompt-injection regex guards, secret redaction, and HITL approval checkpoints.
- **Evidence:** `apps/api/tests/rbac_5roles.test.ts` (`1/1` positive & `403` boundaries across all 5 roles), `commerce.test.ts` (seller isolation, customer order privacy, `.exe` upload rejection), `ai_and_incidents.test.ts` (injection blocking).

### Assessment 05 — Python Pricing & Feed Engine (+ Python Knowledge Pipeline)
- **Implementation:** `services/ai-recommender/app/pricing_feed.py` (`Decimal` deterministic promotion & multi-vendor commission calculation, bulk feed normalization), `knowledge_pipeline.py` (typed ingestion, deduplication, chunking).
- **Evidence:** `services/ai-recommender/tests/test_service.py` (`4/4` `pytest` passing, including `test_deterministic_pricing_and_commissions` and `test_bulk_feed_partial_failure_and_deduplication`).

### Assessment 06 — FastAPI Recommendation Service (+ FastAPI Model & Retrieval Service)
- **Implementation:** `services/ai-recommender/app/recommender.py` (32-item catalog + co-occurrence collaborative filtering + explainable cold-start fallback), `main.py` (`/health`, `/ready`, `/recommendations`, `/ai/rag/query`, `/eval/run`).
- **Evidence:** `pytest` (`test_recommendations_with_history_and_cold_start_fallback` & `test_agent_workflow_human_approval_and_golden_eval` passed).

### Assessment 07 — Inventory Reservation Engine (+ Stateful Agentic Workflow)
- **Implementation:**
  - `cartCheckout.routes.ts` + `pgTransactions.ts`: `BEGIN ... SELECT pg_advisory_xact_lock ... SELECT ... FOR UPDATE ... COMMIT` atomic reservation, `15`-minute TTL, `worker.ts` expiry sweep, and idempotent `stockLedger` movements.
  - `ai.routes.ts` + `services/ai-recommender/app/agent_graph.py`: bounded stateful return assistant (`awaiting_approval` → `completed` / `rejected`) with idempotent execution.
- **Evidence:** `commerce.test.ts` (atomic checkout & expiry), `ai_and_incidents.test.ts` (HITL approval idempotency).

### Assessment 08 — Commerce Third-Party Integrations (+ Tool Calling & MCP)
- **Implementation:** `apps/api/src/integrations/thirdPartySandboxes.ts` (HMAC-SHA256 signed payment/shipping webhooks, email & object storage sandboxes), `webhooks.routes.ts` (`ms_webhook_events` deduplication), `aiService.ts` (`MCP_TOOLS` JSON schemas separated by `read` vs `write` + `requiresHumanApproval`).
- **Evidence:** `commerce.test.ts` & `ai_and_incidents.test.ts` pass.

### Assessment 09 — Docker Marketplace Environment (+ Containerized AI Runtime)
- **Implementation:** `docker-compose.yml` (`postgres`, `redis`, `ai-recommender`, `api`, `worker`, `web` across isolated networks), non-root `appuser` Dockerfiles (`apps/api/Dockerfile`, `apps/web/Dockerfile` updated to copy `apps/web/public`, `services/ai-recommender/Dockerfile`), `.dockerignore`, `.railwayignore`.

### Assessment 10 — Git Collaboration & Reviews (+ Versioned Prompts & Agents)
- **Implementation:** `.github/PULL_REQUEST_TEMPLATE.md`, `.github/CODEOWNERS`, versioned `PROMPT_REGISTRY` (`v1.1.0`, `v1.2.0`) with runtime rollback, public GitHub repository https://github.com/priyanshudangi011/marketsphere.

### Assessment 11 — Marketplace CI/CD (+ AI Quality Gates)
- **Implementation:** `.github/workflows/ci-cd.yml` (`node-quality-and-tests`, `python-ai-and-eval-gate` asserting `pass_rate >= 1.0`, `docker-build`, `deploy-staging`, `deploy-production`).
- **Evidence:** Live GitHub Actions run `50123522878` passed all 5 jobs on `main` (https://github.com/priyanshudangi011/marketsphere/actions/runs/50123522878); note `deploy-staging`/`deploy-production` jobs execute pipeline promotion placeholders while Railway hosts the live containers directly.

### Assessment 12 — Commerce Test Suite (+ AI Evaluation & Regression Testing)
- **Verified Observed Results:**
  - `npm run lint`: `0` errors, `0` warnings.
  - `npm run typecheck`: `0` errors.
  - `apps/api` Vitest: `11 passed | 1 skipped (12)` (`commerce.test.ts` 6/6, `ai_and_incidents.test.ts` 4/4, `rbac_5roles.test.ts` 1/1; `postgres.integration.test.ts` skipped locally without `TEST_DATABASE_URL`).
  - `apps/web` Vitest: `3/3` passed (`storefront.test.tsx`).
  - `services/ai-recommender` pytest: `4/4` passed (`test_service.py`).
  - `apps/web` Playwright Chromium E2E: `5/5` passed (`marketplace.spec.ts` covering all 5 roles).

### Assessment 13 — Marketplace API Documentation (+ AI/Agent/Tool API Docs)
- **Implementation:** `docs/openapi.yaml`, `docs/MarketSphere.postman_collection.json`, `docs/ARCHITECTURE.md` (Mermaid architecture, ER, and HITL sequence diagrams), `docs/ASSESSMENT_GUIDE.md`.

### Assessment 14 — Marketplace Deployment (+ Production AI Observability)
- **Implementation:** Live HTTPS Railway project `marketsphere` redeployed and verified (`web` `abd00181`, `api` `9f414975`, `ai-recommender` `0fc32155`, private `Postgres` 18, private `Redis` 8.2; zero public DB TCP proxies). Live `/ready` (`productsCount: 32`, `fastApiStatus: "ok"`, `redisStatus: "ok"`), `/recommendations` (`4` items, `source: fastapi`), `/eval/run` (`5/5`), and all 8 Next.js routes return HTTP `200`.
- **Known Limitation:** Railway Free tier caps at 5 services, so the reservation-expiry worker runs both as a standalone entrypoint (`worker.ts`) and via a Redis-locked 30s interval inside `api` (`server.ts`).

### Assessment 15 — Marketplace Incident Simulation (+ Agentic Incident Response)
- **Implementation:** `docs/INCIDENT_RUNBOOKS.md`, `apps/api/tests/ai_and_incidents.test.ts` (outage simulation & `enabled: false` kill-switch while keeping checkout operational), and Admin UI incident controls (`/admin`).

---

## 3. Clear Disclosure of Mocked / Sandbox Components (Handbook Section 6 & 11)
- **Payment, Shipping, Email & Object Storage:** Deterministic sandboxes (`thirdPartySandboxes.ts`) — no real financial transactions or external mail/S3 calls.
- **LLM Provider:** `AI_PROVIDER=mock` in production for deterministic zero-key operation (supports `AI_PROVIDER=openai_compatible` via env vars).
- **Database Schema Adapter:** Production API uses transactional `ms_inventory_balances`, `ms_stock_reservations`, `ms_stock_ledger`, `ms_idempotency_keys`, `ms_webhook_events`, and `marketsphere_runtime_state` in PostgreSQL alongside the reference `db/migrations/*.sql` DDL files.
