/**
 * ============================================================================
 * MicroLedger Database Privilege Provisioning Script (app_user Role)
 * ============================================================================
 *
 * PURPOSE:
 * Provisions the restricted `app_user` database role used by the runtime API.
 * Grants permissions to read and insert data while strictly revoking UPDATE and DELETE
 * on immutable append-only tables (`audit_logs`, `inventory_transactions`) to satisfy
 * academic requirements for financial-grade data integrity (SRS-AUD-03, NFR-12).
 */

import 'dotenv/config';
import pg from 'pg';
import { provisionAppUserRole } from './app-role-privileges.js';

const { Client } = pg;
const password = process.env.APP_DB_ROLE_PASSWORD;
if (!process.env.DATABASE_URL || !password) {
  throw new Error('DATABASE_URL and APP_DB_ROLE_PASSWORD are required');
}

const client = new Client({ connectionString: process.env.DATABASE_URL });

const databaseName = decodeURIComponent(new URL(process.env.DATABASE_URL).pathname.slice(1));
if (!databaseName) throw new Error('DATABASE_URL must include a database name');

try {
  await client.connect();
  await provisionAppUserRole(client, databaseName, password);
  console.log('app_user role and grants are ready');
} finally {
  await client.end();
}
