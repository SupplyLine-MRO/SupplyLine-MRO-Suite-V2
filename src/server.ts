import express from 'express';
import path from 'path';
import { env } from './config/env';
import { logger } from './utils/logger';
import {
  helmetMiddleware,
  staticPageHelmetMiddleware,
  corsMiddleware,
  apiRateLimiter,
  hppMiddleware,
  compressionMiddleware,
  requestIdMiddleware,
  requestLoggerMiddleware,
  sanitizeInputMiddleware,
} from './middleware/security';
import { authRouter } from './routes/auth.routes';
import { partsRouter } from './routes/parts.routes';

const app = express();

// --- Global Security Middleware (order matters) ---
app.set('trust proxy', 1); // Trust first proxy (for rate limiter IP detection)
app.use(requestIdMiddleware);
app.use(requestLoggerMiddleware);
app.use(helmetMiddleware);
app.use(corsMiddleware);
app.use(compressionMiddleware);
app.use(hppMiddleware);
app.use(express.json({ limit: '1mb' })); // Limit payload size
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(sanitizeInputMiddleware);
app.use(apiRateLimiter);

// --- Health Check (unauthenticated) ---
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// --- API Routes ---
const apiPrefix = env.API_PREFIX;
app.use(`${apiPrefix}/auth`, authRouter);
app.use(`${apiPrefix}/parts`, partsRouter);

// --- Static Login Page ---
// The login prototype ships as HTML/JSX that relies on CDN-hosted React +
// in-browser Babel, so it needs a relaxed CSP vs. the API defaults.
const publicDir = path.resolve(__dirname, '..', 'public');
app.use(
  '/login',
  staticPageHelmetMiddleware,
  express.static(publicDir, { index: 'Login.html', extensions: ['html'] }),
);
app.get('/login', staticPageHelmetMiddleware, (_req, res) => {
  res.sendFile(path.join(publicDir, 'Login.html'));
});

// --- 404 Handler ---
app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// --- Global Error Handler ---
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error', { error: err.message, stack: err.stack });

  // Never expose error details in production
  res.status(500).json({
    error: env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message,
  });
});

// --- Server Start ---
const server = app.listen(env.PORT, () => {
  logger.info(`SupplyLine MRO Suite V2 running on port ${env.PORT}`, {
    env: env.NODE_ENV,
    prefix: env.API_PREFIX,
  });
});

// --- Graceful Shutdown ---
const signals: NodeJS.Signals[] = ['SIGTERM', 'SIGINT'];
for (const signal of signals) {
  process.on(signal, () => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    server.close(() => {
      logger.info('Server closed');
      process.exit(0);
    });

    // Force close after 30 seconds
    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 30000);
  });
}

// --- Unhandled Rejection/Exception ---
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled rejection', { reason });
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception', { error: error.message, stack: error.stack });
  process.exit(1);
});

export { app };
