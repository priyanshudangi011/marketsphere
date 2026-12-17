# MarketSphere Deployment, HTTPS, Backups & AI Observability (Assessment 14)

## 1. Environment Separation
- **Local (`NODE_ENV=development`)**: `DATA_BACKEND=memory` or Docker Postgres, `AI_PROVIDER=mock`.
- **Staging & Production (`NODE_ENV=production`)**: `DATA_BACKEND=postgres`, PostgreSQL + Redis bound strictly to `internal_data` Docker network (never exposed on public host ports).

## 2. HTTPS Reverse Proxy (Nginx / Caddy Reference)
Terminate TLS 1.2/1.3 at the edge reverse proxy and forward to internal services:
- `https://marketsphere.example.com/` -> `http://web:3000`
- `https://api.marketsphere.example.com/` -> `http://api:4000`
- Enforce HSTS, `X-Content-Type-Options: nosniff`, and request body limits (`client_max_body_size 2m`).

## 3. PostgreSQL Backup & Restore Verification
```bash
# Daily compressed logical backup
docker compose exec -T postgres pg_dump -U marketsphere -Fc marketsphere > backup_$(date +%F).dump

# Restore drill into verification database
docker compose exec -T postgres pg_restore -U marketsphere -d marketsphere_restore --clean --if-exists < backup_2026-12-17.dump
```

## 4. AI Cost, Latency & Alert Thresholds
- **Daily Cost Budget**: `AI_DAILY_COST_BUDGET_USD=25.00` (enforced in `aiService.ts`, returns `429 AI_BUDGET_EXCEEDED` without breaking core checkout).
- **Timeout Guard**: `AI_REQUEST_TIMEOUT_MS=8000` with automatic deterministic fallback.
- **Alert Thresholds**: Trigger operator alert when `fallbackCount / totalRequests > 0.15`, `blockedSecurityCount` spikes, or API `5xx` rate exceeds `1%`.
