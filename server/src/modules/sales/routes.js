import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/authenticate.js';
import { validateBody as validate } from '../../middleware/validate.js';
import {
  completeSaleController,
  getSaleController,
  listSalesController,
  listSalesFilterUsersController,
  parseSaleId,
  voidSaleController,
} from './controller.js';
import {
  createReturnController,
  listSaleReturnsController,
  validateCreateReturn,
} from '../returns/controller.js';
import { saleCreateSchema, voidSaleSchema } from './schema.js';

const router = Router();

/**
 * All sales endpoints require an active authenticated user session.
 */
router.use(authenticate);

/**
 * Route: GET /api/v1/sales
 * Retrieves a paginated list of sales history matching query filters.
 */
router.get('/', listSalesController);

/**
 * Route: GET /api/v1/sales/filter-users
 * Retrieves distinct staff users who have processed sales for UI filter dropdowns.
 */
router.get('/filter-users', listSalesFilterUsersController);

/**
 * Route: POST /api/v1/sales
 * Completes a POS sale transaction atomically.
 */
router.post('/', validate(saleCreateSchema), completeSaleController);

/**
 * Route: POST /api/v1/sales/:id/void
 * Voids an existing sale, restores stock, and reverses warranties (Admin only).
 */
router.post(
  '/:id/void',
  requireRole('admin'),
  parseSaleId,
  validate(voidSaleSchema),
  voidSaleController
);

/**
 * Route: POST /api/v1/sales/:id/returns
 * Records a counter partial return & offline manual refund (Admin & Staff; damaged restricted to Admin).
 */
router.post(
  '/:id/returns',
  parseSaleId,
  validateCreateReturn,
  createReturnController
);

/**
 * Route: GET /api/v1/sales/:id/returns
 * Lists all partial returns processed against this sale.
 */
router.get('/:id/returns', parseSaleId, listSaleReturnsController);

/**
 * Route: GET /api/v1/sales/:id
 * Retrieves full details and line items for a specific sale.
 */
router.get('/:id', parseSaleId, getSaleController);

export default router;
