import 'dotenv/config';
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import pg from 'pg';
import { runBackup, verifyRestoreDrill, restoreFromBackup, pruneOldBackups, TABLES } from '../scripts/backup-restore.js';
import { closeKnex } from './helpers.js';

describe('Database Operations: Backup, 7-Day Retention & Restore Drill (SRS-NFR-10, T-065, T-131)', () => {
  let backupFile = null;

  after(async () => {
    if (backupFile) {
      await fs.rm(backupFile, { force: true }).catch(() => {});
    }
    await closeKnex();
  });

  it('runs backup job covering all 19 tables and verifies 7-day retention & RPO/RTO thresholds', async () => {
    assert.equal(TABLES.length, 19, 'Backup must cover all 19 system tables');

    const backupRes = await runBackup();
    assert.equal(backupRes.success, true);
    assert.ok(backupRes.durationMs < 5000, 'Backup must complete in under 5 seconds');
    assert.equal(backupRes.tableCount, 19, 'Must back up all 19 database tables');
    backupFile = backupRes.filePath;

    // Test retention pruning function runs safely
    const pruned = await pruneOldBackups('./backups', 7);
    assert.ok(typeof pruned === 'number', 'Pruning must return count of pruned files');

    const drillRes = await verifyRestoreDrill(backupFile);
    assert.equal(drillRes.success, true);
    assert.ok(Number(drillRes.rtoAchievedSeconds) < 60, 'RTO achieved must be under 60s');
    assert.ok(drillRes.rpoCompliance.includes('24 hours'));
    assert.ok(drillRes.rpoCompliance.includes('7-day retention active'));
  });

  it('verifies restoreFromBackup successfully restores all 19 tables with sequence reset', async () => {
    assert.ok(backupFile, 'Backup file must exist from previous step');
    const restoreRes = await restoreFromBackup(backupFile);
    assert.equal(restoreRes.success, true);
    assert.equal(restoreRes.tablesRestored, 19);
    assert.ok(restoreRes.totalRows >= 0);

    // Verify that sale_no_seq and claim_no_seq generate values above existing max to prevent collision
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try {
      const nextSaleRes = await client.query(`SELECT nextval('sale_no_seq') as next_seq`);
      const nextSaleSeq = Number(nextSaleRes.rows[0].next_seq);
      const maxSaleRes = await client.query(`
        SELECT COALESCE(MAX(NULLIF(regexp_replace(sale_no, '\\D', '', 'g'), '')::bigint), 0) as max_val
        FROM "sales"
      `);
      const maxSaleVal = Number(maxSaleRes.rows[0].max_val);
      assert.ok(
        nextSaleSeq > maxSaleVal,
        `nextval('sale_no_seq') (${nextSaleSeq}) must be greater than max existing sale (${maxSaleVal}) to prevent unique collision`
      );
    } finally {
      await client.end();
    }
  });

  it('verifies non-destructive isolated-schema restore drill without mutating public store tables', async () => {
    assert.ok(backupFile, 'Backup file must exist from previous step');
    const isolatedSchema = `_test_isolated_${Date.now()}`;
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();

    try {
      // Record initial row counts in public schema
      const initialPublicSales = await client.query(`SELECT COUNT(*)::int as count FROM public.sales`);
      const initialSalesCount = initialPublicSales.rows[0].count;

      // Execute restore targeting isolated schema
      const restoreRes = await restoreFromBackup(backupFile, process.env.DATABASE_URL, {
        targetSchema: isolatedSchema,
        cleanTarget: true,
      });

      assert.equal(restoreRes.success, true);
      assert.equal(restoreRes.tablesRestored, 19);

      // Verify all 19 tables exist and are populated inside the isolated schema
      for (const table of TABLES) {
        const countRes = await client.query(`SELECT COUNT(*)::int as count FROM "${isolatedSchema}"."${table}"`);
        assert.ok(countRes.rows[0].count >= 0, `Table ${table} in isolated schema must be queryable`);
      }

      // Verify that public store data was NOT truncated or modified by the isolated drill
      const postDrillPublicSales = await client.query(`SELECT COUNT(*)::int as count FROM public.sales`);
      assert.equal(
        postDrillPublicSales.rows[0].count,
        initialSalesCount,
        'Public store tables must remain intact during isolated schema drill'
      );
    } finally {
      await client.query(`DROP SCHEMA IF EXISTS "${isolatedSchema}" CASCADE;`).catch(() => {});
      await client.end();
    }
  });

  it('supports cryptographic snapshot encryption (AES-256-GCM) and verified tamper-evident checksums', async () => {
    process.env.BACKUP_ENCRYPTION_KEY = 'test_secret_encryption_key_32bytes!!';
    try {
      const encBackup = await runBackup();
      assert.ok(encBackup.checksum, 'Encrypted backup must retain SHA-256 integrity checksum');
      const drill = await verifyRestoreDrill(encBackup.filePath);
      assert.equal(drill.checksumValid, true, 'Decrypted snapshot checksum must match');
      await fs.rm(encBackup.filePath, { force: true });
    } finally {
      delete process.env.BACKUP_ENCRYPTION_KEY;
    }
  });

  it('rejects unencrypted backup execution in production without BACKUP_ENCRYPTION_KEY (T-149)', async () => {
    const originalEnv = process.env.NODE_ENV;
    const originalKey = process.env.BACKUP_ENCRYPTION_KEY;
    process.env.NODE_ENV = 'production';
    delete process.env.BACKUP_ENCRYPTION_KEY;

    try {
      await assert.rejects(
        async () => {
          await runBackup();
        },
        /Refusing to create unencrypted backup in production/
      );
    } finally {
      process.env.NODE_ENV = originalEnv;
      if (originalKey) process.env.BACKUP_ENCRYPTION_KEY = originalKey;
    }
  });

  it('pre-flight rejects tampered or corrupted snapshots before touching the database (T-148)', async () => {
    const tamperedPath = './backups/test_tampered_snapshot.json';
    const fakeData = {
      timestamp: new Date().toISOString(),
      tables: { settings: [] },
      checksum: 'bad_invalid_checksum_00000000000000000000000000000000000000000000000',
    };
    await fs.writeFile(tamperedPath, JSON.stringify(fakeData), 'utf-8');

    try {
      await assert.rejects(
        async () => {
          await restoreFromBackup(tamperedPath);
        },
        /checksum verification failed/
      );
    } finally {
      await fs.rm(tamperedPath, { force: true });
    }
  });

  it('rejects destructive restore against remote or cloud database targets without flags (T-147)', async () => {
    assert.ok(backupFile, 'Backup file must exist');
    const remoteUrl = 'postgres://admin:secret@aws.rds.amazonaws.com:5432/microledger_prod';

    await assert.rejects(
      async () => {
        await restoreFromBackup(backupFile, remoteUrl, {
          targetSchema: 'public',
          cleanTarget: true,
        });
      },
      /Refusing to execute destructive database operation against remote or cloud database target/
    );
  });

  it('rejects custom schema restore targeting remote database or with invalid schema identifiers (T-150)', async () => {
    assert.ok(backupFile, 'Backup file must exist');
    const remoteUrl = 'postgres://admin:secret@aws.rds.amazonaws.com:5432/microledger_prod';

    // 1. Destructive clean restore to a custom schema against remote database must be rejected
    await assert.rejects(
      async () => {
        await restoreFromBackup(backupFile, remoteUrl, {
          targetSchema: 'custom_drill_schema',
          cleanTarget: true,
        });
      },
      /Refusing to execute destructive database operation against remote or cloud database target/
    );

    // 2. Malicious or invalid SQL schema identifier must be rejected before query execution
    await assert.rejects(
      async () => {
        await restoreFromBackup(backupFile, process.env.DATABASE_URL, {
          targetSchema: 'bad_schema"; DROP TABLE users; --',
          cleanTarget: false,
        });
      },
      /Invalid SQL schema name "bad_schema"; DROP TABLE users; --"/
    );

    // 3. Schema names exceeding PostgreSQL 63-byte identifier limit must be rejected
    const tooLongSchema = 'a'.repeat(64);
    await assert.rejects(
      async () => {
        await restoreFromBackup(backupFile, process.env.DATABASE_URL, {
          targetSchema: tooLongSchema,
          cleanTarget: false,
        });
      },
      /Invalid SQL schema name/
    );
  });

  it('validates backup row schema against database catalog and rejects untrusted column identifiers (T-151)', async () => {
    // 1. Malicious / untrusted column identifier injection attempt in snapshot
    const malformedColPath = './backups/test_malformed_column_snapshot.json';
    const fakeTables1 = {};
    for (const t of TABLES) fakeTables1[t] = [];
    fakeTables1.settings = [{ key: 'store_name', value: 'Shop', 'malicious"; DROP TABLE users; --': 'val' }];
    const fakePayload1 = JSON.stringify(fakeTables1);
    const checksum1 = crypto.createHash('sha256').update(fakePayload1).digest('hex');

    await fs.writeFile(
      malformedColPath,
      JSON.stringify({ timestamp: new Date().toISOString(), tables: fakeTables1, checksum: checksum1 }),
      'utf-8'
    );

    try {
      await assert.rejects(
        async () => {
          await restoreFromBackup(malformedColPath);
        },
        /Untrusted or malformed column identifier/
      );
    } finally {
      await fs.rm(malformedColPath, { force: true });
    }

    // 2. Valid identifier syntax but column not existing in real database schema
    const unknownColPath = './backups/test_unknown_column_snapshot.json';
    const fakeTables2 = {};
    for (const t of TABLES) fakeTables2[t] = [];
    fakeTables2.settings = [{ key: 'store_name', value: 'Shop', unknown_nonexistent_column: 'val' }];
    const fakePayload2 = JSON.stringify(fakeTables2);
    const checksum2 = crypto.createHash('sha256').update(fakePayload2).digest('hex');

    await fs.writeFile(
      unknownColPath,
      JSON.stringify({ timestamp: new Date().toISOString(), tables: fakeTables2, checksum: checksum2 }),
      'utf-8'
    );

    try {
      await assert.rejects(
        async () => {
          await restoreFromBackup(unknownColPath);
        },
        /Unexpected column 'unknown_nonexistent_column' in backup row 0 for table 'settings'\. Not present in database schema\./
      );
    } finally {
      await fs.rm(unknownColPath, { force: true });
    }

    // 3. Forged / invalid HMAC signature verification rejection
    const forgedHmacPath = './backups/test_forged_hmac_snapshot.json';
    const fakeTables3 = {};
    for (const t of TABLES) fakeTables3[t] = [];
    const fakePayload3 = JSON.stringify(fakeTables3);
    const checksum3 = crypto.createHash('sha256').update(fakePayload3).digest('hex');

    await fs.writeFile(
      forgedHmacPath,
      JSON.stringify({
        timestamp: new Date().toISOString(),
        tables: fakeTables3,
        checksum: checksum3,
        hmac: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      }),
      'utf-8'
    );

    try {
      await assert.rejects(
        async () => {
          await restoreFromBackup(forgedHmacPath);
        },
        /Backup snapshot HMAC verification failed/
      );
    } finally {
      await fs.rm(forgedHmacPath, { force: true });
    }
  });

  it('requires authenticated backup snapshots during production restore (SRS-NFR-10, NFR-11, T-152)', async () => {
    const originalEnv = process.env.NODE_ENV;
    const originalKey = process.env.BACKUP_ENCRYPTION_KEY;
    const originalJwtSecret = process.env.JWT_SECRET;
    const originalAllowDestructive = process.env.ALLOW_DESTRUCTIVE_DB;

    const fakeTables = {};
    for (const t of TABLES) fakeTables[t] = [];
    const fakePayload = JSON.stringify(fakeTables);
    const checksum = crypto.createHash('sha256').update(fakePayload).digest('hex');

    // 1. Plaintext snapshot without HMAC must be rejected in production mode
    const unauthenticatedPath = './backups/test_unauthenticated_prod_snapshot.json';
    await fs.writeFile(
      unauthenticatedPath,
      JSON.stringify({ timestamp: new Date().toISOString(), tables: fakeTables, checksum }),
      'utf-8'
    );

    try {
      process.env.NODE_ENV = 'production';
      process.env.ALLOW_DESTRUCTIVE_DB = 'true';
      await assert.rejects(
        async () => {
          await restoreFromBackup(unauthenticatedPath);
        },
        /Refusing to restore unauthenticated backup snapshot in production: unencrypted snapshot must carry a valid keyed HMAC signature/
      );
    } finally {
      await fs.rm(unauthenticatedPath, { force: true });
      process.env.NODE_ENV = originalEnv;
      if (originalAllowDestructive) {
        process.env.ALLOW_DESTRUCTIVE_DB = originalAllowDestructive;
      } else {
        delete process.env.ALLOW_DESTRUCTIVE_DB;
      }
    }

    // 2. Plaintext snapshot with HMAC but missing signing key in production
    const hmacSnapshotPath = './backups/test_hmac_no_key_snapshot.json';
    await fs.writeFile(
      hmacSnapshotPath,
      JSON.stringify({
        timestamp: new Date().toISOString(),
        tables: fakeTables,
        checksum,
        hmac: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      }),
      'utf-8'
    );

    try {
      process.env.NODE_ENV = 'production';
      process.env.ALLOW_DESTRUCTIVE_DB = 'true';
      delete process.env.BACKUP_ENCRYPTION_KEY;
      delete process.env.JWT_SECRET;
      await assert.rejects(
        async () => {
          await restoreFromBackup(hmacSnapshotPath);
        },
        /signing key .* is required to verify snapshot authenticity/
      );
    } finally {
      await fs.rm(hmacSnapshotPath, { force: true });
      process.env.NODE_ENV = originalEnv;
      if (originalKey) process.env.BACKUP_ENCRYPTION_KEY = originalKey;
      if (originalJwtSecret) process.env.JWT_SECRET = originalJwtSecret;
      if (originalAllowDestructive) {
        process.env.ALLOW_DESTRUCTIVE_DB = originalAllowDestructive;
      } else {
        delete process.env.ALLOW_DESTRUCTIVE_DB;
      }
    }
  });

  it('rejects missing or corrupted product-image archives pre-flight and rolls back DB cleanly when image promotion fails (T-162)', async () => {
    const originalImagesDir = process.env.PRODUCT_IMAGES_DIR;
    const originalAllowDestructive = process.env.ALLOW_DESTRUCTIVE_DB;
    const originalEncryptionKey = process.env.BACKUP_ENCRYPTION_KEY;
    const originalJwtSecret = process.env.JWT_SECRET;
    const tmpBase = './backups/test_t162_recovery';
    const targetImagesDir = `${tmpBase}_images_target`;

    await fs.rm(tmpBase + '.json', { force: true });
    await fs.rm(tmpBase + '_images', { recursive: true, force: true });
    await fs.rm(targetImagesDir, { recursive: true, force: true });
    await fs.mkdir('./backups', { recursive: true });
    await fs.mkdir(targetImagesDir, { recursive: true });
    await fs.writeFile(`${targetImagesDir}/existing.webp`, Buffer.from('RIFF\x00\x00\x00\x00WEBPexisting'));

    const emptyTables = {};
    for (const t of TABLES) emptyTables[t] = [];
    const tablesPayload = JSON.stringify(emptyTables);
    const checksum = crypto.createHash('sha256').update(tablesPayload).digest('hex');

    try {
      process.env.ALLOW_DESTRUCTIVE_DB = 'true';
      process.env.PRODUCT_IMAGES_DIR = targetImagesDir;
      delete process.env.BACKUP_ENCRYPTION_KEY;
      const signingKey = process.env.JWT_SECRET;
      const hmac = signingKey
        ? crypto.createHmac('sha256', signingKey).update(tablesPayload).digest('hex')
        : undefined;

      // 1. Snapshot claiming imageAssetsCount: 1 with missing _images folder fails pre-flight before DB touch
      const missingArchivePath = `${tmpBase}.json`;
      await fs.writeFile(
        missingArchivePath,
        JSON.stringify({
          timestamp: new Date().toISOString(),
          tables: emptyTables,
          checksum,
          ...(hmac ? { hmac } : {}),
          imageAssetsCount: 1,
        }),
        'utf-8'
      );

      await assert.rejects(
        async () => {
          await restoreFromBackup(missingArchivePath);
        },
        /expects 1 product image asset\(s\), but archive directory is missing/
      );

      // Existing target image directory must remain intact
      const existingContent = await fs.readFile(`${targetImagesDir}/existing.webp`);
      assert.ok(existingContent.toString().includes('existing'));

      // 2. Corrupted WebP asset in _images fails staging validation before DB touch
      await fs.mkdir(`${tmpBase}_images`, { recursive: true });
      await fs.writeFile(`${tmpBase}_images/bad.webp`, Buffer.from('NOT_A_WEBP_HEADER_BYTES'));
      await assert.rejects(
        async () => {
          await restoreFromBackup(missingArchivePath);
        },
        /corrupted WebP header/
      );

      // 3. Valid staged WebP asset + non-directory target path triggers failure before COMMIT -> DB rolls back cleanly
      const validWebpHeader = Buffer.from('RIFF\x18\x00\x00\x00WEBPVP8 \x0c\x00\x00\x00\x00\x00\x00\x00');
      await fs.writeFile(`${tmpBase}_images/bad.webp`, validWebpHeader);
      const blockingFilePath = `${tmpBase}_blocking_file`;
      await fs.writeFile(blockingFilePath, 'not-a-directory');
      process.env.PRODUCT_IMAGES_DIR = blockingFilePath;

      await assert.rejects(
        async () => {
          await restoreFromBackup(missingArchivePath);
        },
        /Target product images path is not a directory/
      );

      // Verify existing users in DB were NOT truncated because ROLLBACK executed before COMMIT
      const { Client } = pg;
      const checkClient = new Client({ connectionString: process.env.DATABASE_URL });
      await checkClient.connect();
      try {
        const usersRes = await checkClient.query('SELECT COUNT(*)::int AS cnt FROM users');
        assert.ok(usersRes.rows[0].cnt > 0, 'Users table must remain intact after pre-commit rollback');
      } finally {
        await checkClient.end();
      }
    } finally {
      await fs.rm(tmpBase + '.json', { force: true });
      await fs.rm(tmpBase + '_images', { recursive: true, force: true });
      await fs.rm(tmpBase + '_blocking_file', { force: true });
      await fs.rm(targetImagesDir, { recursive: true, force: true });
      if (originalImagesDir !== undefined) process.env.PRODUCT_IMAGES_DIR = originalImagesDir;
      else delete process.env.PRODUCT_IMAGES_DIR;
      if (originalEncryptionKey !== undefined) process.env.BACKUP_ENCRYPTION_KEY = originalEncryptionKey;
      if (originalJwtSecret !== undefined) process.env.JWT_SECRET = originalJwtSecret;
      if (originalAllowDestructive !== undefined) process.env.ALLOW_DESTRUCTIVE_DB = originalAllowDestructive;
      else delete process.env.ALLOW_DESTRUCTIVE_DB;
    }
  });
});

