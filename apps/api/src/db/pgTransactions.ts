import type { Pool, PoolClient } from 'pg';
import { getPostgresPool } from './postgresPool.js';
import { store } from './store.js';

const STATE_ADVISORY_LOCK_ID = 9042001;

export function isPostgresBackend(): boolean {
  return process.env.DATA_BACKEND === 'postgres';
}

/**
 * Ensures normalized PostgreSQL tables exist with row-level CHECK and UNIQUE constraints
 * for multi-instance transactional inventory reservations and durable idempotency.
 */
export async function ensurePostgresTransactionalSchema(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS marketsphere_runtime_state (
      id TEXT PRIMARY KEY,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS ms_inventory_balances (
      id TEXT PRIMARY KEY,
      sku_id TEXT NOT NULL,
      warehouse_id TEXT NOT NULL,
      on_hand INTEGER NOT NULL CHECK (on_hand >= 0),
      reserved INTEGER NOT NULL CHECK (reserved >= 0),
      version INTEGER NOT NULL DEFAULT 1,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CHECK (reserved <= on_hand)
    );

    CREATE TABLE IF NOT EXISTS ms_stock_reservations (
      id TEXT PRIMARY KEY,
      sku_id TEXT NOT NULL,
      warehouse_id TEXT NOT NULL,
      order_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      status TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS ms_stock_ledger (
      id TEXT PRIMARY KEY,
      sku_id TEXT NOT NULL,
      warehouse_id TEXT NOT NULL,
      delta INTEGER NOT NULL,
      movement_type TEXT NOT NULL,
      reference_type TEXT NOT NULL,
      reference_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS ms_idempotency_keys (
      scope TEXT NOT NULL,
      key_id TEXT NOT NULL,
      response_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (scope, key_id)
    );

    CREATE TABLE IF NOT EXISTS ms_webhook_events (
      dedupe_key TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      event_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      payload_hash TEXT NOT NULL,
      processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

export async function syncInventoryBalancesToPg(client: PoolClient): Promise<void> {
  const bals = Array.from(store.inventoryBalances.values());
  if (bals.length === 0) return;

  await client.query(
    `INSERT INTO ms_inventory_balances (id, sku_id, warehouse_id, on_hand, reserved, version, updated_at)
     SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[], $4::int[], $5::int[], $6::int[], $7::timestamptz[])
     ON CONFLICT (id) DO UPDATE SET
       on_hand = EXCLUDED.on_hand,
       reserved = EXCLUDED.reserved,
       version = EXCLUDED.version,
       updated_at = EXCLUDED.updated_at`,
    [
      bals.map((b) => b.id),
      bals.map((b) => b.skuId),
      bals.map((b) => b.warehouseId),
      bals.map((b) => b.onHand),
      bals.map((b) => b.reserved),
      bals.map((b) => b.version),
      bals.map((b) => b.updatedAt),
    ]
  );
}

export async function reserveBalanceInPgTx(
  client: PoolClient,
  params: {
    skuId: string;
    quantity: number;
    reservationId: string;
    orderId: string;
    userId: string;
    resvIdempotencyKey: string;
    ledgerId: string;
    ledgerIdempotencyKey: string;
    expiresAt: string;
    nowIso: string;
  }
): Promise<string | null> {
  const rows = await client.query<{ id: string; warehouse_id: string; on_hand: number; reserved: number }>(
    `SELECT id, warehouse_id, on_hand, reserved
     FROM ms_inventory_balances
     WHERE sku_id = $1
     ORDER BY id
     FOR UPDATE`,
    [params.skuId]
  );

  const match = rows.rows.find((r) => r.on_hand - r.reserved >= params.quantity);
  if (!match) return null;

  await client.query(
    `UPDATE ms_inventory_balances
     SET reserved = reserved + $1, version = version + 1, updated_at = $2::timestamptz
     WHERE id = $3`,
    [params.quantity, params.nowIso, match.id]
  );

  await client.query(
    `INSERT INTO ms_stock_reservations
       (id, sku_id, warehouse_id, order_id, user_id, quantity, status, idempotency_key, expires_at, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, 'active', $7, $8::timestamptz, $9::timestamptz, $9::timestamptz)
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [
      params.reservationId,
      params.skuId,
      match.warehouse_id,
      params.orderId,
      params.userId,
      params.quantity,
      params.resvIdempotencyKey,
      params.expiresAt,
      params.nowIso,
    ]
  );

  await client.query(
    `INSERT INTO ms_stock_ledger
       (id, sku_id, warehouse_id, delta, movement_type, reference_type, reference_id, idempotency_key, created_at)
     VALUES ($1, $2, $3, $4, 'reserve', 'order', $5, $6, $7::timestamptz)
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [
      params.ledgerId,
      params.skuId,
      match.warehouse_id,
      -params.quantity,
      params.orderId,
      params.ledgerIdempotencyKey,
      params.nowIso,
    ]
  );

  return match.warehouse_id;
}

export async function claimIdempotencyKeyPgTx(
  client: PoolClient,
  scope: string,
  keyId: string,
  responsePayload: Record<string, unknown> = {}
): Promise<boolean> {
  const res = await client.query(
    `INSERT INTO ms_idempotency_keys (scope, key_id, response_json)
     VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (scope, key_id) DO NOTHING
     RETURNING key_id`,
    [scope, keyId, JSON.stringify(responsePayload)]
  );
  return res.rowCount === 1;
}

export async function claimWebhookEventPgTx(
  client: PoolClient,
  params: {
    dedupeKey: string;
    provider: string;
    eventId: string;
    eventType: string;
    payloadHash: string;
    processedAt: string;
  }
): Promise<boolean> {
  const res = await client.query(
    `INSERT INTO ms_webhook_events (dedupe_key, provider, event_id, event_type, payload_hash, processed_at)
     VALUES ($1, $2, $3, $4, $5, $6::timestamptz)
     ON CONFLICT (dedupe_key) DO NOTHING
     RETURNING dedupe_key`,
    [params.dedupeKey, params.provider, params.eventId, params.eventType, params.payloadHash, params.processedAt]
  );
  return res.rowCount === 1;
}

/**
 * Executes a critical mutation inside a PostgreSQL transaction serialized across instances,
 * reloading the authoritative snapshot before mutation and committing updated snapshot + rows atomically.
 * In memory mode, falls back to store.withLock().
 */
export async function runDurableTx<T>(
  fn: (pgClient: PoolClient | null) => Promise<T> | T
): Promise<T> {
  if (!isPostgresBackend()) {
    return store.withLock(() => fn(null));
  }

  return store.withLock(async () => {
    const pool = getPostgresPool();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1)', [STATE_ADVISORY_LOCK_ID]);

      const stateRow = await client.query<{ payload: Record<string, unknown> }>(
        'SELECT payload FROM marketsphere_runtime_state WHERE id = $1 FOR UPDATE',
        ['primary']
      );
      if (stateRow.rows.length > 0 && stateRow.rows[0]?.payload) {
        store.importSnapshot(stateRow.rows[0].payload);
        store.ensureCatalogSeeded();
      }

      const result = await fn(client);

      await syncInventoryBalancesToPg(client);
      await client.query(
        `INSERT INTO marketsphere_runtime_state (id, payload, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        ['primary', JSON.stringify(store.exportSnapshot())]
      );

      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      // Reload clean committed snapshot from DB so memory never retains rolled-back mutations
      const cleanRow = await pool
        .query<{ payload: Record<string, unknown> }>(
          'SELECT payload FROM marketsphere_runtime_state WHERE id = $1',
          ['primary']
        )
        .catch(() => null);
      if (cleanRow && cleanRow.rows.length > 0 && cleanRow.rows[0]?.payload) {
        store.importSnapshot(cleanRow.rows[0].payload);
      }
      throw err;
    } finally {
      client.release();
    }
  });
}
