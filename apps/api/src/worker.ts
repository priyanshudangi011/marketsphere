import crypto from 'node:crypto';
import { config } from './config/env.js';
import { store } from './db/store.js';

export interface FailedJobRecord {
  id: string;
  jobName: string;
  idempotencyKey: string;
  attempts: number;
  error: string;
  failedAt: string;
}

export const deadLetterQueue: FailedJobRecord[] = [];

export async function runReservationExpiryJob(idempotencyKey: string): Promise<number> {
  return store.withLock(() => {
    const nowIso = new Date().toISOString();
    let released = 0;

    for (const resv of store.stockReservations.values()) {
      if (resv.status === 'active' && resv.expiresAt <= nowIso) {
        const bal = store.inventoryBalances.get(`${resv.skuId}:${resv.warehouseId}`);
        if (bal && bal.reserved >= resv.quantity) {
          bal.reserved -= resv.quantity;
          bal.version += 1;
          bal.updatedAt = nowIso;
        }
        resv.status = 'expired';
        store.stockLedger.push({
          id: crypto.randomUUID(),
          skuId: resv.skuId,
          warehouseId: resv.warehouseId,
          delta: resv.quantity,
          movementType: 'release',
          referenceType: 'worker_reservation_expiry',
          referenceId: resv.id,
          idempotencyKey: `${idempotencyKey}:${resv.id}`,
          createdAt: nowIso,
        });
        released += 1;
      }
    }
    return released;
  });
}

export async function executeWithRetryAndDlq(
  jobName: string,
  idempotencyKey: string,
  fn: () => Promise<unknown>,
  maxAttempts = 3
): Promise<boolean> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await fn();
      return true;
    } catch (err) {
      if (attempt === maxAttempts) {
        deadLetterQueue.push({
          id: crypto.randomUUID(),
          jobName,
          idempotencyKey,
          attempts: attempt,
          error: (err as Error).message,
          failedAt: new Date().toISOString(),
        });
        return false;
      }
      await new Promise((r) => setTimeout(r, 50 * attempt));
    }
  }
  return false;
}

if (process.argv[1]?.endsWith('worker.js') || process.argv[1]?.endsWith('worker.ts')) {
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'info',
      message: 'MarketSphere background worker started',
      backend: config.dataBackend,
    })
  );

  const timer = setInterval(() => {
    const tickKey = `expiry-tick-${Math.floor(Date.now() / 60_000)}`;
    void executeWithRetryAndDlq('reservation_expiry', tickKey, () =>
      runReservationExpiryJob(tickKey)
    );
  }, 30_000);

  const stop = () => {
    clearInterval(timer);
    process.exit(0);
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
