import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/authenticate.js';
import { validateBody as validate } from '../../middleware/validate.js';
import {
  adjustmentController,
  listInventoryController,
  listMovementsController,
  stockInController,
} from './controller.js';
import { adjustmentSchema, stockInSchema } from './schema.js';

const router = Router();

/**
 * All inventory routes require an active authenticated user session.
 */
router.use(authenticate);

/**
 * Route: GET /api/v1/inventory
 * Retrieves current stock levels, low-stock flags, and valuation data (Admin only).
 */
router.get('/', listInventoryController);

/**
 * Route: GET /api/v1/inventory/movements
 * Retrieves paginated audit ledger movements across all catalog products.
 */
router.get('/movements', listMovementsController);

/**
 * Route: POST /api/v1/inventory/stock-in
 * Receives incoming stock shipments into warehouse inventory.
 */
router.post('/stock-in', validate(stockInSchema), stockInController);

/**
 * Route: POST /api/v1/inventory/adjustments
 * Reconciles stock discrepancies manually (restricted to Admin role).
 */
router.post(
  '/adjustments',
  requireRole('admin'),
  validate(adjustmentSchema),
  adjustmentController
);

export default router;
