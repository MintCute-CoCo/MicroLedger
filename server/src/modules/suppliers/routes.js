import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/authenticate.js';
import { validateBody } from '../../middleware/validate.js';
import {
  createSupplierController,
  listSuppliersController,
  updateSupplierController,
} from './controller.js';
import { supplierCreateSchema, supplierUpdateSchema } from './schema.js';

const router = Router();

/**
 * Validates supplier request payloads using the shared validation middleware.
 *
 * @param {import('zod').ZodSchema} schema - Zod schema to enforce on req.body.
 * @returns {import('express').RequestHandler} Express request handler middleware.
 */
function validate(schema) {
  return validateBody(schema, 'Check the supplier fields.');
}

/**
 * All supplier endpoints require an active authenticated user session.
 */
router.use(authenticate);

/**
 * Route: GET /api/v1/suppliers
 * Retrieves a list of suppliers (available to both Staff and Admin).
 */
router.get('/', listSuppliersController);

/**
 * Route: POST /api/v1/suppliers
 * Creates a new supplier catalog record (Admin only).
 */
router.post(
  '/',
  requireRole('admin'),
  validate(supplierCreateSchema),
  createSupplierController
);

/**
 * Route: PATCH /api/v1/suppliers/:id
 * Updates an existing supplier record (Admin only).
 */
router.patch(
  '/:id',
  requireRole('admin'),
  validate(supplierUpdateSchema),
  updateSupplierController
);

export default router;
