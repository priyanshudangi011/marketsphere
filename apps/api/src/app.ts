import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { config } from './config/env.js';
import { schedulePostgresPersist } from './db/postgresPersistence.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestContext } from './middleware/requestContext.js';
import { aiRouter } from './modules/ai.routes.js';
import { authRouter } from './modules/auth.routes.js';
import { cartCheckoutRouter } from './modules/cartCheckout.routes.js';
import { catalogRouter } from './modules/catalog.routes.js';
import { healthRouter } from './modules/health.routes.js';
import { inventoryRouter } from './modules/inventory.routes.js';
import { ordersRouter } from './modules/orders.routes.js';
import { sellersRouter } from './modules/sellers.routes.js';
import { webhooksRouter } from './modules/webhooks.routes.js';
import { AppError } from './utils/errors.js';

export function createApp() {
  const app = express();

  const allowedOrigins = config.corsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: allowedOrigins.length <= 1 ? (allowedOrigins[0] ?? true) : allowedOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(requestContext);
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      res.on('finish', () => {
        if (res.statusCode < 400) {
          schedulePostgresPersist();
        }
      });
    }
    next();
  });

  // Root-level health probes for Docker/Kubernetes/load balancers
  app.use('/', healthRouter);

  const apiV1 = express.Router();
  apiV1.use('/', healthRouter);
  apiV1.use('/auth', authRouter);
  apiV1.use('/', catalogRouter);
  apiV1.use('/sellers', sellersRouter);
  apiV1.use('/', inventoryRouter);
  apiV1.use('/', cartCheckoutRouter);
  apiV1.use('/', ordersRouter);
  apiV1.use('/', webhooksRouter);
  apiV1.use('/', aiRouter);

  app.use('/api/v1', apiV1);

  app.use((req, _res, next) => {
    next(new AppError(404, 'ROUTE_NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found.`));
  });

  app.use(errorHandler);
  return app;
}
