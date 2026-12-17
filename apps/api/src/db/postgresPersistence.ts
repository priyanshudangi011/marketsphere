import { ensurePostgresTransactionalSchema, isPostgresBackend, syncInventoryBalancesToPg } from './pgTransactions.js';
import { getPostgresPool } from './postgresPool.js';
import { store } from './store.js';

let postgresConnected = false;

export function isPostgresConnected(): boolean {
  return postgresConnected;
}

/**
 * Initializes PostgreSQL transactional tables and durable snapshot state when DATA_BACKEND=postgres.
 * Restores persisted store state if present, or writes the initial seeded snapshot.
 */
export async function initPostgresPersistence(): Promise<void> {
  if (!isPostgresBackend()) return;

  try {
    const pool = getPostgresPool();
    await ensurePostgresTransactionalSchema(pool);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1)', [9042001]);

      const existing = await client.query<{ payload: Record<string, unknown> }>(
        'SELECT payload FROM marketsphere_runtime_state WHERE id = $1 FOR UPDATE',
        ['primary']
      );

      if (existing.rows.length > 0 && existing.rows[0]?.payload) {
        store.importSnapshot(existing.rows[0].payload);
        if (store.ensureCatalogSeeded()) {
          await client.query(
            `UPDATE marketsphere_runtime_state SET payload = $1::jsonb, updated_at = NOW() WHERE id = 'primary'`,
            [JSON.stringify(store.exportSnapshot())]
          );
        }
      } else {
        await client.query(
          `INSERT INTO marketsphere_runtime_state (id, payload, updated_at)
           VALUES ($1, $2::jsonb, NOW())
           ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
          ['primary', JSON.stringify(store.exportSnapshot())]
        );
      }
      await syncInventoryBalancesToPg(client);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }

    postgresConnected = true;
    console.log(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'info',
        message: 'PostgreSQL transactional persistence initialized successfully',
      })
    );
  } catch (err) {
    postgresConnected = false;
    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'error',
        message: 'PostgreSQL persistence init failed; running with in-memory store',
        error: (err as Error).message,
      })
    );
  }
}

export async function flushPostgresState(): Promise<void> {
  if (!isPostgresBackend() || !postgresConnected) return;
  try {
    const pool = getPostgresPool();
    await store.withLock(async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [9042001]);
        await syncInventoryBalancesToPg(client);
        await client.query(
          `INSERT INTO marketsphere_runtime_state (id, payload, updated_at)
           VALUES ($1, $2::jsonb, NOW())
           ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
          ['primary', JSON.stringify(store.exportSnapshot())]
        );
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'warn',
        message: 'Failed to flush state to PostgreSQL',
        error: (err as Error).message,
      })
    );
  }
}
