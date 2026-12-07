/**
 * Migration: Enforce Append-Only Privileges on Partial Return Tables (T-161)
 *
 * Ensures existing databases that already applied `202612070002` explicitly revoke
 * UPDATE/DELETE/TRUNCATE on `sale_returns`, `sale_return_items`, and
 * `sale_return_item_serials` from `app_user`, granting only SELECT/INSERT plus
 * sequence USAGE/SELECT.
 */

/**
 * Applies idempotent least-privilege grants for `app_user` on return tables.
 *
 * @param {import('knex').Knex} knex - Knex query builder client.
 * @returns {Promise<void>} Resolves when privilege enforcement completes.
 */
export async function up(knex) {
  await knex.raw(`
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'app_user') THEN
        REVOKE ALL ON sale_returns, sale_return_items, sale_return_item_serials FROM app_user;
        GRANT SELECT, INSERT ON sale_returns, sale_return_items, sale_return_item_serials TO app_user;
        GRANT USAGE, SELECT ON SEQUENCE sale_return_no_seq, sale_returns_id_seq, sale_return_items_id_seq, sale_return_item_serials_id_seq TO app_user;
      END IF;
    END $$;
  `);
}

/**
 * No-op rollback; least-privilege restrictions remain safe until tables drop in 202612070002.
 *
 * @returns {Promise<void>} Resolves immediately.
 */
export async function down() {
  // Intentionally no-op: dropping return tables is handled by 202612070002_partial_returns_and_refunds.js.
}
