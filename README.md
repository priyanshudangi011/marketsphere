# MarketSphere — Multi-Vendor Commerce, Inventory, Order & AI Platform

MarketSphere is a multi-vendor marketplace implementation covering all **15 mandatory assessments** and **AI & Agentic Engineering extensions** for Project 04.

## Architecture Overview
- **`apps/web`**: Next.js App Router + TypeScript + Tailwind CSS + TanStack Query storefront, order tracker, seller/admin views, and streaming AI assistant drawer.
- **`apps/api`**: Node.js + Express + TypeScript modular REST API (JWT + refresh rotation, RBAC, atomic inventory reservations, idempotent checkout, signed webhooks, sandbox integrations, grounded RAG, and human-in-the-loop agent workflow).
- **`packages/shared`**: Shared Zod schemas, TypeScript domain contracts, and order state transition rules.
- **`services/ai-recommender`**: Python 3 + FastAPI + Pydantic service for deterministic pricing/commission rules, bulk feed normalization, co-occurrence recommendations with cold-start fallback, knowledge pipeline, bounded agent graph, and golden evaluation runner.
- **`db/migrations`**: PostgreSQL + `pgvector` schema migrations and synthetic seed data.

## Quick Start (Local Node.js Mode)
```bash
cp .env.example .env
npm install --workspaces --include-workspace-root
npm run build --workspace=@marketsphere/shared
npm run typecheck
npm run test
```

## Full Containerized Stack (PostgreSQL + pgvector + Redis + FastAPI + Express + Next.js)
```bash
docker compose up --build
```

## Live Cloud Deployment (Railway)
- **Storefront Web (`apps/web`)**: https://web-production-f4aae8dc.up.railway.app
- **Commerce & AI Gateway (`apps/api`)**: https://api-production-2a60ad3c.up.railway.app
- **FastAPI Pricing & AI Recommender (`services/ai-recommender`)**: https://ai-recommender-production.up.railway.app

## Assessment Coverage Summary
1. **Assessments 01–04**: Next.js UI, Express Commerce API, PostgreSQL + pgvector migrations, RBAC/seller isolation, prompt-injection & tenant-isolation guards.
2. **Assessments 05–08**: FastAPI pricing/feed engine, recommender with cold-start fallback, atomic stock reservation & stateful agent workflow with human approval, signed payment/shipping/email/storage sandboxes & MCP tool contracts.
3. **Assessments 09–15**: Docker Compose with internal networks & non-root containers, GitHub templates/CODEOWNERS/CI-CD with AI evaluation gates, OpenAPI + Postman docs, concurrency/webhook/incident test suites, and RCA runbooks (`docs/INCIDENT_RUNBOOKS.md`).

## Known Limitations & Sandbox Boundaries
- **Zero-dependency test adapter**: By default `DATA_BACKEND=memory` uses an in-process transactional `MemoryStore` with mutex locking so all Node/Vitest tests run without a local PostgreSQL/Redis server; set `DATA_BACKEND=postgres` in `.env` or Docker Compose for PostgreSQL + `pgvector`.
- **Sandbox Integrations**: Payment, shipping, email, and object storage providers are deterministic sandboxes; `AI_PROVIDER=mock` provides deterministic grounded responses offline without external LLM API keys.
