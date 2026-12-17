# MarketSphere (Project 04) — Assessment-by-Assessment Traceability & Evidence Report

**Learner:** Priyanshu Dangi  
**Project:** MarketSphere — Multi-Vendor Commerce, Inventory, Order & AI Platform  
**Live Web URL:** https://web-production-f4aae8dc.up.railway.app  
**Live API Base URL:** https://api-production-2a60ad3c.up.railway.app/api/v1  
**Live FastAPI URL:** https://ai-recommender-production.up.railway.app  
**GitHub Repository:** Pending user publication (local `main` branch verified clean at commit `0479530`; zero secrets detected; `gh`/remote URL pending)

---

## 1. Executive Summary of Verification Status

| Category | Verified Status | Evidence |
| --- | --- | --- |
| TypeScript Checks (`shared`, `api`, `web`) | **PASS** | `npm run typecheck` exited `0` |
| Node / Vitest API Suite | **PASS** | `11/11` unit/integration tests passed (`commerce.test.ts`, `ai_and_incidents.test.ts`, `rbac_5roles.test.ts`) |
| PostgreSQL 18 Transactional Integration Suite | **PASS** | `postgres.integration.test.ts` passed (`1/1`) against live Railway PostgreSQL 18 (`marketsphere_test`), proving concurrent race lock, webhook deduplication, refund idempotency, and crash reload |
| Web UI Vitest Suite | **PASS** | `4/4` tests passed (`storefront.test.tsx`) |
| Production Build (`shared`, `api`, `web`) | **PASS** | `npm run build` (`next build` + `tsc`) exited `0` |
| Live Railway Stack (`web`, `api`, `ai-recommender`, `Postgres`, `Redis`) | **PASS (Updated & Redeploying)** | Verified live `/ready`, `/api/v1/recommendations`, `/api/v1/pricing/preview`, `/eval/run`, and full end-to-end checkout -> payment -> shipment -> AI HITL return -> refund lifecycle |
| Local Python `pytest` / Playwright E2E / Live GitHub Actions Run | **NOT RUN LOCALLY** | Local Windows host lacks Python binary and Playwright Chromium/GitHub remote; FastAPI container is live and `/eval/run` passed `5/5` (`pass_rate: 1.0`) |

---

## 2. Assessment-by-Assessment Traceability Matrix (01–15)

### Assessment 01 — Marketplace Storefront & Seller UI (+ AI-Assisted UX)
- **Implementation:** `apps/web/src/components/MarketplaceWorkspace.tsx`, `ProductDetailModal.tsx`, `SellerPortalPanel.tsx`, `AdminPortalPanel.tsx`, `AiAssistantDrawer.tsx`, `Providers.tsx`.
- **Role-Based Dashboards Verified:**
  - **Customer:** Catalog search/filter, FastAPI recommendations, Product Details & Reviews modal, Cart `+/-`/remove, Checkout with `WELCOME10`, Sandbox Payment capture, Orders tracking, AI Return Proposal + Streaming AI Drawer with citations, abort cancellation, and feedback.
  - **Seller:** `SellerPortalPanel` (settlements breakdown, SKU inventory + Restock `+10`, Publish Product & SKU, FastAPI Pricing Calculator) + Seller order shipping.
  - **Warehouse Operator:** `SellerPortalPanel` scoped to Warehouse Inventory & Reservation Operations (all warehouse SKUs, Restock `+10`, Expire Stale Reservations) + Orders shipping/delivery.
  - **Support Agent:** `AdminPortalPanel` scoped to Support Return & Refund Queue (`Approve Refund` / `Reject`), Sellers read view, and AI Observability read view.
  - **Admin:** Full Seller Approve/Suspend, AI Kill-Switch, Outage Simulation/Restore, Prompt Version Rollback (`v1.1.0`/`v1.2.0`), Expire Reservations, Audit logs.
- **Evidence:** `apps/web/tests/storefront.test.tsx` (`4/4` passed), `npm run build` (`next build` succeeded).

### Assessment 02 — Commerce Backend APIs (+ LLM-Backed Application APIs)
- **Implementation:** Modular Express routers in `apps/api/src/modules/` (`auth`, `catalog`, `sellers`, `inventory`, `cartCheckout`, `orders`, `webhooks`, `ai`, `health`) using shared Zod schemas (`packages/shared/src/index.ts`), versioned `/api/v1`, request IDs, and `aiService.ts` (`PROMPT_REGISTRY`, bounded timeouts/tokens/budgets, correlation IDs).
- **Evidence:** `apps/api/tests/commerce.test.ts` (`6/6` passed), `apps/api/tests/ai_and_incidents.test.ts` (`4/4` passed).

### Assessment 03 — Commerce Database Model (+ AI-Ready Data Model & Retrieval)
- **Implementation:**
  - SQL DDL & `pgvector` schema: `db/migrations/001_core_commerce.sql`, `db/migrations/002_ai_pgvector_and_audit.sql`, `db/seeds/seed.sql`.
  - Runtime PostgreSQL transactional tables & snapshot durability: `apps/api/src/db/pgTransactions.ts` (`ms_inventory_balances` with `CHECK (reserved <= on_hand)`, `ms_stock_reservations`, `ms_stock_ledger`, `ms_idempotency_keys`, `ms_webhook_events`, `marketsphere_runtime_state`), `postgresPersistence.ts`.
  - Tenant- & role-scoped retrieval (`aiKnowledgeChunks` with `tenantId`, `accessScope`, `allowedRoles`, `isRevoked`, `embeddingVersion`).
- **Evidence:** `apps/api/tests/postgres.integration.test.ts` passed against PostgreSQL 18; `ai_and_incidents.test.ts` verifies revoked & cross-tenant chunk exclusion.

### Assessment 04 — Marketplace Security (+ AI Security, Privacy & Responsible Access)
- **Implementation:** `apps/api/src/middleware/auth.ts` (JWT access/refresh rotation, `requireRole`), `rateLimit.ts`, `helmet`, `cors`, MIME upload validation (`thirdPartySandboxes.ts`), prompt-injection regex guards, secret redaction, and HITL approval checkpoints.
- **Evidence:** `apps/api/tests/rbac_5roles.test.ts` (`customer`, `seller`, `warehouse_operator`, `support_agent`, `admin` positive & `403` boundary checks), `commerce.test.ts` (seller isolation, customer order privacy, `.exe` upload rejection), `ai_and_incidents.test.ts` (injection blocking).

### Assessment 05 — Python Pricing & Feed Engine (+ Python Knowledge Pipeline)
- **Implementation:** `services/ai-recommender/app/pricing_feed.py` (`Decimal` deterministic promotion & multi-vendor commission calculation, bulk feed normalization), `knowledge_pipeline.py` (typed ingestion, deduplication, chunking).
- **Integrated Live:** Express `POST /api/v1/pricing/preview` calls FastAPI `POST /pricing/calculate` via `fastApiClient.ts` (`PRICING_SOURCE=fastapi` verified live).

### Assessment 06 — FastAPI Recommendation Service (+ FastAPI Model & Retrieval Service)
- **Implementation:** `services/ai-recommender/app/recommender.py` (co-occurrence collaborative filtering + explainable cold-start fallback), `main.py` (`/health`, `/ready`, `/recommendations`, `/ai/rag/query`, `/eval/run`).
- **Integrated Live:** Express `GET /api/v1/recommendations` calls FastAPI `POST /recommendations` (`REC_SOURCE=fastapi` verified live).

### Assessment 07 — Inventory Reservation Engine (+ Stateful Agentic Workflow)
- **Implementation:**
  - `cartCheckout.routes.ts` + `pgTransactions.ts`: `BEGIN ... SELECT pg_advisory_xact_lock ... SELECT ... FOR UPDATE ... COMMIT` atomic reservation, `15`-minute TTL, `worker.ts` expiry sweep, and idempotent `stockLedger` movements.
  - `ai.routes.ts` + `services/ai-recommender/app/agent_graph.py`: bounded stateful return assistant (`awaiting_approval` -> `completed` / `rejected`) with idempotent execution.
- **Evidence:** `postgres.integration.test.ts` proved concurrent last-item race returns `201` + `409` with `reserved <= on_hand`; `ai_and_incidents.test.ts` proved HITL approval idempotency.

### Assessment 08 — Commerce Third-Party Integrations (+ Tool Calling & MCP)
- **Implementation:** `apps/api/src/integrations/thirdPartySandboxes.ts` (HMAC-SHA256 signed payment/shipping webhooks, email & object storage sandboxes), `webhooks.routes.ts` (`ms_webhook_events` deduplication), `aiService.ts` (`MCP_TOOLS` JSON schemas separated by `read` vs `write` + `requiresHumanApproval`).
- **Evidence:** `commerce.test.ts` + `postgres.integration.test.ts` verify signature rejection, concurrent duplicate webhook deduplication, and idempotent refunds.

### Assessment 09 — Docker Marketplace Environment (+ Containerized AI Runtime)
- **Implementation:** `docker-compose.yml` (`postgres`, `redis`, `ai-recommender`, `api`, `worker`, `web` across `public_edge`, `internal_app`, `internal_data` networks), non-root `appuser` Dockerfiles (`apps/api/Dockerfile`, `apps/web/Dockerfile`, `services/ai-recommender/Dockerfile`), `.dockerignore`, `.railwayignore`.
- **Evidence:** All 3 service Dockerfiles built and passed healthchecks on Railway (`ams` region).

### Assessment 10 — Git Collaboration & Reviews (+ Versioned Prompts & Agents)
- **Implementation:** `.github/PULL_REQUEST_TEMPLATE.md`, `.github/CODEOWNERS`, versioned `PROMPT_REGISTRY` (`v1.1.0`, `v1.2.0`) with runtime rollback, local Git repository on `main` (`947ef12`, `0479530`).
- **Known Limitation:** Local commits are ready; remote GitHub push & PR branch protection await user GitHub repo URL/auth.

### Assessment 11 — Marketplace CI/CD (+ AI Quality Gates)
- **Implementation:** `.github/workflows/ci-cd.yml` (`node-quality-and-tests`, `python-ai-and-eval-gate` asserting `pass_rate >= 1.0`, `docker-build`, `deploy-staging`, `deploy-production`).
- **Known Limitation:** GitHub Actions workflow run history will trigger once pushed to GitHub.

### Assessment 12 — Commerce Test Suite (+ AI Evaluation & Regression Testing)
- **Implementation & Observed Results:**
  - `apps/api/tests/commerce.test.ts`: `6/6` passed.
  - `apps/api/tests/ai_and_incidents.test.ts`: `4/4` passed.
  - `apps/api/tests/rbac_5roles.test.ts`: `1/1` passed.
  - `apps/api/tests/postgres.integration.test.ts`: `1/1` passed against real PostgreSQL 18.
  - `apps/web/tests/storefront.test.tsx`: `4/4` passed.
  - Live `POST https://ai-recommender-production.up.railway.app/eval/run`: `5/5` passed (`pass_rate: 1.0`).
- **Known Limitation:** Local `pytest` and Playwright E2E browser runner (`apps/web/tests/e2e/marketplace.spec.ts`) were not executed locally due to missing local Python/Playwright browser installs.

### Assessment 13 — Marketplace API Documentation (+ AI/Agent/Tool API Docs)
- **Implementation:** `docs/openapi.yaml`, `docs/MarketSphere.postman_collection.json`, `docs/ARCHITECTURE.md` (Mermaid architecture, ER, and HITL sequence diagrams), `docs/ASSESSMENT_GUIDE.md`.

### Assessment 14 — Marketplace Deployment (+ Production AI Observability)
- **Implementation:** Live HTTPS Railway project `marketsphere` (`web`, `api`, `ai-recommender`, private `Postgres`, private `Redis`). Zero public database TCP proxies (`list-tcp-proxies` = none). `/ready`, `/health`, `/metrics`, and `/api/v1/ai/observability` active.
- **Known Limitation:** Railway Free tier caps at 5 services, so the reservation-expiry worker runs both as a standalone entrypoint (`worker.ts`) and via a Redis-locked 30s interval inside `api` (`server.ts`).

### Assessment 15 — Marketplace Incident Simulation (+ Agentic Incident Response)
- **Implementation:** `docs/INCIDENT_RUNBOOKS.md`, `apps/api/tests/ai_and_incidents.test.ts` (simulates `forceProviderFailure` outage & `enabled: false` kill-switch while verifying checkout remains unaffected), and Admin UI incident controls.

---

## 3. Clear Disclosure of Mocked / Sandbox Components (Handbook Section 6 & 11)
- **Payment, Shipping, Email & Object Storage:** Deterministic sandboxes (`thirdPartySandboxes.ts`) — no real financial transactions or external mail/S3 calls.
- **LLM Provider:** `AI_PROVIDER=mock` in production for deterministic zero-key operation (supports `AI_PROVIDER=openai_compatible` via env vars).
- **Database Schema Adapter:** Production API uses transactional `ms_inventory_balances`, `ms_stock_reservations`, `ms_stock_ledger`, `ms_idempotency_keys`, `ms_webhook_events`, and `marketsphere_runtime_state` in PostgreSQL alongside the reference `db/migrations/*.sql` DDL files.
