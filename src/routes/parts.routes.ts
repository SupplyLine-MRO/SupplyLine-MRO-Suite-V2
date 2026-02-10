import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { validate, paginationSchema, uuidParamSchema } from '../middleware/validation';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { prisma } from '../config/database';
import { cacheService } from '../services/cache.service';
import { logger } from '../utils/logger';

const router = Router();

// All parts routes require authentication
router.use(requireAuth);

// --- Schemas ---
const createPartSchema = z.object({
  partNumber: z.string().min(1).max(50).trim(),
  name: z.string().min(1).max(200).trim(),
  description: z.string().max(2000).optional(),
  category: z.string().min(1).max(100).trim(),
  manufacturer: z.string().max(200).optional(),
  unitCost: z.coerce.number().min(0).max(99999999.99),
  quantityOnHand: z.coerce.number().int().min(0).default(0),
  reorderPoint: z.coerce.number().int().min(0).default(0),
  reorderQuantity: z.coerce.number().int().min(0).default(0),
  location: z.string().max(100).optional(),
});

const updatePartSchema = createPartSchema.partial();

const searchPartsSchema = paginationSchema.extend({
  search: z.string().max(200).optional(),
  category: z.string().max(100).optional(),
  lowStock: z.coerce.boolean().optional(),
});

// --- Routes ---

/**
 * GET /parts
 * List parts with pagination, search, and caching.
 */
router.get(
  '/',
  validate({ query: searchPartsSchema }),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { page, limit, sortBy, sortOrder, search, category, lowStock } = req.query as z.infer<typeof searchPartsSchema>;

      // Cache key based on query params
      const cacheKey = `parts:list:${JSON.stringify(req.query)}`;
      const cached = await cacheService.get(cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }

      const where: Record<string, unknown> = { isActive: true };

      if (search) {
        where.OR = [
          { name: { contains: search, mode: 'insensitive' } },
          { partNumber: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
        ];
      }

      if (category) {
        where.category = category;
      }

      if (lowStock) {
        where.quantityOnHand = { lte: prisma.part.fields.reorderPoint };
      }

      const [parts, total] = await Promise.all([
        prisma.part.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: sortBy ? { [sortBy]: sortOrder } : { updatedAt: 'desc' },
        }),
        prisma.part.count({ where }),
      ]);

      const result = {
        data: parts,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };

      // Cache for 60 seconds
      await cacheService.set(cacheKey, result, 60);

      res.json(result);
    } catch (error) {
      logger.error('Error listing parts', { error });
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

/**
 * GET /parts/:id
 */
router.get(
  '/:id',
  validate({ params: uuidParamSchema }),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;

      const cacheKey = `parts:${id}`;
      const cached = await cacheService.get(cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }

      const part = await prisma.part.findUnique({ where: { id } });
      if (!part || !part.isActive) {
        res.status(404).json({ error: 'Part not found' });
        return;
      }

      await cacheService.set(cacheKey, part, 300);
      res.json(part);
    } catch (error) {
      logger.error('Error getting part', { error });
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

/**
 * POST /parts
 * Create a new part. Requires manager or admin role.
 */
router.post(
  '/',
  requireRole('admin', 'manager'),
  validate({ body: createPartSchema }),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const part = await prisma.part.create({ data: req.body });

      // Invalidate list caches
      await cacheService.invalidatePattern('parts:list:*');

      logger.info('Part created', { partId: part.id, userId: req.user?.userId });
      res.status(201).json(part);
    } catch (error: unknown) {
      if (error && typeof error === 'object' && 'code' in error && (error as { code: string }).code === 'P2002') {
        res.status(409).json({ error: 'Part number already exists' });
        return;
      }
      logger.error('Error creating part', { error });
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

/**
 * PATCH /parts/:id
 * Update a part. Requires manager or admin role.
 */
router.patch(
  '/:id',
  requireRole('admin', 'manager'),
  validate({ params: uuidParamSchema, body: updatePartSchema }),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;

      const part = await prisma.part.update({
        where: { id },
        data: req.body,
      });

      // Invalidate caches
      await Promise.all([
        cacheService.del(`parts:${id}`),
        cacheService.invalidatePattern('parts:list:*'),
      ]);

      logger.info('Part updated', { partId: id, userId: req.user?.userId });
      res.json(part);
    } catch (error: unknown) {
      if (error && typeof error === 'object' && 'code' in error && (error as { code: string }).code === 'P2025') {
        res.status(404).json({ error: 'Part not found' });
        return;
      }
      logger.error('Error updating part', { error });
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

/**
 * DELETE /parts/:id
 * Soft-delete a part. Requires admin role.
 */
router.delete(
  '/:id',
  requireRole('admin'),
  validate({ params: uuidParamSchema }),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;

      await prisma.part.update({
        where: { id },
        data: { isActive: false },
      });

      await Promise.all([
        cacheService.del(`parts:${id}`),
        cacheService.invalidatePattern('parts:list:*'),
      ]);

      logger.info('Part deleted (soft)', { partId: id, userId: req.user?.userId });
      res.status(204).send();
    } catch (error: unknown) {
      if (error && typeof error === 'object' && 'code' in error && (error as { code: string }).code === 'P2025') {
        res.status(404).json({ error: 'Part not found' });
        return;
      }
      logger.error('Error deleting part', { error });
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

export { router as partsRouter };
