import Redis from 'ioredis';
import { env } from './env';
import { logger } from '../utils/logger';

/**
 * Redis client configuration.
 *
 * SECURITY: Password from env, TLS in production.
 * PERFORMANCE: Connection pooling, retry strategy, keepalive.
 */
export function createRedisClient(): Redis {
  const client = new Redis(env.REDIS_URL, {
    password: env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: 3,
    retryStrategy(times: number) {
      const delay = Math.min(times * 200, 5000);
      return delay;
    },
    enableReadyCheck: true,
    keepAlive: 30000,
    connectTimeout: 10000,
    // TLS for production
    ...(env.NODE_ENV === 'production' && {
      tls: { rejectUnauthorized: true },
    }),
  });

  client.on('error', (err) => {
    logger.error('Redis connection error', { error: err.message });
  });

  client.on('connect', () => {
    logger.info('Redis connected');
  });

  return client;
}

export const redis = createRedisClient();
