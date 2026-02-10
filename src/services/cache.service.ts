import { redis } from '../config/redis';
import { logger } from '../utils/logger';

/**
 * Cache service backed by Redis.
 *
 * PERFORMANCE:
 * - Reduces DB load for frequently accessed data
 * - Pattern-based invalidation for cache coherency
 * - Configurable TTLs per cache entry
 * - JSON serialization with type safety
 *
 * SECURITY:
 * - Never cache sensitive/PII data without encryption
 * - Short TTLs for permission-dependent data
 */

const DEFAULT_TTL = 300; // 5 minutes

class CacheService {
  /**
   * Get a cached value.
   */
  async get<T>(key: string): Promise<T | null> {
    try {
      const value = await redis.get(key);
      if (!value) return null;
      return JSON.parse(value) as T;
    } catch (error) {
      logger.warn('Cache get error', { key, error });
      return null;
    }
  }

  /**
   * Set a cached value with TTL.
   */
  async set(key: string, value: unknown, ttlSeconds: number = DEFAULT_TTL): Promise<void> {
    try {
      await redis.setex(key, ttlSeconds, JSON.stringify(value));
    } catch (error) {
      logger.warn('Cache set error', { key, error });
    }
  }

  /**
   * Delete a specific cache key.
   */
  async del(key: string): Promise<void> {
    try {
      await redis.del(key);
    } catch (error) {
      logger.warn('Cache del error', { key, error });
    }
  }

  /**
   * Invalidate all keys matching a pattern.
   * Uses SCAN for production safety (non-blocking vs KEYS).
   */
  async invalidatePattern(pattern: string): Promise<void> {
    try {
      let cursor = '0';
      do {
        const [nextCursor, keys] = await redis.scan(
          cursor,
          'MATCH',
          pattern,
          'COUNT',
          100
        );
        cursor = nextCursor;
        if (keys.length > 0) {
          await redis.del(...keys);
        }
      } while (cursor !== '0');
    } catch (error) {
      logger.warn('Cache invalidate pattern error', { pattern, error });
    }
  }

  /**
   * Get or set: check cache first, if miss then compute and cache.
   */
  async getOrSet<T>(
    key: string,
    fetchFn: () => Promise<T>,
    ttlSeconds: number = DEFAULT_TTL
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) return cached;

    const value = await fetchFn();
    await this.set(key, value, ttlSeconds);
    return value;
  }
}

export const cacheService = new CacheService();
