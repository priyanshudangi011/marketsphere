import { config } from '../config/env.js';
import { getPostgresPool } from './postgresPool.js';
import { store } from './store.js';

let postgresConnected = false;
let persistTimer: NodeJS.Timeout | null = null;
let persisting = false;

export function isPostgresConnected(): boolean {
  return postgresConnected;
}

/**
 * Initializes PostgreSQL state persistence when DATA_BACKEND=postgres.
 * Restores persisted store state if present, or writes the initial seeded snapshot.
 */
export async function initPostgresPersistence(): Promise<void> {
  if (config.dataBackend !== 'postgres') return;

  try {
    const pool = getPostgresPool();
    await pool.query(`
      CREATE TABLE IF NOT EXISTS marketsphere_runtime_state (
        id TEXT PRIMARY KEY,
        payload JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const existing = await pool.query<{ payload: Record<string, unknown> }>(
      'SELECT payload FROM marketsphere_runtime_state WHERE id = $1',
      ['primary']
    );

    if (existing.rows.length > 0 && existing.rows[0]?.payload) {
      store.importSnapshot(existing.rows[0].payload);
    } else {
      await pool.query(
        `INSERT INTO marketsphere_runtime_state (id, payload, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        ['primary', JSON.stringify(store.exportSnapshot())]
      );
    }

    postgresConnected = true;
    console.log(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'info',
        message: 'PostgreSQL persistence initialized successfully',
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
  if (config.dataBackend !== 'postgres' || !postgresConnected || persisting) return;
  persisting = true;
  try {
    const pool = getPostgresPool();
    const snapshot = await store.withLock(() => JSON.stringify(store.exportSnapshot()));
    await pool.query(
      `INSERT INTO marketsphere_runtime_state (id, payload, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
      ['primary', snapshot]
    );
  } catch (err) {
    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'warn',
        message: 'Failed to flush state to PostgreSQL',
        error: (err as Error).message,
      })
    );
  } finally {
    persisting = false;
  }
}

export function schedulePostgresPersist(): void {
  if (config.dataBackend !== 'postgres' || !postgresConnected) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void flushPostgresState();
  }, 150);
  persistTimer.unref();
}
