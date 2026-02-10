import { PrismaClient } from '@prisma/client';
import { env } from './env';

/**
 * Prisma client with connection pooling and query logging.
 *
 * SECURITY: Connection string comes from validated env vars.
 * PERFORMANCE: Uses connection pooling via Prisma's built-in pool.
 * Set connection_limit in DATABASE_URL for production tuning.
 * Example: postgresql://user:pass@host:5432/db?connection_limit=20&pool_timeout=10
 */
const prisma = new PrismaClient({
  log: env.NODE_ENV === 'development'
    ? ['query', 'info', 'warn', 'error']
    : ['error'],
  datasources: {
    db: {
      url: env.DATABASE_URL,
    },
  },
});

// Graceful shutdown
process.on('beforeExit', async () => {
  await prisma.$disconnect();
});

export { prisma };
