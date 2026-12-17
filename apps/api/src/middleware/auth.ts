import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '@marketsphere/shared';
import { config } from '../config/env.js';
import { store } from '../db/store.js';
import { verifyJwt, type JwtPayload } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

export function extractBearer(req: Request): string | null {
  const header = req.header('authorization');
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token;
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is required.'));
  }

  const payload = verifyJwt(token, config.jwtAccessSecret);
  if (!payload) {
    return next(new AppError(401, 'INVALID_TOKEN', 'Authentication token is invalid or expired.'));
  }

  const user = store.users.get(payload.sub);
  if (!user || !user.isActive) {
    return next(new AppError(401, 'ACCOUNT_INACTIVE', 'User account is inactive or missing.'));
  }

  req.user = payload;
  next();
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (token) {
    const payload = verifyJwt(token, config.jwtAccessSecret);
    if (payload) req.user = payload;
  }
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(403, 'FORBIDDEN', `Role '${req.user.role}' is not permitted for this operation.`)
      );
    }
    next();
  };
}
