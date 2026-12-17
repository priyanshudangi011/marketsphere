-- MarketSphere Migration 002: AI-Ready Data Model, pgvector Retrieval, Audit & Agent Checkpoints
-- Covers Assessment 03 AI Extension, Assessment 04 AI Security, Assessment 07 Stateful Agent Workflow.

CREATE EXTENSION IF NOT EXISTS "vector";

-- Tenant- and Role-Aware Grounded Knowledge Chunks
CREATE TABLE IF NOT EXISTS ai_knowledge_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type TEXT NOT NULL CHECK (source_type IN ('product', 'policy', 'order_summary', 'seller_guide', 'faq')),
  source_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL DEFAULT 'global', -- 'global' for public catalog/policies, or seller_id / customer_id
  access_scope TEXT NOT NULL CHECK (access_scope IN ('public', 'customer_owner', 'seller_owner', 'support_internal', 'admin_only')),
  allowed_roles TEXT[] NOT NULL DEFAULT ARRAY['customer', 'seller', 'warehouse_operator', 'support_agent', 'admin'],
  content TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  embedding_version TEXT NOT NULL DEFAULT 'hash-v1-384',
  embedding vector(384),
  is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
  retention_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_type, source_id, content_hash, embedding_version)
);

CREATE INDEX IF NOT EXISTS idx_ai_chunks_tenant_scope ON ai_knowledge_chunks(tenant_id, access_scope, is_revoked);
CREATE INDEX IF NOT EXISTS idx_ai_chunks_source ON ai_knowledge_chunks(source_type, source_id);

-- LLM & AI Request Audit Log (No secrets or raw PII persisted)
CREATE TABLE IF NOT EXISTS ai_request_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  correlation_id TEXT NOT NULL UNIQUE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  user_role TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'fallback', 'blocked_security', 'rate_limited', 'error')),
  latency_ms INTEGER NOT NULL,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  estimated_cost_usd NUMERIC(10, 6) NOT NULL DEFAULT 0,
  cited_chunk_ids TEXT[] NOT NULL DEFAULT '{}',
  helpful_feedback BOOLEAN,
  feedback_correction TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_logs_created ON ai_request_logs(created_at DESC);

-- Stateful Agentic Workflow Checkpoints & Human-in-the-Loop Approvals (Assessment 07 AI Extension)
CREATE TABLE IF NOT EXISTS agent_workflow_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  correlation_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  user_role TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  current_state TEXT NOT NULL CHECK (
    current_state IN ('planned', 'retrieving', 'awaiting_approval', 'executing_tool', 'completed', 'rejected', 'escalated', 'failed')
  ),
  step_count INTEGER NOT NULL DEFAULT 0,
  max_steps INTEGER NOT NULL DEFAULT 6,
  state_payload JSONB NOT NULL,
  proposed_action JSONB,
  idempotency_key TEXT NOT NULL UNIQUE,
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  approval_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  correlation_id TEXT NOT NULL,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
