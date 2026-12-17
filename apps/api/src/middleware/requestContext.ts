import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      startTimeMs: number;
    }
  }
}

export const metrics = {
  totalRequests: 0,
  errorRequests: 0,
  aiRequests: 0,
  aiFallbacks: 0,
  aiBlockedSecurity: 0,
  aiTotalCostUsd: 0,
};

export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.header('x-request-id') ?? req.header('x-correlation-id');
  const requestId = incomingId && incomingId.length <= 128 ? incomingId : crypto.randomUUID();
  req.requestId = requestId;
  req.startTimeMs = Date.now();
  res.setHeader('x-request-id', requestId);

  metrics.totalRequests += 1;

  res.on('finish', () => {
    const durationMs = Date.now() - req.startTimeMs;
    if (res.statusCode >= 500) metrics.errorRequests += 1;

    if (process.env.NODE_ENV !== 'test') {
      const logEntry = {
        timestamp: new Date().toISOString(),
        level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
        requestId,
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs,
      };
      console.log(JSON.stringify(logEntry));
    }
  });

  next();
}
