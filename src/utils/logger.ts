import winston from 'winston';

/**
 * Structured logger with security-aware formatting.
 *
 * SECURITY:
 * - Never log sensitive data (passwords, tokens, keys, PII)
 * - Structured JSON format for SIEM integration
 * - Log rotation and size limits to prevent disk exhaustion
 */
const sensitiveFields = [
  'password', 'token', 'secret', 'authorization',
  'cookie', 'key', 'creditCard', 'ssn', 'apiKey',
];

function redactSensitiveData(info: winston.Logform.TransformableInfo): winston.Logform.TransformableInfo {
  const sanitized = { ...info };
  for (const field of sensitiveFields) {
    if (field in sanitized) {
      (sanitized as Record<string, unknown>)[field] = '[REDACTED]';
    }
  }
  return sanitized;
}

const redactFormat = winston.format((info) => redactSensitiveData(info));

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    redactFormat(),
    winston.format.timestamp({ format: 'ISO' }),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'supplyline-mro-v2' },
  transports: [
    new winston.transports.Console({
      format: process.env.NODE_ENV === 'development'
        ? winston.format.combine(winston.format.colorize(), winston.format.simple())
        : winston.format.json(),
    }),
    new winston.transports.File({
      filename: process.env.LOG_FILE || 'logs/app.log',
      maxsize: 10 * 1024 * 1024, // 10MB
      maxFiles: 5,
      tailable: true,
    }),
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
      maxsize: 10 * 1024 * 1024,
      maxFiles: 10,
    }),
  ],
});
