import { z } from 'zod';

/**
 * Validation schema for updating system-wide store settings.
 * Supports updating customizable store profile / receipt branding details.
 * Currency (`VND`, 0 decimals) and timezone (`TZ`) are read-only system constants.
 * Enforces that at least one setting property is provided in the request body.
 */
export const settingsSchema = z
  .object({
    store_name: z
      .string()
      .trim()
      .min(1, 'Store name cannot be empty.')
      .max(100, 'Store name cannot exceed 100 characters.')
      .optional(),
    store_tagline: z
      .string()
      .trim()
      .max(150, 'Store tagline cannot exceed 150 characters.')
      .optional(),
    store_address: z
      .string()
      .trim()
      .max(255, 'Store address cannot exceed 255 characters.')
      .optional(),
    store_phone: z
      .string()
      .trim()
      .max(50, 'Store phone cannot exceed 50 characters.')
      .optional(),
    receipt_footer: z
      .string()
      .trim()
      .max(255, 'Receipt footer cannot exceed 255 characters.')
      .optional(),
  })
  .strict()
  .refine(
    (value) => {
      const keys = Object.keys(value);
      return keys.length > 0;
    },
    {
      message: 'Provide at least one setting.',
    }
  );
