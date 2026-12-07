/**
 * Phase 2.5 Scope Extension Migration: Product Images
 *
 * Adds persistent image asset reference columns (`image_key`, `image_updated_at`)
 * to `products`. Actual WebP binaries live in `PRODUCT_IMAGES_DIR` (or `memory` in CI)
 * rather than PostgreSQL BYTEA blobs to keep JSON backups lean.
 */

/**
 * Adds `image_key` and `image_updated_at` columns to `products`.
 *
 * @param {import('knex').Knex} knex - Knex query builder client.
 * @returns {Promise<void>} Resolves when the schema alteration completes.
 */
export async function up(knex) {
  await knex.raw(`
    ALTER TABLE products
      ADD COLUMN IF NOT EXISTS image_key VARCHAR(255),
      ADD COLUMN IF NOT EXISTS image_updated_at TIMESTAMPTZ;
  `);
}

/**
 * Reverts the `image_key` and `image_updated_at` columns from `products`.
 *
 * @param {import('knex').Knex} knex - Knex query builder client.
 * @returns {Promise<void>} Resolves when rollback completes.
 */
export async function down(knex) {
  await knex.raw(`
    ALTER TABLE products
      DROP COLUMN IF EXISTS image_updated_at,
      DROP COLUMN IF EXISTS image_key;
  `);
}
