/**
 * Phase 2.5 Scope Extension Migration: Partial Returns & Refunds
 *
 * Implements append-only return and manual refund tables without altering
 * immutable `sales` and `sale_items` records:
 * - `sale_return_no_seq`: Sequence for return receipt numbers (`R-000001`).
 * - `sale_returns`: Header records with actor, timestamp (`returned_at`), total refund, method, reason.
 * - `sale_return_items`: Line items referencing `sale_items` with `restock` / `damaged` disposition.
 * - `sale_return_item_serials`: Tracks exact returned serials (UNIQUE on `sale_item_serial_id`).
 * - Extends `inventory_transactions.type` CHECK constraint to permit `return_restock`.
 */

/**
 * Applies partial returns and refunds schema changes.
 *
 * @param {import('knex').Knex} knex - Knex query builder client.
 * @returns {Promise<void>} Resolves when migration completes.
 */
export async function up(knex) {
  await knex.raw(`
    DO $$
    DECLARE
      r RECORD;
    BEGIN
      FOR r IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'inventory_transactions'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) LIKE '%type%'
      LOOP
        EXECUTE 'ALTER TABLE inventory_transactions DROP CONSTRAINT ' || quote_ident(r.conname);
      END LOOP;
    END $$;

    ALTER TABLE inventory_transactions
      ADD CONSTRAINT inventory_transactions_type_ck
      CHECK (type IN ('opening','stock_in','adjustment','sale','void_reversal','return_restock'));

    CREATE SEQUENCE sale_return_no_seq;

    CREATE TABLE sale_returns (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      return_no VARCHAR(20) NOT NULL UNIQUE DEFAULT ('R-' || lpad(nextval('sale_return_no_seq')::text, 6, '0')),
      sale_id BIGINT NOT NULL REFERENCES sales(id),
      idempotency_key VARCHAR(64) NOT NULL UNIQUE,
      user_id BIGINT NOT NULL REFERENCES users(id),
      returned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      refund_amount NUMERIC(12,2) NOT NULL CHECK (refund_amount >= 0),
      refund_method VARCHAR(20) NOT NULL CHECK (refund_method IN ('cash','card','bank_transfer','other')),
      refund_reference VARCHAR(100),
      reason VARCHAR(255) NOT NULL,
      notes TEXT
    );
    CREATE INDEX sale_returns_sale_idx ON sale_returns (sale_id, returned_at);
    CREATE INDEX sale_returns_returned_at_idx ON sale_returns (returned_at);
    CREATE INDEX sale_returns_user_idx ON sale_returns (user_id);

    CREATE TABLE sale_return_items (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      sale_return_id BIGINT NOT NULL REFERENCES sale_returns(id),
      sale_item_id BIGINT NOT NULL REFERENCES sale_items(id),
      product_id BIGINT NOT NULL REFERENCES products(id),
      quantity INT NOT NULL CHECK (quantity > 0),
      disposition VARCHAR(20) NOT NULL CHECK (disposition IN ('restock','damaged')),
      refund_amount NUMERIC(12,2) NOT NULL CHECK (refund_amount >= 0)
    );
    CREATE INDEX sale_return_items_return_idx ON sale_return_items (sale_return_id);
    CREATE INDEX sale_return_items_sale_item_idx ON sale_return_items (sale_item_id);
    CREATE INDEX sale_return_items_product_idx ON sale_return_items (product_id);

    CREATE TABLE sale_return_item_serials (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      sale_return_item_id BIGINT NOT NULL REFERENCES sale_return_items(id),
      sale_item_serial_id BIGINT NOT NULL UNIQUE REFERENCES sale_item_serials(id),
      serial_no VARCHAR(100) NOT NULL
    );

    -- Enforce append-only runtime privileges for app_user directly inside the migration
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
 * Reverts partial returns and refunds tables, sequence, and constraint update.
 *
 * @param {import('knex').Knex} knex - Knex query builder client.
 * @returns {Promise<void>} Resolves when rollback completes.
 */
export async function down(knex) {
  await knex.raw(`
    DROP TABLE IF EXISTS sale_return_item_serials, sale_return_items, sale_returns CASCADE;
    DROP SEQUENCE IF EXISTS sale_return_no_seq;

    ALTER TABLE inventory_transactions
      DROP CONSTRAINT IF EXISTS inventory_transactions_type_ck;
    ALTER TABLE inventory_transactions
      ADD CONSTRAINT inventory_transactions_type_check
      CHECK (type IN ('opening','stock_in','adjustment','sale','void_reversal'));
  `);
}
