import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import {
  getReturnController,
  listReturnsController,
  parseReturnId,
} from './controller.js';

const router = Router();

/**
 * All return endpoints require an authenticated user session (Admin or Staff).
 * Marking items `damaged` on creation is restricted strictly to Admin inside the service layer.
 */
router.use(authenticate);

/**
 * Route: GET /api/v1/returns
 * Retrieves paginated history of partial returns and refunds.
 */
router.get('/', listReturnsController);

/**
 * Route: GET /api/v1/returns/:id
 * Retrieves full return details, items, and serial numbers for a single return receipt.
 */
router.get('/:id', parseReturnId, getReturnController);

export default router;
