import crypto from 'node:crypto';
import { Router } from 'express';
import { loginSchema, registerSchema } from '@marketsphere/shared';
import { config } from '../config/env.js';
import { runDurableTx } from '../db/pgTransactions.js';
import { store } from '../db/store.js';
import { authenticate } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { hashPassword, sha256, signJwt, verifyJwt, verifyPassword } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';

export const authRouter = Router();
const authLimiter = createRateLimiter('auth', 20, 60_000);

function issueTokenPair(userId: string) {
  const user = store.users.get(userId);
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
  const seller = Array.from(store.sellers.values()).find((s) => s.ownerUserId === user.id);

  const accessToken = signJwt(
    { sub: user.id, email: user.email, role: user.role, sellerId: seller?.id },
    config.jwtAccessSecret,
    config.jwtAccessTtlSeconds
  );
  const refreshToken = signJwt(
    { sub: user.id, email: user.email, role: user.role, sellerId: seller?.id },
    config.jwtRefreshSecret,
    config.jwtRefreshTtlSeconds
  );

  const tokenHash = sha256(refreshToken);
  store.refreshTokens.set(tokenHash, {
    id: crypto.randomUUID(),
    userId: user.id,
    tokenHash,
    expiresAt: new Date(Date.now() + config.jwtRefreshTtlSeconds * 1000).toISOString(),
  });

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      sellerId: seller?.id,
    },
  };
}

authRouter.post('/register', authLimiter, async (req, res, next) => {
  try {
    const body = registerSchema.parse(req.body);
    const data = await runDurableTx(() => {
      const exists = Array.from(store.users.values()).some(
        (u) => u.email.toLowerCase() === body.email.toLowerCase()
      );
      if (exists) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
      }

      const id = `usr-${crypto.randomUUID().slice(0, 8)}`;
      store.users.set(id, {
        id,
        email: body.email.toLowerCase(),
        passwordHash: hashPassword(body.password),
        fullName: body.fullName,
        role: body.role,
        isActive: true,
        createdAt: new Date().toISOString(),
      });
      return issueTokenPair(id);
    });

    res.status(201).json({
      success: true,
      requestId: req.requestId,
      data,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', authLimiter, async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const data = await runDurableTx(() => {
      const user = Array.from(store.users.values()).find(
        (u) => u.email.toLowerCase() === body.email.toLowerCase()
      );
      if (!user || !verifyPassword(body.password, user.passwordHash)) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
      }
      if (!user.isActive) {
        throw new AppError(403, 'ACCOUNT_DISABLED', 'User account is disabled.');
      }
      return issueTokenPair(user.id);
    });

    res.json({
      success: true,
      requestId: req.requestId,
      data,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const refreshToken = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : '';
    if (!refreshToken) {
      throw new AppError(400, 'MISSING_REFRESH_TOKEN', 'refreshToken is required.');
    }

    const data = await runDurableTx(() => {
      const payload = verifyJwt(refreshToken, config.jwtRefreshSecret);
      const tokenHash = sha256(refreshToken);
      const stored = store.refreshTokens.get(tokenHash);
      if (!payload || !stored || stored.revokedAt) {
        throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or revoked.');
      }

      stored.revokedAt = new Date().toISOString();
      return issueTokenPair(payload.sub);
    });

    res.json({
      success: true,
      requestId: req.requestId,
      data,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    const refreshToken = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : '';
    if (refreshToken) {
      await runDurableTx(() => {
        const stored = store.refreshTokens.get(sha256(refreshToken));
        if (stored) stored.revokedAt = new Date().toISOString();
      });
    }
    res.json({ success: true, requestId: req.requestId, data: { loggedOut: true } });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', authenticate, (req, res) => {
  const user = store.users.get(req.user!.sub)!;
  const seller = Array.from(store.sellers.values()).find((s) => s.ownerUserId === user.id);
  res.json({
    success: true,
    requestId: req.requestId,
    data: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      sellerId: seller?.id,
      sellerStatus: seller?.status,
    },
  });
});
