import { HttpError } from '../utils/http-error.js';

/**
 * Creates Express request-body validation middleware for a Zod schema.
 * Rejects invalid payloads with HTTP 422 `VALIDATION_FAILED` and field-level details.
 *
 * @param {import('zod').ZodTypeAny} schema - Zod schema validating `req.body`.
 * @param {string} [message='Check the submitted fields.'] - Top-level validation error message.
 * @returns {import('express').RequestHandler} Express validation middleware.
 */
export function validateBody(schema, message = 'Check the submitted fields.') {
  return (req, _res, next) => {
    const parseResult = schema.safeParse(req.body);

    if (!parseResult.success) {
      const formattedDetails = parseResult.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));

      return next(new HttpError(422, 'VALIDATION_FAILED', message, formattedDetails));
    }

    req.body = parseResult.data;
    return next();
  };
}
