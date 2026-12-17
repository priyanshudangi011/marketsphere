# MarketSphere Architecture & Design Decisions

## 1. System Architecture

```mermaid
flowchart LR
  User["Customer / Seller / Admin Browser"] --> Web["Next.js App Router (apps/web)"]
  Web -->|REST + SSE /api/v1| Api["Express Commerce & AI Gateway (apps/api)"]
  Api -->|SQL / pgvector| Pg["PostgreSQL + pgvector (System of Record)"]
  Api -->|Cache & Jobs| Redis["Redis"]
  Api -->|Pricing / Recommendations / Eval| Py["FastAPI Service (services/ai-recommender)"]
  Api -->|Sandbox Adapters| Ext["Payment / Shipping / Email / Storage / LLM"]
```

## 2. Service Ownership Boundaries

- **Express API (`apps/api`)**: Authoritative business API for authentication/RBAC, sellers, catalog/SKUs, cart, atomic inventory reservations, checkout, orders, payments, webhooks, returns, settlements, AI request gateway, and human-in-the-loop agent checkpoints.
- **PostgreSQL + pgvector (`db/migrations/`)**: System of record for all commerce state, stock ledger, idempotency keys, webhook deduplication, tenant-scoped `ai_knowledge_chunks`, `ai_request_logs`, and `agent_workflow_runs`.
- **FastAPI Service (`services/ai-recommender`)**: Bounded stateless/batch engine for deterministic promotion & commission calculations, bulk catalog feed normalization, co-occurrence recommendations with cold-start fallback, reproducible RAG knowledge pipeline, and golden evaluation runner.
- **Next.js App (`apps/web`)**: Typed UI for storefront discovery, cart/checkout, order tracking, seller/admin portals, and streaming AI assistant drawer.

## 3. Database ER Overview

```mermaid
erDiagram
  USERS ||--o| SELLERS : owns
  SELLERS ||--o{ PRODUCTS : lists
  PRODUCTS ||--o{ SKUS : has
  SKUS ||--o{ INVENTORY_BALANCES : stocked_in
  WAREHOUSES ||--o{ INVENTORY_BALANCES : holds
  USERS ||--o{ ORDERS : places
  ORDERS ||--|{ ORDER_ITEMS : contains
  ORDERS ||--o{ PAYMENTS : paid_by
  ORDERS ||--o{ SHIPMENTS : fulfilled_by
  ORDER_ITEMS ||--o{ RETURNS : refunded_via
  AI_KNOWLEDGE_CHUNKS }o--|| USERS : scoped_for
```

## 4. AI Assistant & Agentic Human-in-the-Loop Sequence

```mermaid
sequenceDiagram
  participant U as Authenticated User
  participant API as Express AI Gateway
  participant Guard as Injection & RBAC Filter
  participant RAG as Scoped Retrieval
  participant LLM as Provider (Mock / OpenAI)
  participant Agent as Stateful Workflow Store

  U->>API: POST /api/v1/ai/query or /ai/agent/return-assistant
  API->>Guard: Check feature flag, budget, rate limit & prompt injection
  Guard->>RAG: Filter by tenant_id, access_scope, allowed_roles, is_revoked=false
  RAG-->>API: Grounded citations
  API->>LLM: Bounded timeout/token prompt (or deterministic fallback)
  LLM-->>API: Draft response / proposed tool action
  API->>Agent: Checkpoint state = awaiting_approval
  API-->>U: Return response + citations OR approval prompt
  U->>API: POST /api/v1/ai/agent/approve (approved=true)
  API->>Agent: Verify ownership & idempotency, execute return creation
```

## 5. Key Trade-Offs & Adapter Transparency

- **Transactional Locking**: In PostgreSQL mode, inventory reservations execute inside `BEGIN ... SELECT ... FOR UPDATE ... COMMIT`. In zero-dependency local/test mode (`DATA_BACKEND=memory`), `MemoryStore.withLock()` serializes critical reservation and webhook sections with identical atomic semantics.
- **Deterministic AI Mode**: `AI_PROVIDER=mock` uses deterministic feature-hashing embeddings and grounded record synthesis so CI/CD and local verification require zero paid API keys while supporting `AI_PROVIDER=openai_compatible` in production.
