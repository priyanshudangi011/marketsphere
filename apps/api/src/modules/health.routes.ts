import { Router } from 'express';
import { config } from '../config/env.js';
import { isPostgresConnected } from '../db/postgresPersistence.js';
import { checkRedisHealth } from '../db/redisClient.js';
import { store } from '../db/store.js';
import { isAiEnabled } from '../integrations/aiService.js';
import { checkFastApiHealth } from '../integrations/fastApiClient.js';
import { metrics } from '../middleware/requestContext.js';

export const healthRouter = Router();

healthRouter.get('/health', (req, res) => {
  res.json({
    success: true,
    requestId: req.requestId,
    data: {
      status: 'ok',
      service: 'marketsphere-api',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
});

healthRouter.get('/ready', async (req, res) => {
  const [fastApiStatus, redisStatus] = await Promise.all([checkFastApiHealth(), checkRedisHealth()]);
  res.json({
    success: true,
    requestId: req.requestId,
    data: {
      ready: true,
      backend: config.dataBackend,
      postgresConnected: isPostgresConnected(),
      redisStatus,
      fastApiStatus,
      aiEnabled: isAiEnabled(),
      productsCount: store.products.size,
      activeOrders: store.orders.size,
    },
  });
});

healthRouter.get('/metrics', (req, res) => {
  res.json({
    success: true,
    requestId: req.requestId,
    data: {
      ...metrics,
      aiLogsCount: store.aiRequestLogs.length,
      activeReservations: Array.from(store.stockReservations.values()).filter((r) => r.status === 'active').length,
    },
  });
});
