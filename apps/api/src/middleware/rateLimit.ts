import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/errors.js';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export function createRateLimiter(name: string, maxRequests: number, windowMs: number) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (process.env.DISABLE_RATE_LIMIT === 'true') {
      return next();
    }
    const actor = req.user?.sub ?? req.ip ?? 'anonymous';
    const key = `${name}:${actor}`;
    const now = Date.now();
    const bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (bucket.count >= maxRequests) {
      return next(
        new AppError(429, 'RATE_LIMITED', 'Too many requests. Please retry after a brief pause.')
      );
    }

    bucket.count += 1;
    next();
  };
}

export function clearRateLimits(): void {
  buckets.clear();
}
