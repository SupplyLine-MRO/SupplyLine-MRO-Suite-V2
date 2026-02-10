import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { validate, passwordSchema, emailSchema } from '../middleware/validation';
import { authRateLimiter } from '../middleware/security';
import { requireAuth } from '../middleware/auth.middleware';
import { authService } from '../services/auth.service';
import { prisma } from '../config/database';
import { logger } from '../utils/logger';

const router = Router();

// --- Schemas ---
const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  firstName: z.string().min(1).max(100).trim(),
  lastName: z.string().min(1).max(100).trim(),
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

// --- Routes ---

/**
 * POST /auth/register
 * Rate-limited, validates input, hashes password with bcrypt.
 */
router.post(
  '/register',
  authRateLimiter,
  validate({ body: registerSchema }),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { email, password, firstName, lastName } = req.body;

      // Check for existing user
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        // Don't reveal whether email exists — use generic message
        res.status(409).json({ error: 'Registration failed. Please try again.' });
        return;
      }

      const passwordHash = await authService.hashPassword(password);

      const user = await prisma.user.create({
        data: {
          email,
          passwordHash,
          firstName,
          lastName,
        },
        select: { id: true, email: true, firstName: true, lastName: true, role: true },
      });

      logger.info('User registered', { userId: user.id });
      res.status(201).json({ user });
    } catch (error) {
      logger.error('Registration error', { error });
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

/**
 * POST /auth/login
 * Rate-limited, checks lockout, validates credentials, issues token pair.
 */
router.post(
  '/login',
  authRateLimiter,
  validate({ body: loginSchema }),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { email, password } = req.body;

      // Check lockout
      const locked = await authService.isAccountLocked(email);
      if (locked) {
        res.status(429).json({ error: 'Account temporarily locked. Try again later.' });
        return;
      }

      const user = await prisma.user.findUnique({ where: { email } });
      if (!user || !user.isActive) {
        await authService.trackFailedLogin(email);
        // Generic message — don't reveal if user exists
        res.status(401).json({ error: 'Invalid credentials' });
        return;
      }

      const passwordValid = await authService.verifyPassword(password, user.passwordHash);
      if (!passwordValid) {
        const result = await authService.trackFailedLogin(email);
        if (result.locked) {
          res.status(429).json({ error: 'Account temporarily locked. Try again later.' });
          return;
        }
        res.status(401).json({ error: 'Invalid credentials' });
        return;
      }

      // Successful login
      await authService.clearLoginAttempts(email);

      const tokenPair = authService.generateTokenPair(user.id, user.email, user.role);
      await authService.storeRefreshToken(user.id, tokenPair.refreshToken);

      // Update last login
      await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });

      logger.info('User logged in', { userId: user.id });
      res.json({
        accessToken: tokenPair.accessToken,
        refreshToken: tokenPair.refreshToken,
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
        },
      });
    } catch (error) {
      logger.error('Login error', { error });
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

/**
 * POST /auth/refresh
 * Rotate refresh token, issue new token pair.
 */
router.post(
  '/refresh',
  authRateLimiter,
  validate({ body: refreshSchema }),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { refreshToken } = req.body;
      const result = await authService.rotateRefreshToken(refreshToken);

      if (!result) {
        res.status(401).json({ error: 'Invalid refresh token' });
        return;
      }

      res.json({
        accessToken: result.tokenPair.accessToken,
        refreshToken: result.tokenPair.refreshToken,
      });
    } catch (error) {
      logger.error('Token refresh error', { error });
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

/**
 * POST /auth/logout
 * Blacklist the current access token.
 */
router.post(
  '/logout',
  requireAuth,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const token = req.headers.authorization?.slice(7);
      if (token) {
        // Blacklist for remaining TTL (max 15 min for access tokens)
        await authService.blacklistToken(token, 900);
      }

      logger.info('User logged out', { userId: req.user?.userId });
      res.json({ message: 'Logged out successfully' });
    } catch (error) {
      logger.error('Logout error', { error });
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

export { router as authRouter };
