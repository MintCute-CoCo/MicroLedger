import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody as validate } from '../../middleware/validate.js';
import {
  createCustomerController,
  listCustomersController,
  parseCustomerId,
  updateCustomerController,
} from './controller.js';
import { customerCreateSchema, customerUpdateSchema } from './schema.js';

/**
 * Customers Module Express Router
 *
 * Purpose:
 * Configures HTTP endpoints for customer profile management:
 * - Listing customers with search and pagination (authenticated users)
 * - Creating new customers with duplicate phone detection (authenticated users)
 * - Updating existing customer profiles (authenticated users)
 */
const router = Router();

// Require user authentication for all customer endpoints
router.use(authenticate);

// Route: GET / - Retrieve paginated and searchable list of customers
router.get(
  '/',
  listCustomersController
);

// Route: POST / - Create a new customer profile
router.post(
  '/',
  validate(customerCreateSchema),
  createCustomerController
);

// Route: PATCH /:id - Update an existing customer profile
router.patch(
  '/:id',
  parseCustomerId,
  validate(customerUpdateSchema),
  updateCustomerController
);

export default router;
