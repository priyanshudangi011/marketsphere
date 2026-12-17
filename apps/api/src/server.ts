import { createApp } from './app.js';
import { config } from './config/env.js';
import { runDurableTx } from './db/pgTransactions.js';
import { initPostgresPersistence } from './db/postgresPersistence.js';
import { closePostgresPool } from './db/postgresPool.js';
import { closeRedisClient } from './db/redisClient.js';
import { executeWithRetryAndDlq, runReservationExpiryJob } from './worker.js';

await initPostgresPersistence();

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'info',
      message: `MarketSphere API listening on port ${config.port}`,
      backend: config.dataBackend,
      aiEnabled: config.ai.enabled,
    })
  );
});

setTimeout(() => {
  void runDurableTx(() => undefined).catch(() => undefined);
}, 12_000).unref();

const expiryTimer = setInterval(() => {
  const tickKey = `expiry-tick-${Math.floor(Date.now() / 60_000)}`;
  void executeWithRetryAndDlq('reservation_expiry', tickKey, () => runReservationExpiryJob(tickKey));
}, 30_000);
expiryTimer.unref();

async function shutdown(signal: string) {
  console.log(JSON.stringify({ timestamp: new Date().toISOString(), level: 'info', message: `Received ${signal}, shutting down gracefully` }));
  clearInterval(expiryTimer);
  server.close(async () => {
    await closePostgresPool();
    await closeRedisClient();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
