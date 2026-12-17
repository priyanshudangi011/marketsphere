import { createApp } from './app.js';
import { config } from './config/env.js';
import { flushPostgresState, initPostgresPersistence } from './db/postgresPersistence.js';
import { closePostgresPool } from './db/postgresPool.js';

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

async function shutdown(signal: string) {
  console.log(JSON.stringify({ timestamp: new Date().toISOString(), level: 'info', message: `Received ${signal}, shutting down gracefully` }));
  await flushPostgresState();
  server.close(async () => {
    await closePostgresPool();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
