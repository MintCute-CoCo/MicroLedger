/**
 * Migration: Add Descending Created-At Index on Inventory Transactions
 *
 * Evidence (`EXPLAIN (ANALYZE, BUFFERS)` on 6,000+ ledger rows):
 * Global movement history (`ORDER BY created_at DESC LIMIT 25` without product_id)
 * falls back to a sequential scan + sort because `inv_tx_product_idx` leads with
 * `(product_id, created_at)`. Adding `(created_at DESC)` enables O(log N) backward/forward
 * index scans as the append-only ledger grows (~500–1,000 rows/day).
 */

/**
 * Creates `inv_tx_created_at_idx` without altering table data or privileges.
 *
 * @param {import('knex').Knex} knex - Knex query builder client.
 * @returns {Promise<void>} Resolves when index creation completes.
 */
export async function up(knex) {
  await knex.raw(`
    CREATE INDEX IF NOT EXISTS inv_tx_created_at_idx
      ON inventory_transactions (created_at DESC);
  `);
}

/**
 * Drops `inv_tx_created_at_idx`.
 *
 * @param {import('knex').Knex} knex - Knex query builder client.
 * @returns {Promise<void>} Resolves when index drop completes.
 */
export async function down(knex) {
  await knex.raw(`
    DROP INDEX IF EXISTS inv_tx_created_at_idx;
  `);
}
