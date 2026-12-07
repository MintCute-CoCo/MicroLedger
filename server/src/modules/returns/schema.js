import { z } from 'zod';

/**
 * Validator for positive numeric database IDs serialized as strings.
 */
const positiveIdSchema = z
  .union([
    z.string().regex(/^\d+$/, 'ID must be numeric.'),
    z.number().int().positive('ID must be a positive integer.'),
  ])
  .transform(String);

/**
 * Validation schema for creating a partial return & offline refund against a completed sale.
 */
export const createReturnSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            saleItemId: positiveIdSchema,
            quantity: z
              .number({
                required_error: 'Return quantity is required.',
              })
              .int('Return quantity must be a whole number.')
              .min(1, 'Return quantity must be at least 1.')
              .max(2_147_483_647, 'Return quantity is too large.'),
            disposition: z.enum(['restock', 'damaged'], {
              errorMap: () => ({
                message: 'Disposition must be restock or damaged.',
              }),
            }),
            serialNumbers: z
              .array(
                z
                  .string()
                  .trim()
                  .min(1, 'Serial number cannot be empty.')
                  .max(100, 'Serial number may not exceed 100 characters.')
              )
              .max(100, 'Cannot exceed 100 serial numbers per line.')
              .optional(),
          })
          .strict()
      )
      .min(1, 'Select at least one item to return.')
      .max(100, 'A return may contain at most 100 item lines.'),
    refundMethod: z.enum(['cash', 'card', 'bank_transfer', 'other'], {
      errorMap: () => ({
        message: 'Refund method must be cash, card, bank_transfer, or other.',
      }),
    }),
    refundReference: z
      .string()
      .trim()
      .max(100, 'Refund reference may not exceed 100 characters.')
      .nullable()
      .optional(),
    reason: z
      .string({
        required_error: 'Reason is required for a return.',
      })
      .trim()
      .min(1, 'Reason is required for a return.')
      .max(255, 'Reason may not exceed 255 characters.'),
    notes: z
      .string()
      .trim()
      .max(1000, 'Notes may not exceed 1,000 characters.')
      .nullable()
      .optional(),
    confirmRefundRecorded: z.literal(true, {
      errorMap: () => ({
        message:
          'Confirm that the refund was recorded manually outside the app.',
      }),
    }),
  })
  .strict();

/**
 * Validation schema for querying and paginating return & refund history.
 */
export const returnListQuerySchema = z
  .object({
    q: z
      .string()
      .trim()
      .max(100, 'Search query cannot exceed 100 characters.')
      .optional(),
    sale_id: z.string().regex(/^\d+$/, 'Sale ID must be numeric.').optional(),
    user_id: z.string().regex(/^\d+$/, 'User ID must be numeric.').optional(),
    refund_method: z
      .enum(['cash', 'card', 'bank_transfer', 'other'], {
        errorMap: () => ({ message: 'Invalid refund method filter.' }),
      })
      .optional(),
    from_date: z.iso.date().optional(),
    to_date: z.iso.date().optional(),
    page: z.coerce
      .number()
      .int()
      .min(1, 'Page must be a positive integer.')
      .default(1),
    page_size: z.coerce
      .number()
      .int()
      .min(1, 'Page size must be at least 1.')
      .max(100, 'Page size cannot exceed 100.')
      .default(25),
  })
  .strict()
  .refine(
    (query) => {
      if (!query.from_date || !query.to_date) {
        return true;
      }
      return query.from_date <= query.to_date;
    },
    {
      path: ['to_date'],
      message: 'The end date must not be before the start date.',
    }
  );
