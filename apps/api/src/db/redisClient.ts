import { Redis } from 'ioredis';

let redisClient: Redis | null = null;

export function getRedisClient(): Redis | null {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return null;

  if (!redisClient) {
    redisClient = new Redis(redisUrl, {
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      lazyConnect: true,
    });
    redisClient.on('error', (err: Error) => {
      console.warn(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          level: 'warn',
          message: 'Redis client warning',
          error: err.message,
        })
      );
    });
  }
  return redisClient;
}

export async function checkRedisHealth(): Promise<'ok' | 'degraded' | 'disabled'> {
  const client = getRedisClient();
  if (!client) return 'disabled';
  try {
    const res = await Promise.race([
      client.ping(),
      new Promise<string>((_, reject) => setTimeout(() => reject(new Error('Redis ping timeout')), 1500)),
    ]);
    return res === 'PONG' ? 'ok' : 'degraded';
  } catch {
    return 'degraded';
  }
}

export async function acquireRedisLock(key: string, token: string, ttlMs: number): Promise<boolean> {
  const client = getRedisClient();
  if (!client) return true;
  try {
    const res = await client.set(key, token, 'PX', ttlMs, 'NX');
    return res === 'OK';
  } catch {
    return true;
  }
}

export async function releaseRedisLock(key: string, token: string): Promise<void> {
  const client = getRedisClient();
  if (!client) return;
  try {
    const current = await client.get(key);
    if (current === token) {
      await client.del(key);
    }
  } catch {
    // Ignore lock cleanup failure; TTL bounds lock lifetime
  }
}

export async function closeRedisClient(): Promise<void> {
  if (redisClient) {
    await redisClient.quit().catch(() => undefined);
    redisClient = null;
  }
}
