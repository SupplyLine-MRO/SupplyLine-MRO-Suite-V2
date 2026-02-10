import { prisma } from '../config/database';
import { logger } from '../utils/logger';

/**
 * Audit logging service for compliance and security tracking.
 *
 * SECURITY:
 * - Records all data mutations (create, update, delete)
 * - Captures authentication events (login, logout, failed attempts)
 * - Stores IP and user agent for forensics
 * - Immutable log entries (no update/delete operations)
 */

interface AuditEntry {
  userId: string;
  action: string;
  resource: string;
  resourceId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

class AuditService {
  /**
   * Record an audit log entry.
   * Fire-and-forget — never block the request for audit logging.
   */
  async log(entry: AuditEntry): Promise<void> {
    try {
      await prisma.auditLog.create({
        data: {
          userId: entry.userId,
          action: entry.action,
          resource: entry.resource,
          resourceId: entry.resourceId,
          details: entry.details ? JSON.stringify(entry.details) : null,
          ipAddress: entry.ipAddress,
          userAgent: entry.userAgent,
        },
      });
    } catch (error) {
      // Log the failure but don't throw — audit should never break the request
      logger.error('Failed to write audit log', { entry, error });
    }
  }
}

export const auditService = new AuditService();
