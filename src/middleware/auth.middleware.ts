import { Request, Response, NextFunction } from 'express';
import { authService } from '../services/auth.service';
import { logger } from '../utils/logger';

/**
 * Authentication & Authorization Middleware.
 *
 * SECURITY:
 * - Validates JWT from Authorization header (Bearer scheme)
 * - Checks token blacklist (for logged-out tokens)
 * - Enforces role-based access control (RBAC)
 * - Never leaks auth failure details to client
 */

// Extend Express Request to include user info
declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: string;
        email: string;
        role: string;
      };
    }
  }
}

/**
 * Require a valid JWT access token.
 */
export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const token = authHeader.slice(7);

    // Check blacklist
    const isBlacklisted = await authService.isTokenBlacklisted(token);
    if (isBlacklisted) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const payload = authService.verifyAccessToken(token);
    req.user = {
      userId: payload.userId,
      email: payload.email,
      role: payload.role,
    };

    next();
  } catch (error) {
    // Generic error message — don't reveal whether token is expired, malformed, etc.
    logger.warn('Authentication failed', {
      ip: req.ip,
      path: req.path,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(401).json({ error: 'Authentication required' });
  }
}

/**
 * Role-based access control middleware factory.
 * Usage: requireRole('admin', 'manager')
 */
export function requireRole(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      logger.warn('Authorization failed: insufficient role', {
        userId: req.user.userId,
        role: req.user.role,
        requiredRoles: allowedRoles,
        path: req.path,
      });
      res.status(403).json({ error: 'Insufficient permissions' });
      return;
    }

    next();
  };
}

/**
 * Ensure the user can only access their own resources (or is admin).
 */
export function requireOwnerOrAdmin(userIdParam: string = 'userId') {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const resourceUserId = req.params[userIdParam];
    if (req.user.role === 'admin' || req.user.userId === resourceUserId) {
      next();
      return;
    }

    logger.warn('Authorization failed: not owner or admin', {
      userId: req.user.userId,
      resourceUserId,
      path: req.path,
    });
    res.status(403).json({ error: 'Insufficient permissions' });
  };
}
