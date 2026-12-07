import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';

const { Client } = pg;

describe('Database Security: Append-Only Enforcement (SRS-AUD-03, NFR-12)', () => {
  it('app_user cannot UPDATE or DELETE on audit_logs or inventory_transactions', async () => {
    assert.ok(process.env.APP_DATABASE_URL, 'APP_DATABASE_URL must be configured');
    const client = new Client({ connectionString: process.env.APP_DATABASE_URL });
    await client.connect();

    try {
      // 1. UPDATE on audit_logs must fail
      await assert.rejects(
        async () => {
          await client.query("UPDATE audit_logs SET action = 'tampered' WHERE id = 1");
        },
        (err) => {
          assert.equal(err.code, '42501', 'Must throw permission denied (42501)');
          return true;
        }
      );

      // 2. DELETE on audit_logs must fail
      await assert.rejects(
        async () => {
          await client.query('DELETE FROM audit_logs WHERE id = 1');
        },
        (err) => {
          assert.equal(err.code, '42501', 'Must throw permission denied (42501)');
          return true;
        }
      );

      // 3. UPDATE on inventory_transactions must fail
      await assert.rejects(
        async () => {
          await client.query("UPDATE inventory_transactions SET reason = 'tampered' WHERE id = 1");
        },
        (err) => {
          assert.equal(err.code, '42501', 'Must throw permission denied (42501)');
          return true;
        }
      );

      // 4. DELETE on inventory_transactions must fail
      await assert.rejects(
        async () => {
          await client.query('DELETE FROM inventory_transactions WHERE id = 1');
        },
        (err) => {
          assert.equal(err.code, '42501', 'Must throw permission denied (42501)');
          return true;
        }
      );

      // 5. DELETE on sales must fail
      await assert.rejects(
        async () => {
          await client.query('DELETE FROM sales WHERE id = 1');
        },
        (err) => {
          assert.equal(err.code, '42501', 'Must throw permission denied on sales DELETE');
          return true;
        }
      );

      // 6. UPDATE on sales non-void fields must fail
      await assert.rejects(
        async () => {
          await client.query('UPDATE sales SET total = 0 WHERE id = 1');
        },
        (err) => {
          assert.equal(err.code, '42501', 'Must throw permission denied on sales total UPDATE');
          return true;
        }
      );

      // 7. UPDATE on sale_items must fail
      await assert.rejects(
        async () => {
          await client.query('UPDATE sale_items SET unit_price = 0 WHERE id = 1');
        },
        (err) => {
          assert.equal(err.code, '42501', 'Must throw permission denied on sale_items UPDATE');
          return true;
        }
      );

      // 8. DELETE on sale_items must fail
      await assert.rejects(
        async () => {
          await client.query('DELETE FROM sale_items WHERE id = 1');
        },
        (err) => {
          assert.equal(err.code, '42501', 'Must throw permission denied on sale_items DELETE');
          return true;
        }
      );

      // 9. UPDATE and DELETE on sale_returns must fail
      await assert.rejects(
        async () => {
          await client.query('UPDATE sale_returns SET refund_amount = 0 WHERE id = 1');
        },
        (err) => {
          assert.equal(err.code, '42501', 'Must throw permission denied on sale_returns UPDATE');
          return true;
        }
      );

      await assert.rejects(
        async () => {
          await client.query('DELETE FROM sale_returns WHERE id = 1');
        },
        (err) => {
          assert.equal(err.code, '42501', 'Must throw permission denied on sale_returns DELETE');
          return true;
        }
      );

      // 10. UPDATE and DELETE on sale_return_items must fail
      await assert.rejects(
        async () => {
          await client.query('UPDATE sale_return_items SET refund_amount = 0 WHERE id = 1');
        },
        (err) => {
          assert.equal(err.code, '42501', 'Must throw permission denied on sale_return_items UPDATE');
          return true;
        }
      );

      await assert.rejects(
        async () => {
          await client.query('DELETE FROM sale_return_items WHERE id = 1');
        },
        (err) => {
          assert.equal(err.code, '42501', 'Must throw permission denied on sale_return_items DELETE');
          return true;
        }
      );

      // 11. UPDATE and DELETE on sale_return_item_serials must fail
      await assert.rejects(
        async () => {
          await client.query('UPDATE sale_return_item_serials SET sale_item_serial_id = 999 WHERE id = 1');
        },
        (err) => {
          assert.equal(err.code, '42501', 'Must throw permission denied on sale_return_item_serials UPDATE');
          return true;
        }
      );

      await assert.rejects(
        async () => {
          await client.query('DELETE FROM sale_return_item_serials WHERE id = 1');
        },
        (err) => {
          assert.equal(err.code, '42501', 'Must throw permission denied on sale_return_item_serials DELETE');
          return true;
        }
      );
    } finally {
      await client.end();
    }
  });

  it('return tables expose only SELECT/INSERT to app_user and default privileges do not grant mutation (T-161)', async () => {
    assert.ok(process.env.DATABASE_URL, 'DATABASE_URL must be configured');
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();

    try {
      const returnTables = ['sale_returns', 'sale_return_items', 'sale_return_item_serials'];
      const privRes = await client.query(
        `SELECT table_name, privilege_type
         FROM information_schema.table_privileges
         WHERE grantee = 'app_user' AND table_name = ANY($1::text[])`,
        [returnTables]
      );

      const privsByTable = new Map();
      for (const table of returnTables) {
        privsByTable.set(table, new Set());
      }
      for (const row of privRes.rows) {
        privsByTable.get(row.table_name)?.add(row.privilege_type);
      }

      for (const table of returnTables) {
        const privs = privsByTable.get(table);
        assert.equal(privs.has('SELECT'), true, `${table} must allow SELECT for app_user`);
        assert.equal(privs.has('INSERT'), true, `${table} must allow INSERT for app_user`);
        assert.equal(privs.has('UPDATE'), false, `${table} must deny UPDATE for app_user`);
        assert.equal(privs.has('DELETE'), false, `${table} must deny DELETE for app_user`);
        assert.equal(privs.has('TRUNCATE'), false, `${table} must deny TRUNCATE for app_user`);
      }

      // Verify default privileges in public schema do not auto-grant UPDATE/DELETE to app_user
      await client.query('BEGIN');
      try {
        await client.query('CREATE TABLE _t161_default_priv_probe (id INT)');
        const probeRes = await client.query(
          `SELECT
             has_table_privilege('app_user', '_t161_default_priv_probe', 'SELECT') AS can_select,
             has_table_privilege('app_user', '_t161_default_priv_probe', 'INSERT') AS can_insert,
             has_table_privilege('app_user', '_t161_default_priv_probe', 'UPDATE') AS can_update,
             has_table_privilege('app_user', '_t161_default_priv_probe', 'DELETE') AS can_delete`
        );
        assert.equal(probeRes.rows[0].can_select, true, 'Default privilege should allow SELECT');
        assert.equal(probeRes.rows[0].can_insert, true, 'Default privilege should allow INSERT');
        assert.equal(probeRes.rows[0].can_update, false, 'Default privilege must not grant UPDATE');
        assert.equal(probeRes.rows[0].can_delete, false, 'Default privilege must not grant DELETE');
      } finally {
        await client.query('ROLLBACK');
      }
    } finally {
      await client.end();
    }
  });
});
