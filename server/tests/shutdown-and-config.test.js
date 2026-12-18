import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGracefulShutdown } from '../src/shutdown.js';

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('Server Reliability: Graceful Shutdown & DB_POOL_MAX Validation', () => {
  it('closes HTTP server and Knex pool cleanly on signal and ignores repeated signals', async () => {
    let closeCalls = 0;
    let destroyCalls = 0;
    let exitCode = null;
    const logs = [];

    const mockServer = {
      close(cb) {
        closeCalls += 1;
        setImmediate(() => cb(null));
      },
      closeIdleConnections() {},
      closeAllConnections() {},
    };
    const mockDb = {
      async destroy() {
        destroyCalls += 1;
      },
    };

    const handleShutdown = createGracefulShutdown({
      server: mockServer,
      db: mockDb,
      timeoutMs: 500,
      logInfo: (msg) => logs.push(msg),
      logError: (msg) => logs.push(msg),
      exit: (code) => {
        exitCode = code;
      },
    });

    await Promise.all([handleShutdown('SIGTERM'), handleShutdown('SIGINT')]);

    assert.equal(closeCalls, 1, 'Repeated signals must not call server.close twice');
    assert.equal(destroyCalls, 1, 'Database pool destroy must execute exactly once');
    assert.equal(exitCode, 0);
    assert.ok(logs.some((l) => l.includes('SIGTERM')));
    assert.ok(logs.some((l) => l.includes('shutdown complete')));
  });

  it('enforces bounded drain timeout and still destroys DB pool on hanging connections', async () => {
    let forcedCloseAll = false;
    let destroyCalls = 0;
    let exitCode = null;
    const errors = [];

    const hangingServer = {
      close() {
        // Intentionally never invoke callback to simulate hung keep-alive socket
      },
      closeIdleConnections() {},
      closeAllConnections() {
        forcedCloseAll = true;
      },
    };
    const mockDb = {
      async destroy() {
        destroyCalls += 1;
      },
    };

    const handleShutdown = createGracefulShutdown({
      server: hangingServer,
      db: mockDb,
      timeoutMs: 30,
      logInfo: () => {},
      logError: (msg) => errors.push(msg),
      exit: (code) => {
        exitCode = code;
      },
    });

    const keepAlive = setTimeout(() => {}, 250);
    try {
      await handleShutdown('SIGINT');
    } finally {
      clearTimeout(keepAlive);
    }

    assert.equal(forcedCloseAll, true, 'Must force-close lingering connections after timeout');
    assert.equal(destroyCalls, 1, 'Must still destroy Knex pool after drain timeout');
    assert.equal(exitCode, 1);
    assert.ok(errors.some((e) => e.includes('timed out')));
  });

  it('validates DB_POOL_MAX bounds at startup and rejects invalid values', () => {
    const baseEnv = {
      ...process.env,
      NODE_ENV: 'development',
      PORT: '3000',
      CORS_ORIGIN: 'http://localhost:5173',
    };

    for (const badValue of ['0', '-3', 'abc', '10.5', '100']) {
      const res = spawnSync(
        process.execPath,
        ['-e', "import('./src/config/env.js').catch((e)=>{console.error(e.message);process.exit(1)})"],
        { cwd: SERVER_ROOT, env: { ...baseEnv, DB_POOL_MAX: badValue }, encoding: 'utf8' }
      );
      assert.equal(res.status, 1, `DB_POOL_MAX=${badValue} must fail startup validation`);
      assert.match(res.stderr, /DB_POOL_MAX/);
    }

    const okRes = spawnSync(
      process.execPath,
      ['-e', "import('./src/config/env.js').then((m)=>console.log(m.config.DB_POOL_MAX))"],
      { cwd: SERVER_ROOT, env: { ...baseEnv, DB_POOL_MAX: '15' }, encoding: 'utf8' }
    );
    assert.equal(okRes.status, 0);
    assert.equal(okRes.stdout.trim(), '15');
  });
});
