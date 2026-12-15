import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { writeCsvToStream } from '../src/modules/exports/stream-writer.js';

/**
 * Minimal Writable mock extending EventEmitter to control backpressure (`false` from write),
 * `drain`, `close`, and `error` events deterministically.
 */
class MockWritableStream extends EventEmitter {
  constructor({ pauseOnWriteCount = Infinity } = {}) {
    super();
    this.chunks = [];
    this.writeCount = 0;
    this.pauseOnWriteCount = pauseOnWriteCount;
    this.writableEnded = false;
    this.destroyed = false;
  }

  write(chunk) {
    this.writeCount += 1;
    this.chunks.push(chunk);
    return this.writeCount < this.pauseOnWriteCount;
  }

  end() {
    this.writableEnded = true;
  }
}

describe('Exports CSV Stream Writer (T-170)', () => {
  it('resolves promptly and removes listeners when backpressured response closes before drain', async () => {
    const mockRes = new MockWritableStream({ pauseOnWriteCount: 1 });
    const rows = Array.from({ length: 450 }, (_, idx) => ({
      sku: `SKU-${idx}`,
      name: `Product ${idx}`,
    }));

    const promise = writeCsvToStream({
      res: mockRes,
      headers: ['sku', 'name'],
      rows,
    });

    // Wait one microtask so write() has returned false and listeners are attached
    await new Promise((r) => setImmediate(r));
    assert.equal(mockRes.writeCount, 1, 'Writer should pause on first backpressured batch');

    mockRes.destroyed = true;
    mockRes.emit('close');
    await promise;

    assert.equal(mockRes.listenerCount('drain'), 0, 'drain listener must be removed');
    assert.equal(mockRes.listenerCount('close'), 0, 'close listener must be removed');
    assert.equal(mockRes.listenerCount('error'), 0, 'error listener must be removed');
  });

  it('rejects cleanly and removes listeners when stream emits error under backpressure', async () => {
    const mockRes = new MockWritableStream({ pauseOnWriteCount: 1 });
    const rows = Array.from({ length: 250 }, (_, idx) => ({
      sku: `SKU-${idx}`,
      name: `Product ${idx}`,
    }));

    const promise = writeCsvToStream({
      res: mockRes,
      headers: ['sku', 'name'],
      rows,
    });

    await new Promise((r) => setImmediate(r));
    mockRes.emit('error', new Error('Simulated socket write failure'));

    await assert.rejects(promise, /Simulated socket write failure/);
    assert.equal(mockRes.listenerCount('drain'), 0);
    assert.equal(mockRes.listenerCount('close'), 0);
    assert.equal(mockRes.listenerCount('error'), 0);
  });

  it('resumes after drain and preserves UTF-8 BOM, CSV quoting, and formula neutralization', async () => {
    const mockRes = new MockWritableStream({ pauseOnWriteCount: 1 });
    const rows = Array.from({ length: 220 }, (_, idx) => ({
      sku: `SKU-${idx}`,
      name: idx === 0 ? '=CMD("calc"), "quoted"' : `Item ${idx}`,
    }));

    const promise = writeCsvToStream({
      res: mockRes,
      headers: ['sku', 'name'],
      rows,
    });

    await new Promise((r) => setImmediate(r));
    mockRes.emit('drain');
    await new Promise((r) => setImmediate(r));
    if (!mockRes.writableEnded) {
      mockRes.emit('drain');
    }
    await promise;

    const fullCsv = mockRes.chunks.join('');
    assert.equal(mockRes.writableEnded, true);
    assert.ok(fullCsv.startsWith('\uFEFF'), 'Must include UTF-8 BOM');
    assert.ok(fullCsv.includes(`"'=CMD(""calc""), ""quoted"""`), 'Must neutralize formulas and escape quotes');
    assert.equal(mockRes.listenerCount('drain'), 0);
  });
});
