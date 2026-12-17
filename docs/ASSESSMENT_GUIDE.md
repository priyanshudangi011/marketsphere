# MarketSphere Assessment Matrix & Evidence Guide

| Assessment | Core Scope | AI & Agentic Extension | Key Implementation & Test Files |
| :--- | :--- | :--- | :--- |
| **01** | Storefront, search, cart, checkout, seller & admin UI | Streaming AI assistant drawer, citations, cancellation, feedback | `apps/web/src/components/MarketplaceWorkspace.tsx`, `AiAssistantDrawer.tsx`, `apps/web/tests/storefront.test.tsx` |
| **02** | Modular Express REST APIs & state transitions | Provider-agnostic LLM boundary, prompt versioning, correlation IDs | `apps/api/src/modules/*.routes.ts`, `apps/api/src/integrations/aiService.ts` |
| **03** | PostgreSQL schema, ledger, reservations, settlements | Tenant/role-scoped `ai_knowledge_chunks` (`pgvector`) & revocation | `db/migrations/001_core_commerce.sql`, `db/migrations/002_ai_pgvector_and_audit.sql` |
| **04** | RBAC, seller isolation, rate limits, safe upload MIME checks | Prompt injection defense, redaction, human approval audit | `apps/api/src/middleware/auth.ts`, `apps/api/tests/ai_and_incidents.test.ts` |
| **05** | Python pricing, commissions, bulk feed normalization | Reproducible Python knowledge ingestion & deduplication pipeline | `services/ai-recommender/app/pricing_feed.py`, `knowledge_pipeline.py` |
| **06** | FastAPI recommendations + cold-start fallback | Grounded RAG query endpoint with confidence & citation metadata | `services/ai-recommender/app/recommender.py`, `main.py` |
| **07** | Atomic stock reservations, expiry, concurrent checkout lock | Bounded stateful agent workflow (`awaiting_approval` -> human approve) | `apps/api/src/modules/cartCheckout.routes.ts`, `services/ai-recommender/app/agent_graph.py` |
| **08** | Signed payment & shipping webhooks, email & storage sandboxes | MCP tool schema registry (`read` vs `write` + approval gate) | `apps/api/src/modules/webhooks.routes.ts`, `apps/api/src/integrations/thirdPartySandboxes.ts` |
| **09** | Multi-container Docker Compose with isolated networks | Non-root containers, healthchecks, externalized AI flags & mock mode | `docker-compose.yml`, `apps/*/Dockerfile`, `services/ai-recommender/Dockerfile` |
| **10** | PR template, CODEOWNERS, migration review discipline | Versioned `PROMPT_REGISTRY` & rollback support | `.github/PULL_REQUEST_TEMPLATE.md`, `.github/CODEOWNERS` |
| **11** | GitHub Actions UI/API/Python tests & Docker build | Deterministic AI golden evaluation gate (`pass_rate >= 1.0`) | `.github/workflows/ci-cd.yml` |
| **12** | Overselling, duplicates, refunds, isolation test suite | Golden evaluation dataset for groundedness, isolation & safety | `apps/api/tests/commerce.test.ts`, `services/ai-recommender/eval/golden_dataset.json` |
| **13** | OpenAPI 3.0.3 spec & Postman collection | Documented AI contracts, prompt versions & sequence diagram | `docs/openapi.yaml`, `docs/MarketSphere.postman_collection.json`, `docs/ARCHITECTURE.md` |
| **14** | Production-like environment & observability endpoints | Latency, cost budget, fallback metrics & kill-switch config | `apps/api/src/modules/health.routes.ts`, `ai.routes.ts` |
| **15** | Concurrent last-item & webhook RCA runbooks | AI outage & prompt regression exercise + core fallback verification | `docs/INCIDENT_RUNBOOKS.md`, `apps/api/tests/ai_and_incidents.test.ts` |
