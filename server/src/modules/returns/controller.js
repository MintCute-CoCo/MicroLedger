import { HttpError } from '../../utils/http-error.js';
import { createReturnSchema, returnListQuerySchema } from './schema.js';
import {
  createPartialReturn,
  getReturn,
  listReturns,
  listSaleReturns,
} from './service.js';

/**
 * Validates request query parameters against `returnListQuerySchema`.
 *
 * @param {Object} query - Express request query object.
 * @returns {Object} Validated filter object.
 * @throws {HttpError} 422 VALIDATION_FAILED if filters fail Zod checks.
 */
function parseListQuery(query) {
  const result = returnListQuerySchema.safeParse(query);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    throw new HttpError(
      422,
      'VALIDATION_FAILED',
      'Check the submitted filters.',
      issues
    );
  }
  return result.data;
}

/**
 * Middleware verifying that `:id` is a positive integer return ID.
 *
 * @param {import('express').Request} req - Express request.
 * @param {import('express').Response} _res - Express response.
 * @param {import('express').NextFunction} next - Express next middleware.
 */
export function parseReturnId(req, _res, next) {
  const idParam = req.params.id;
  const isNumeric = /^\d+$/.test(idParam);
  const isPositive = isNumeric && BigInt(idParam) >= 1n;

  if (!isPositive) {
    return next(new HttpError(404, 'RETURN_NOT_FOUND', 'Return record not found.'));
  }
  return next();
}

/**
 * Express middleware validating partial return submission request body.
 *
 * @param {import('express').Request} req - Express request.
 * @param {import('express').Response} _res - Express response.
 * @param {import('express').NextFunction} next - Express next middleware.
 */
export function validateCreateReturn(req, _res, next) {
  const result = createReturnSchema.safeParse(req.body);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    return next(
      new HttpError(
        422,
        'VALIDATION_FAILED',
        'Check the submitted return details.',
        issues
      )
    );
  }
  req.body = result.data;
  return next();
}

/**
 * Handles POST /api/v1/sales/:id/returns.
 * Processes a counter partial return and offline refund recording.
 *
 * @param {import('express').Request} req - Express request.
 * @param {import('express').Response} res - Express response.
 * @returns {Promise<import('express').Response>} 201 Created (or 200 OK on idempotency replay).
 */
export async function createReturnController(req, res) {
  const actor = req.user;
  const saleId = req.params.id;
  const idempotencyKey = req.get('Idempotency-Key');

  const result = await createPartialReturn(actor, saleId, req.body, idempotencyKey);
  const statusCode = result.created ? 201 : 200;
  return res.status(statusCode).json(result.data);
}

/**
 * Handles GET /api/v1/sales/:id/returns.
 * Lists returns associated with a specific sale.
 *
 * @param {import('express').Request} req - Express request.
 * @param {import('express').Response} res - Express response.
 * @returns {Promise<import('express').Response>} JSON response with return list.
 */
export async function listSaleReturnsController(req, res) {
  const saleId = req.params.id;
  const items = await listSaleReturns(saleId);
  return res.json({ items });
}

/**
 * Handles GET /api/v1/returns.
 * Lists paginated return records matching query filters.
 *
 * @param {import('express').Request} req - Express request.
 * @param {import('express').Response} res - Express response.
 * @returns {Promise<import('express').Response>} Paginated JSON list of returns.
 */
export async function listReturnsController(req, res) {
  const filters = parseListQuery(req.query);
  const data = await listReturns(filters);
  return res.json(data);
}

/**
 * Handles GET /api/v1/returns/:id.
 * Retrieves complete details for a single return receipt.
 *
 * @param {import('express').Request} req - Express request.
 * @param {import('express').Response} res - Express response.
 * @returns {Promise<import('express').Response>} JSON return detail response.
 */
export async function getReturnController(req, res) {
  const returnId = req.params.id;
  const detail = await getReturn(returnId);
  return res.json(detail);
}
