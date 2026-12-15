/**
 * ============================================================================
 * MicroLedger Graceful Shutdown Handler
 * ============================================================================
 *
 * PURPOSE:
 * Coordinates clean server termination on SIGINT/SIGTERM by stopping new HTTP
 * connection acceptance, allowing in-flight requests to drain within a bounded
 * timeout, closing idle/lingering sockets, and destroying the Knex database pool.
 */

/**
 * Builds an idempotent graceful shutdown handler for the HTTP server and Knex pool.
 *
 * @param {Object} options - Shutdown dependencies.
 * @param {import('node:http').Server} options.server - Active HTTP server instance.
 * @param {import('knex').Knex|null} [options.db] - Active Knex database pool instance.
 * @param {number} [options.timeoutMs=10000] - Maximum wait time before forcing socket closure.
 * @param {(message: string) => void} [options.logInfo] - Safe stdout logger (must omit secrets/PII).
 * @param {(message: string) => void} [options.logError] - Safe stderr logger (must omit secrets/PII).
 * @param {(code: number) => void} [options.exit] - Process exit callback.
 * @returns {(signal: string) => Promise<void>} Idempotent signal handler.
 */
export function createGracefulShutdown({
  server,
  db = null,
  timeoutMs = 10000,
  logInfo = (message) => process.stdout.write(`${message}\n`),
  logError = (message) => process.stderr.write(`${message}\n`),
  exit = (code) => {
    process.exitCode = code;
  },
} = {}) {
  let shuttingDown = false;

  /**
   * Executes bounded shutdown once even if multiple signals arrive.
   *
   * @param {string} signal - OS termination signal name.
   * @returns {Promise<void>} Resolves when HTTP and DB cleanup finish.
   */
  return async function handleShutdown(signal) {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logInfo(`Shutting down MicroLedger API (${signal})...`);

    let exitCode = 0;

    try {
      await new Promise((resolve) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (settled) {
            return;
          }
          settled = true;
          exitCode = 1;
          logError(`Graceful HTTP drain timed out after ${timeoutMs} ms; closing remaining connections.`);
          if (typeof server.closeAllConnections === 'function') {
            server.closeAllConnections();
          }
          resolve();
        }, timeoutMs);

        if (typeof timer.unref === 'function') {
          timer.unref();
        }

        server.close((error) => {
          if (settled) {
            return;
          }
          settled = true;
          clearTimeout(timer);
          if (error) {
            exitCode = 1;
            logError('Failed to close the HTTP server cleanly.');
          }
          resolve();
        });

        if (typeof server.closeIdleConnections === 'function') {
          server.closeIdleConnections();
        }
      });
    } catch {
      exitCode = 1;
      logError('Unexpected error while closing HTTP server.');
    }

    if (db && typeof db.destroy === 'function') {
      try {
        await db.destroy();
      } catch {
        exitCode = 1;
        logError('Failed to close the database connection pool cleanly.');
      }
    }

    if (exitCode === 0) {
      logInfo('MicroLedger API shutdown complete.');
    }
    exit(exitCode);
  };
}
