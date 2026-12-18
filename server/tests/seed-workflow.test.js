import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seed as seedUatCatalog } from '../src/db/seeds/002_uat_catalog.js';
import {
  assertPcSeedWipeConfirmed,
  fromMinorUnitsBigInt,
  seed as seedPcCatalog,
  toMinorUnitsBigInt,
} from '../src/db/seeds/003_pc_hardware_catalog.js';

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('Seed Workflow Safety, Command Selection, Credentials & Money Math (T-178)', () => {
  it('separates npm seed commands so normal npm run seed only runs 001_initial_admin.js', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(SERVER_ROOT, 'package.json'), 'utf8'));

    assert.equal(
      pkg.scripts.seed,
      'knex --knexfile knexfile.js seed:run --specific=001_initial_admin.js'
    );
    assert.equal(
      pkg.scripts['seed:pc'],
      'knex --knexfile knexfile.js seed:run --specific=003_pc_hardware_catalog.js'
    );
    assert.equal(
      pkg.scripts['seed:uat'],
      'knex --knexfile knexfile.js seed:run --specific=002_uat_catalog.js'
    );
    assert.equal(
      pkg.scripts.test,
      'node --test --test-concurrency=1 tests/*.test.js'
    );
  });

  it('requires UAT_SEED_CONFIRM=YES and blocks remote/production targets in 002_uat_catalog.js', async () => {
    const prevConfirm = process.env.UAT_SEED_CONFIRM;
    const prevDbUrl = process.env.DATABASE_URL;
    const prevAllow = process.env.ALLOW_DESTRUCTIVE_DB;
    const prevAllowRemote = process.env.ALLOW_REMOTE_DESTRUCTIVE_DB;

    try {
      delete process.env.UAT_SEED_CONFIRM;
      await assert.rejects(
        () => seedUatCatalog({}),
        /Set UAT_SEED_CONFIRM=YES/
      );

      process.env.UAT_SEED_CONFIRM = 'YES';
      process.env.DATABASE_URL = 'postgresql://postgres:pw@db.example.com:5432/microledger_prod';
      delete process.env.ALLOW_DESTRUCTIVE_DB;
      delete process.env.ALLOW_REMOTE_DESTRUCTIVE_DB;

      await assert.rejects(
        () => seedUatCatalog({}),
        /Refusing to execute destructive database operation/
      );
    } finally {
      if (prevConfirm === undefined) delete process.env.UAT_SEED_CONFIRM;
      else process.env.UAT_SEED_CONFIRM = prevConfirm;
      if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevDbUrl;
      if (prevAllow === undefined) delete process.env.ALLOW_DESTRUCTIVE_DB;
      else process.env.ALLOW_DESTRUCTIVE_DB = prevAllow;
      if (prevAllowRemote === undefined) delete process.env.ALLOW_REMOTE_DESTRUCTIVE_DB;
      else process.env.ALLOW_REMOTE_DESTRUCTIVE_DB = prevAllowRemote;
    }
  });

  it('seeds realistic PC hardware names and matching opening inventory_transactions in 002_uat_catalog.js', async () => {
    const prevConfirm = process.env.UAT_SEED_CONFIRM;
    const prevDbUrl = process.env.DATABASE_URL;
    const insertedProducts = [];
    const insertedLedger = [];
    let categoryIdSeq = 10;

    const makeBuilder = (tableName) => {
      const builder = {
        where: () => builder,
        whereRaw: () => builder,
        orderBy: () => builder,
        first: async () => (tableName === 'users' ? { id: 1 } : null),
        select: async () => [],
        insert: (rows) => {
          const list = Array.isArray(rows) ? rows : [rows];
          if (tableName === 'categories') {
            categoryIdSeq += 1;
            return { returning: async () => [{ id: categoryIdSeq }] };
          }
          if (tableName === 'products') {
            const created = list.map((row, idx) => {
              const saved = { ...row, id: idx + 100 };
              insertedProducts.push(saved);
              return saved;
            });
            return { returning: async () => created };
          }
          if (tableName === 'inventory_transactions') {
            insertedLedger.push(...list);
            return Promise.resolve(list);
          }
          return { returning: async () => list };
        },
      };
      return builder;
    };

    const mockKnex = {
      transaction: async (fn) => fn((tableName) => makeBuilder(tableName)),
    };

    try {
      process.env.UAT_SEED_CONFIRM = 'YES';
      process.env.DATABASE_URL = 'postgresql://postgres:pw@localhost:5432/microledger_test';

      await seedUatCatalog(mockKnex);

      assert.equal(insertedProducts.length, 500);
      assert.equal(insertedLedger.length, 500);

      for (let i = 0; i < insertedProducts.length; i += 1) {
        const product = insertedProducts[i];
        const ledger = insertedLedger[i];
        assert.ok(!/^Sample\b/i.test(product.name), `Unexpected generic name: ${product.name}`);
        assert.ok(!/\bProduct\s+\d+/i.test(product.name), `Unexpected generic name: ${product.name}`);
        assert.equal(ledger.product_id, product.id);
        assert.equal(ledger.type, 'opening');
        assert.equal(ledger.quantity_change, product.stock_qty);
        assert.equal(ledger.balance_after, product.stock_qty);
      }
    } finally {
      if (prevConfirm === undefined) delete process.env.UAT_SEED_CONFIRM;
      else process.env.UAT_SEED_CONFIRM = prevConfirm;
      if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevDbUrl;
    }
  });

  it('refuses PC_SEED_WIPE=YES on ordinary local DB or mismatched target, and only allows explicitly confirmed isolated local target', async () => {
    const prevWipe = process.env.PC_SEED_WIPE;
    const prevTarget = process.env.PC_SEED_WIPE_TARGET;
    const prevDbUrl = process.env.DATABASE_URL;
    const prevAllow = process.env.ALLOW_DESTRUCTIVE_DB;
    const prevAllowRemote = process.env.ALLOW_REMOTE_DESTRUCTIVE_DB;

    try {
      process.env.PC_SEED_WIPE = 'YES';
      delete process.env.ALLOW_DESTRUCTIVE_DB;
      delete process.env.ALLOW_REMOTE_DESTRUCTIVE_DB;

      // Ordinary local microledger DB without explicit PC_SEED_WIPE_TARGET must be refused
      process.env.DATABASE_URL = 'postgresql://postgres:pw@localhost:5432/microledger';
      delete process.env.PC_SEED_WIPE_TARGET;
      await assert.rejects(
        () => seedPcCatalog({}),
        /Refusing PC_SEED_WIPE=YES against database "microledger": set PC_SEED_WIPE_TARGET=microledger/
      );

      // Mismatched PC_SEED_WIPE_TARGET must be refused
      process.env.PC_SEED_WIPE_TARGET = 'microledger_test_isolated';
      await assert.rejects(
        () => seedPcCatalog({}),
        /Refusing PC_SEED_WIPE=YES against database "microledger"/
      );

      // Remote/production target even with matching PC_SEED_WIPE_TARGET must be refused
      process.env.DATABASE_URL = 'postgresql://postgres:pw@db.example.com:5432/microledger_prod';
      process.env.PC_SEED_WIPE_TARGET = 'microledger_prod';
      await assert.rejects(
        () => seedPcCatalog({}),
        /Refusing to execute destructive database operation/
      );

      // Explicitly confirmed isolated local target succeeds
      process.env.DATABASE_URL = 'postgresql://postgres:pw@localhost:5432/microledger_test_isolated';
      process.env.PC_SEED_WIPE_TARGET = 'microledger_test_isolated';
      assert.doesNotThrow(() => assertPcSeedWipeConfirmed(process.env.DATABASE_URL));
    } finally {
      if (prevWipe === undefined) delete process.env.PC_SEED_WIPE;
      else process.env.PC_SEED_WIPE = prevWipe;
      if (prevTarget === undefined) delete process.env.PC_SEED_WIPE_TARGET;
      else process.env.PC_SEED_WIPE_TARGET = prevTarget;
      if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevDbUrl;
      if (prevAllow === undefined) delete process.env.ALLOW_DESTRUCTIVE_DB;
      else process.env.ALLOW_DESTRUCTIVE_DB = prevAllow;
      if (prevAllowRemote === undefined) delete process.env.ALLOW_REMOTE_DESTRUCTIVE_DB;
      else process.env.ALLOW_REMOTE_DESTRUCTIVE_DB = prevAllowRemote;
    }
  });

  it('guards PC_SEED_WIPE=YES against remote targets and embeds no hardcoded passwords', async () => {
    const prevWipe = process.env.PC_SEED_WIPE;
    const prevDbUrl = process.env.DATABASE_URL;
    const prevAllow = process.env.ALLOW_DESTRUCTIVE_DB;
    const prevAllowRemote = process.env.ALLOW_REMOTE_DESTRUCTIVE_DB;

    try {
      process.env.PC_SEED_WIPE = 'YES';
      process.env.DATABASE_URL = 'postgresql://postgres:pw@db.example.com:5432/microledger_prod';
      delete process.env.ALLOW_DESTRUCTIVE_DB;
      delete process.env.ALLOW_REMOTE_DESTRUCTIVE_DB;

      await assert.rejects(
        () => seedPcCatalog({}),
        /Refusing to execute destructive database operation/
      );

      const source = fs.readFileSync(
        path.join(SERVER_ROOT, 'src/db/seeds/003_pc_hardware_catalog.js'),
        'utf8'
      );
      assert.doesNotMatch(source, /adminpassword123|staffpassword123|AdminPassword@123|StaffPassword@123/);
    } finally {
      if (prevWipe === undefined) delete process.env.PC_SEED_WIPE;
      else process.env.PC_SEED_WIPE = prevWipe;
      if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevDbUrl;
      if (prevAllow === undefined) delete process.env.ALLOW_DESTRUCTIVE_DB;
      else process.env.ALLOW_DESTRUCTIVE_DB = prevAllow;
      if (prevAllowRemote === undefined) delete process.env.ALLOW_REMOTE_DESTRUCTIVE_DB;
      else process.env.ALLOW_REMOTE_DESTRUCTIVE_DB = prevAllowRemote;
    }
  });

  it('fails safely when no active Admin exists or demo passwords are missing from env', async () => {
    const prevWipe = process.env.PC_SEED_WIPE;
    const prevAdminPw = process.env.PC_DEMO_ADMIN_PASSWORD;
    const prevInitPw = process.env.INITIAL_ADMIN_PASSWORD;
    const prevStaffPw = process.env.PC_DEMO_STAFF_PASSWORD;
    const prevDefaultStaffPw = process.env.DEFAULT_STAFF_PASSWORD;

    const makeMockKnex = (hasAdmin) => ({
      transaction: async (fn) => fn(() => {
        const builder = {
          where: () => builder,
          whereRaw: () => builder,
          orderBy: () => builder,
          first: async () => (hasAdmin ? { id: 1, username: 'admin' } : null),
          select: async () => [],
        };
        return builder;
      }),
    });

    try {
      delete process.env.PC_SEED_WIPE;
      delete process.env.PC_DEMO_ADMIN_PASSWORD;
      delete process.env.INITIAL_ADMIN_PASSWORD;
      delete process.env.PC_DEMO_STAFF_PASSWORD;
      delete process.env.DEFAULT_STAFF_PASSWORD;

      await assert.rejects(
        () => seedPcCatalog(makeMockKnex(false)),
        /An active Admin account is required before running seed:pc/
      );

      // With an admin present, missing demo password env for missing team user fails safely
      let userChecks = 0;
      const missingTeamKnex = {
        transaction: async (fn) => fn((table) => {
          const builder = {
            where: () => builder,
            whereRaw: () => builder,
            orderBy: () => builder,
            first: async () => {
              if (table === 'users') {
                userChecks += 1;
                return userChecks === 1 ? { id: 1, username: 'admin' } : null;
              }
              return null;
            },
          };
          return builder;
        }),
      };

      await assert.rejects(
        () => seedPcCatalog(missingTeamKnex),
        /PC_DEMO_ADMIN_PASSWORD.*is required/
      );
    } finally {
      if (prevWipe === undefined) delete process.env.PC_SEED_WIPE;
      else process.env.PC_SEED_WIPE = prevWipe;
      if (prevAdminPw === undefined) delete process.env.PC_DEMO_ADMIN_PASSWORD;
      else process.env.PC_DEMO_ADMIN_PASSWORD = prevAdminPw;
      if (prevInitPw === undefined) delete process.env.INITIAL_ADMIN_PASSWORD;
      else process.env.INITIAL_ADMIN_PASSWORD = prevInitPw;
      if (prevStaffPw === undefined) delete process.env.PC_DEMO_STAFF_PASSWORD;
      else process.env.PC_DEMO_STAFF_PASSWORD = prevStaffPw;
      if (prevDefaultStaffPw === undefined) delete process.env.DEFAULT_STAFF_PASSWORD;
      else process.env.DEFAULT_STAFF_PASSWORD = prevDefaultStaffPw;
    }
  });

  it('normal seed:pc preserves unrelated users, historical actor references, and existing products on repeated runs', async () => {
    const prevWipe = process.env.PC_SEED_WIPE;
    const mutations = [];
    let idSeq = 50;

    const existingUsers = new Map([
      ['admin', { id: 1, username: 'admin' }],
      ['manager_duc', { id: 2, username: 'manager_duc' }],
      ['minhanh', { id: 3, username: 'minhanh' }],
      ['cashier_lan', { id: 4, username: 'cashier_lan' }],
      ['stock_tuan', { id: 5, username: 'stock_tuan' }],
      ['stock_assistant', { id: 6, username: 'stock_assistant' }],
    ]);

    const makeMockKnex = () => ({
      transaction: async (fn) => fn((table) => {
        let lastWhereRawParams = [];
        const builder = {
          where: () => builder,
          whereNotIn: () => builder,
          whereNotNull: () => builder,
          whereIn: () => builder,
          whereRaw: (_sql, params = []) => {
            lastWhereRawParams = params;
            return builder;
          },
          orderBy: () => builder,
          select: async () => [],
          first: async () => {
            if (table === 'users') {
              const key = String(lastWhereRawParams[0] || 'admin').toLowerCase();
              return existingUsers.get(key) || { id: 1, username: 'admin' };
            }
            if (table === 'products') {
              // Simulate already-seeded products so repeated run preserves stock and skips demo sales
              return {
                id: 99,
                sku: lastWhereRawParams[0] || 'EXISTING',
                name: 'Existing Product',
                cost_price: '1000000.00',
                selling_price: '1500000.00',
                stock_qty: 12,
                warranty_months: 12,
              };
            }
            return { id: 10, name: 'Existing' };
          },
          insert: (rows) => {
            mutations.push({ op: 'insert', table, count: Array.isArray(rows) ? rows.length : 1 });
            idSeq += 1;
            return { returning: async () => [{ id: idSeq, sale_no: `S-0000${idSeq}` }] };
          },
          update: (payload) => {
            mutations.push({ op: 'update', table, payload });
            return Promise.resolve(1);
          },
          delete: () => {
            mutations.push({ op: 'delete', table });
            return Promise.resolve(0);
          },
        };
        return builder;
      }),
    });

    try {
      delete process.env.PC_SEED_WIPE;
      await seedPcCatalog(makeMockKnex());

      const deletes = mutations.filter((m) => m.op === 'delete');
      const userOrHistoryUpdates = mutations.filter(
        (m) => m.op === 'update' && ['users', 'sales', 'inventory_transactions', 'audit_logs', 'claim_status_history', 'warranty_claims', 'import_logs', 'products'].includes(m.table)
      );
      const saleOrLedgerInserts = mutations.filter(
        (m) => m.op === 'insert' && ['sales', 'sale_items', 'inventory_transactions', 'warranties'].includes(m.table)
      );

      assert.equal(deletes.length, 0, 'Normal seed:pc must never delete any records');
      assert.equal(userOrHistoryUpdates.length, 0, 'Normal seed:pc must never rewrite users, products, or historical actor attribution');
      assert.equal(saleOrLedgerInserts.length, 0, 'Repeated seed:pc must not duplicate demo sales or opening ledger rows');
    } finally {
      if (prevWipe === undefined) delete process.env.PC_SEED_WIPE;
      else process.env.PC_SEED_WIPE = prevWipe;
    }
  });

  it('computes exact BigInt minor-unit totals for representative seeded PC hardware prices', () => {
    // 3,190,000.00 + 2,790,000.00 = 5,980,000.00
    const sale1 = toMinorUnitsBigInt('3190000.00') + toMinorUnitsBigInt('2790000.00');
    assert.equal(fromMinorUnitsBigInt(sale1), '5980000.00');

    // 11,290,000.00 + 2,490,000.00 = 13,780,000.00
    const sale2 = toMinorUnitsBigInt('11290000.00') + toMinorUnitsBigInt('2490000.00');
    assert.equal(fromMinorUnitsBigInt(sale2), '13780000.00');

    // 4,890,000.00 + 1,150,000.00 = 6,040,000.00
    const sale3 = toMinorUnitsBigInt('4890000.00') + toMinorUnitsBigInt('1150000.00');
    assert.equal(fromMinorUnitsBigInt(sale3), '6040000.00');
  });
});
