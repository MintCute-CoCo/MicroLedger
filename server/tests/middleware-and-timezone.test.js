import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { validateBody } from '../src/middleware/validate.js';
import { getStoreTimeZone } from '../src/config/timezone.js';

describe('Shared Middleware & Store Timezone Helper', () => {
  it('validateBody forwards sanitized req.body on valid input and 422 VALIDATION_FAILED on invalid input', () => {
    const schema = z.object({
      name: z.string().trim().min(1),
      qty: z.number().int().positive(),
    });

    const middleware = validateBody(schema, 'Check the custom fields.');

    // 1. Valid payload strips/transforms fields and calls next() with no error
    const validReq = { body: { name: '  SSD  ', qty: 2 } };
    let nextArg = 'UNSET';
    middleware(validReq, {}, (err) => {
      nextArg = err;
    });
    assert.equal(nextArg, undefined);
    assert.deepEqual(validReq.body, { name: 'SSD', qty: 2 });

    // 2. Invalid payload calls next(HttpError 422) with { field, message } details
    const invalidReq = { body: { name: '', qty: -1 } };
    let capturedError = null;
    middleware(invalidReq, {}, (err) => {
      capturedError = err;
    });
    assert.equal(capturedError.status, 422);
    assert.equal(capturedError.code, 'VALIDATION_FAILED');
    assert.equal(capturedError.message, 'Check the custom fields.');
    assert.ok(Array.isArray(capturedError.details));
    assert.equal(capturedError.details.length, 2);
    assert.ok(capturedError.details.some((d) => d.field === 'name'));
    assert.ok(capturedError.details.some((d) => d.field === 'qty'));
  });

  it('getStoreTimeZone reads infrastructure TZ and defaults to UTC when unset or blank', () => {
    const originalTz = process.env.TZ;
    try {
      delete process.env.TZ;
      assert.equal(getStoreTimeZone(), 'UTC');

      process.env.TZ = '   ';
      assert.equal(getStoreTimeZone(), 'UTC');

      process.env.TZ = 'Asia/Ho_Chi_Minh';
      assert.equal(getStoreTimeZone(), 'Asia/Ho_Chi_Minh');

      // Verify Asia/Ho_Chi_Minh calendar boundary differs from UTC at 17:30 UTC (00:30+1 ICT)
      const utcInstant = new Date('2026-12-07T17:30:00.000Z');
      const vnDate = new Intl.DateTimeFormat('en-CA', {
        timeZone: getStoreTimeZone(),
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(utcInstant);
      assert.equal(vnDate, '2026-12-08');
    } finally {
      if (originalTz !== undefined) {
        process.env.TZ = originalTz;
      } else {
        delete process.env.TZ;
      }
    }
  });
});
