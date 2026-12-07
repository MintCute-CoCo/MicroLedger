/**
 * Shared helper for provisioning the restricted `app_user` PostgreSQL runtime role.
 * Ensures append-only financial/audit/return tables never inherit or retain UPDATE/DELETE privileges.
 */

/**
 * Escapes a literal string value for safe SQL execution.
 *
 * @param {string} value - String literal to quote and escape.
 * @returns {string} Quoted SQL string literal.
 */
export function quoteLiteral(value) {
  return `'${value.replaceAll("'", "''")}'`;
}

/**
 * Escapes an identifier name (such as database or table name) for safe SQL execution.
 *
 * @param {string} value - Identifier name to escape.
 * @returns {string} Quoted SQL identifier.
 */
export function quoteIdentifier(value) {
  return `"${value.replaceAll('"', '""')}"`;
}

/**
 * Creates or updates `app_user` and applies least-privilege table, column, sequence,
 * and default-privilege grants.
 *
 * @param {import('pg').Client} client - Connected PostgreSQL client with owner/admin privileges.
 * @param {string} databaseName - Target database name.
 * @param {string} password - Password for `app_user`.
 * @returns {Promise<void>} Resolves when privileges are applied.
 */
export async function provisionAppUserRole(client, databaseName, password) {
  const role = await client.query("SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'app_user'");
  await client.query(`${role.rowCount ? 'ALTER' : 'CREATE'} ROLE app_user LOGIN PASSWORD ${quoteLiteral(password)}`);
  await client.query('ALTER ROLE app_user WITH NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS INHERIT');
  await client.query(`GRANT CONNECT ON DATABASE ${quoteIdentifier(databaseName)} TO app_user`);
  await client.query('GRANT USAGE ON SCHEMA public TO app_user');
  await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user');
  await client.query('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user');
  await client.query(
    'REVOKE UPDATE, DELETE ON audit_logs, inventory_transactions, sale_items, sale_returns, sale_return_items, sale_return_item_serials FROM app_user'
  );
  await client.query('REVOKE DELETE ON sales FROM app_user');
  await client.query('REVOKE UPDATE ON sales FROM app_user');
  await client.query('GRANT UPDATE (status, voided_by, voided_at, void_reason) ON sales TO app_user');
  // Never grant UPDATE/DELETE by default on future tables so new append-only tables stay protected.
  await client.query('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE UPDATE, DELETE ON TABLES FROM app_user');
  await client.query('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT ON TABLES TO app_user');
  await client.query('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_user');
}
